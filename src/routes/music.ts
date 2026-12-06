/**
 * 音乐路由
 * 基于 MusicFree 插件系统（music-sources/mf-* 模块）。
 * 由后台安装的 MusicFree 插件提供搜索/播放/歌词/歌单/详情等能力；
 * 播放地址由 /stream 端点代理转发，并支持插件返回的防盗链请求头。
 */
import { Router, Request, Response } from "express";
import http from "http";
import https from "https";
import { SiteSetting } from "../models";
import { authenticate, AuthRequest } from "../middleware/auth";
import { getSource, listSources, normalizePlatform } from "../music-sources";
import { getMusicSourceLabel } from "../utils/music-source";
import type { MusicItem, MusicSource, Quality } from "../music-sources/types";

const router = Router();

/**
 * 解析 LRC 歌词字符串为 {timeMs, text} 列表。
 * 供前端 TopBar 同步显示用。
 */
export function parseLyric(lrc: string): { timeMs: number; text: string }[] | null {
  if (!lrc) return null;
  const lines = lrc.split("\n");
  const parsed: { timeMs: number; text: string }[] = [];
  const timeRegex = /\[(\d{2}):(\d{2})\.(\d{2,3})\]/g;

  for (const line of lines) {
    const times: number[] = [];
    let match;
    while ((match = timeRegex.exec(line)) !== null) {
      const min = Number(match[1]);
      const sec = Number(match[2]);
      const msRaw = match[3];
      const ms = msRaw.length === 2 ? Number(msRaw) * 10 : Number(msRaw);
      times.push(min * 60 * 1000 + sec * 1000 + ms);
    }
    if (times.length === 0) continue;
    const text = line.replace(/\[\d{2}:\d{2}\.\d{2,3}\]/g, "").trim();
    for (const timeMs of times) {
      parsed.push({ timeMs, text });
    }
  }

  if (parsed.length === 0) return null;
  parsed.sort((a, b) => a.timeMs - b.timeMs);
  return parsed;
}

async function ensureSetting() {
  const [setting] = await SiteSetting.findOrCreate({
    where: { id: 1 },
    defaults: { id: 1 },
  });
  return setting;
}

/** 简单 URL 安全校验：仅允许 http/https，禁止 file/ftp/internal metadata */
function isSafeUrl(url: string): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * 预留的查询参数名，不会被当作音源字段透传。
 * 其余 query 参数全部视为音源特定字段（songmid/hash/bvid/cid ...），
 * 透传给音源 getStreamUrl/getLyric/getInfo。
 */
const RESERVED_QUERY = new Set(["platform", "id", "quality", "url"]);

/**
 * 从请求 query 构造 MusicItem，透传所有音源特定字段。
 */
function buildMusicItem(
  platform: string,
  id: string,
  query: Record<string, any>
): MusicItem {
  const item: MusicItem = { id: String(id), platform };
  for (const [k, v] of Object.entries(query)) {
    if (RESERVED_QUERY.has(k)) continue;
    if (typeof v === "string" && v) {
      item[k] = v;
    }
  }
  return item;
}

/** IMusicItem 上的标准字段（非音源特定）。其余字段视为音源特定，需透传。 */
const STANDARD_FIELDS = new Set([
  "id",
  "platform",
  "title",
  "artist",
  "album",
  "artwork",
  "url",
  "lrc",
  "rawLrc",
  "duration",
]);

/** 从 MusicItem 提取所有音源特定字段（songmid/hash/bvid/cid 等）。
 *  只保留原始类型（string/number/boolean），跳过对象/数组，避免 URL 中出现 [object Object]。 */
function extractExtraFields(track: MusicItem): Record<string, any> {
  const extra: Record<string, any> = {};
  for (const [k, v] of Object.entries(track)) {
    if (STANDARD_FIELDS.has(k)) continue;
    if (v == null || v === "") continue;
    const t = typeof v;
    if (t === "string" || t === "number" || t === "boolean") {
      extra[k] = v;
    }
  }
  return extra;
}

/**
 * 构造流式代理 URL：透传所有音源特定字段。
 */
function toStreamUrl(
  platform: string,
  id: string,
  extra?: Record<string, any>
): string {
  const params = new URLSearchParams({
    platform: String(platform),
    id: String(id),
  });
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v != null && v !== "") {
        params.set(k, String(v));
      }
    }
  }
  const path = `/api/music/stream?${params.toString()}`;
  // 生产环境前端走 EdgeOne，/api 长流式请求会 504；
  // 音频直连后端域名，播放和探测都绕过边缘网关。
  const publicOrigin = (
    process.env.PUBLIC_API_ORIGIN ||
    process.env.BACKEND_PUBLIC_URL ||
    ""
  ).replace(/\/+$/, "");
  return publicOrigin ? `${publicOrigin}${path}` : path;
}

/** 简单内存缓存：避免每次播放都重复请求平台 API */
interface CacheEntry {
  url: string;
  expireAt: number;
}
const mediaCache = new Map<string, CacheEntry>();
const CACHE_TTL = 30 * 60 * 1000; // 30 分钟

function normalizeSearchText(value: string): string {
  return String(value || "")
    .toLowerCase()
    .replace(/[（(【\[].*?[）)】\]]/g, "")
    .replace(/[\s\-_/\\|·、,，.。:：;；'"“”‘’!！?？《》<>~`@#$%^&*+=]/g, "");
}

/** 探测候选音频的 Content-Type；优先选择浏览器普遍支持的 MP3。 */
function probeAudioType(
  targetUrl: string,
  headers: Record<string, string>
): Promise<string> {
  return new Promise((resolve) => {
    let parsed: URL;
    try {
      parsed = new URL(targetUrl);
    } catch {
      resolve("");
      return;
    }
    const mod = parsed.protocol === "https:" ? https : http;
    const req = mod.request(
      parsed,
      { method: "HEAD", headers, timeout: 3000 },
      (probeRes) => {
        const ct = String(probeRes.headers["content-type"] || "").toLowerCase();
        probeRes.resume();
        resolve(ct);
      }
    );
    req.on("timeout", () => {
      req.destroy();
      resolve("");
    });
    req.on("error", () => resolve(""));
    req.end();
  });
}

function isLikelyPlayableAudio(candidate: MusicItem, contentType: string, resolvedUrl: string): boolean {
  const title = String(candidate.title || "");
  if (/酷我音乐|试听|铃声|广告|提示音/.test(title)) return false;
  const ct = contentType.toLowerCase();
  if (ct.includes("mpeg") || ct.includes("mp3") || ct.includes("mp4") || ct.includes("ogg") || ct.includes("wav")) {
    return true;
  }
  // 裸 AAC 在部分 Chrome/移动端无法播放，宁可跳过也不要放错误声音
  if (ct.includes("aac")) return false;
  const url = String(resolvedUrl || "").toLowerCase();
  if (url.includes(".mp3") || url.includes(".m4a")) return true;
  return !url.includes(".aac");
}

/** 主音源没有版权时，用「歌名 + 歌手」跨平台搜索，并按相似度挑前几个再试流地址。 */
async function resolveStreamWithFallback(
  source: MusicSource,
  item: MusicItem,
  quality: Quality
): Promise<{
  url: string;
  headers?: Record<string, string>;
  userAgent?: string;
  fallback?: { title: string; artist: string; source: string; id: string };
} | null> {
  const primary = await source.getStreamUrl(item, quality).catch(() => null);
  if (primary?.url) return primary;

  const title = String(item.title || "").trim();
  const artist = String(item.artist || item.singer || "").trim();
  const keyword = [title, artist].filter(Boolean).join(" ").trim();
  if (!keyword) return null;

  const wantedTitle = normalizeSearchText(title);
  const wantedArtist = normalizeSearchText(artist);
  const score = (candidate: MusicItem) => {
    const candidateTitle = normalizeSearchText(String(candidate.title || ""));
    const candidateArtist = normalizeSearchText(String(candidate.artist || ""));
    let value = 0;
    if (wantedTitle && candidateTitle === wantedTitle) value += 6;
    else if (wantedTitle && candidateTitle && (candidateTitle.includes(wantedTitle) || wantedTitle.includes(candidateTitle))) value += 3;
    if (wantedArtist && candidateArtist && (candidateArtist.includes(wantedArtist) || wantedArtist.includes(candidateArtist))) value += 2;
    return value;
  };

  try {
    const searched = await source.search(keyword, 1, "music");
    const candidates = (searched.data || [])
      .filter((candidate) => {
        if (!candidate?.id || String(candidate.id) === String(item.id)) return false;
        const candidateTitle = normalizeSearchText(String(candidate.title || ""));
        if (!candidateTitle) return false;
        // 必须有标题相似度，避免把「酷我音乐」广告或无关歌曲当兜底
        return candidateTitle === wantedTitle || (wantedTitle.length >= 2 && (candidateTitle.includes(wantedTitle) || wantedTitle.includes(candidateTitle)));
      })
      .sort((a, b) => score(b) - score(a))
      .slice(0, 10);

    for (const candidate of candidates) {
      const resolved = await source.getStreamUrl(candidate, quality).catch(() => null);
      if (!resolved?.url) continue;
      const contentType = await probeAudioType(resolved.url, resolved.headers || {});
      if (!isLikelyPlayableAudio(candidate, contentType, resolved.url)) {
        console.log(`[music] 跳过不合适的兜底候选: ${candidate.title || candidate.id} (${contentType || "unknown"})`);
        continue;
      }
      console.log(`[music] 跨平台兜底: ${title || item.id} -> ${candidate.title || candidate.id} (${contentType || "unknown"})`);
      return {
        ...resolved,
        fallback: {
          title: String(candidate.title || ""),
          artist: String(candidate.artist || ""),
          source: String(candidate.source || ""),
          id: String(candidate.id || ""),
        },
      };
    }
  } catch (err) {
    console.error("[music] fallback search error:", err);
  }
  return null;
}

function getMediaCache(platform: string, id: string, quality: string): string | null {
  const key = `${platform}:${id}:${quality}`;
  const entry = mediaCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expireAt) {
    mediaCache.delete(key);
    return null;
  }
  return entry.url;
}

function setMediaCache(platform: string, id: string, quality: string, url: string): void {
  if (!url) return;
  const key = `${platform}:${id}:${quality}`;
  mediaCache.set(key, { url, expireAt: Date.now() + CACHE_TTL });
}

// GET /api/music/sources — 列出所有内嵌音源（前端 PublishModal 用）
router.get("/sources", async (_req: Request, res: Response) => {
  res.json(
    listSources().map((s) => ({
      platform: s.code,
      name: s.name,
      primaryKey: s.primaryKey,
    }))
  );
});

// GET /api/music/search — 搜索歌曲（需登录）
router.get("/search", authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const platform = String(req.query.platform || "");
    const keyword = String(req.query.keyword || "");
    const page = Math.max(1, Number(req.query.page) || 1);
    const type = String(req.query.type || "music");

    if (!platform || !keyword) {
      res.status(400).json({ message: "请提供 platform 和 keyword 参数" });
      return;
    }

    const source = getSource(platform);
    if (!source) {
      res.status(404).json({ message: "未找到对应音源" });
      return;
    }

    const result = await source.search(keyword, page, type);
    const data = (result?.data || []).map((m) => ({
      ...m,
      platform: source.code,
      sourceLabel: getMusicSourceLabel({ ...m, platform: source.code }),
    }));
    res.json({ isEnd: result?.isEnd ?? true, data });
  } catch (err) {
    console.error("[music] search error:", err);
    res.status(500).json({ message: "搜索失败" });
  }
});

// GET /api/music/lyric — 获取歌词（公开，播放时调用）
router.get("/lyric", async (req: Request, res: Response) => {
  try {
    const platform = String(req.query.platform || "");
    const id = String(req.query.id || "");
    if (!platform || !id) {
      res.status(400).json({ message: "请提供 platform 和 id 参数" });
      return;
    }

    const source = getSource(platform);
    if (!source) {
      res.status(404).json({ message: "未找到对应音源" });
      return;
    }

    const musicItem = buildMusicItem(source.code, id, req.query);
    const result = await source.getLyric(musicItem);
    res.json({
      rawLrc: result?.rawLrc || "",
      translation: result?.translation || "",
    });
  } catch (err) {
    // 歌词失败不阻断播放
    console.error("[music] lyric error:", err);
    res.json({ rawLrc: "", translation: "" });
  }
});

// POST /api/music/import-sheet — 导入歌单（需登录）
router.post("/import-sheet", authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { url, platform } = req.body;
    if (!url || !platform) {
      res.status(400).json({ message: "请提供 url 和 platform" });
      return;
    }

    const source = getSource(String(platform));
    if (!source) {
      res.status(404).json({ message: "未找到对应音源" });
      return;
    }

    const tracks = await source.importPlaylist(String(url));
    const data = (tracks || []).map((m) => ({ ...m, platform: source.code }));
    res.json({ data });
  } catch (err) {
    console.error("[music] import-sheet error:", err);
    res.status(500).json({ message: "导入歌单失败" });
  }
});

// GET /api/music/stream — 流式代理播放
// 支持参数：platform+id（主方式，透传所有音源字段）、url（直链代理）
router.get("/stream", async (req: Request, res: Response) => {
  const platform = String(req.query.platform || "");
  const id = String(req.query.id || "");
  const quality: Quality = (String(req.query.quality || "standard") as Quality);
  const directUrl = String(req.query.url || "");

  let targetUrl = "";
  let headers: Record<string, string> = {};

  if (platform && id) {
    const source = getSource(platform);
    if (!source) {
      res.status(404).json({ message: "未找到对应音源" });
      return;
    }

    // 优先查缓存
    const cached = getMediaCache(source.code, id, quality);
    if (cached) {
      targetUrl = cached;
    } else {
      try {
        const musicItem = buildMusicItem(source.code, id, req.query);
        // MusicFree 插件返回 { url, headers?, userAgent? }（含防盗链请求头）
        // 主音源无版权时，自动用 歌名+歌手 跨平台兜底。
        const result = await resolveStreamWithFallback(source, musicItem, quality);
        if (!result?.url) {
          res.status(404).json({ message: "无法获取播放地址（可能版权受限或未安装音源插件）" });
          return;
        }
        targetUrl = result.url;
        // 透传插件返回的请求头（如 Referer/Cookie/UA，防盗链必需）
        if (result.headers) {
          for (const [k, v] of Object.entries(result.headers)) {
            headers[k] = v;
          }
        }
        if (result.userAgent && !headers["User-Agent"] && !headers["user-agent"]) {
          headers["User-Agent"] = result.userAgent;
        }
        setMediaCache(source.code, id, quality, targetUrl);
      } catch (err) {
        console.error("[music] getStreamUrl error:", err);
        res.status(502).json({ message: "音源暂时不可用" });
        return;
      }
    }
  } else if (directUrl) {
    targetUrl = directUrl;
    headers["User-Agent"] =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";
  } else {
    res.status(400).json({ message: "缺少 platform+id 或 url 参数" });
    return;
  }

  if (!isSafeUrl(targetUrl)) {
    res.status(403).json({ message: "不允许的目标地址" });
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    res.status(400).json({ message: "无效的 URL" });
    return;
  }

  const requestModule = parsed.protocol === "https:" ? https : http;
  if (req.headers.range) {
    headers["Range"] = req.headers.range;
  }

  const proxyReq = requestModule.request(
    parsed,
    { method: "GET", headers },
    (proxyRes) => {
      res.status(proxyRes.statusCode || 200);
      const headersToForward = [
        "content-length",
        "content-range",
        "accept-ranges",
        "cache-control",
      ];
      for (const h of headersToForward) {
        const val = proxyRes.headers[h];
        if (val) res.setHeader(h, val);
      }
      // 上游可能返回非音频 content-type（如 application/x-www-form-urlencoded），
      // 浏览器 <audio> 会拒绝播放。强制设为 audio/mpeg。
      const ct = proxyRes.headers["content-type"];
      if (ct && (ct.startsWith("audio/") || ct.startsWith("video/"))) {
        res.setHeader("content-type", ct);
      } else {
        res.setHeader("content-type", "audio/mpeg");
      }
      proxyRes.pipe(res);
    }
  );

  proxyReq.on("error", (err) => {
    console.error("[music] stream proxy error:", err);
    if (!res.headersSent) {
      res.status(502).json({ message: "音频代理失败" });
    }
  });

  proxyReq.end();
});

// GET /api/music — 顶栏背景音乐
// 优先级：playlistId(importPlaylist) > musicId(getStreamUrl+元数据) > musicUrl(直链)
router.get("/", async (_req: Request, res: Response) => {
  try {
    const setting = await ensureSetting();
    const category = setting.musicSource || "wy";
    // 换音源后旧设置可能还指向已删除的插件；自动回退到当前第一个可用音源。
    const source = getSource(category) || listSources()[0];

    // 无可用音源时回退到自定义 URL
    if (!source) {
      if (setting.musicUrl) {
        res.json({
          name: "音乐",
          mp3url: setting.musicUrl,
          cover: "",
          author: "",
          lyric: "",
        });
        return;
      }
      res.json({ name: "", mp3url: "", cover: "", author: "", lyric: "" });
      return;
    }

    // 优先级 1：playlistId — 导入歌单
    if (setting.playlistId) {
      try {
        const tracks = await source.importPlaylist(setting.playlistId);
        if (tracks && tracks.length > 0) {
          const first = tracks[0];
          const playlist = tracks.map((t) => {
            const extra = { ...extractExtraFields(t), title: t.title || "", artist: t.artist || "" };
            return {
              id: String(t.id || ""),
              name: t.title || "音乐",
              artist: t.artist || "",
              cover: t.artwork || "",
              mp3url: toStreamUrl(source.code, String(t.id), extra),
              lyric: t.rawLrc || t.lrc || "",
              platform: source.code,
              extra,
            };
          });
          const firstExtra = { ...extractExtraFields(first), title: first.title || "", artist: first.artist || "" };
          res.json({
            name: first.title || "音乐",
            mp3url: toStreamUrl(source.code, String(first.id), firstExtra),
            cover: first.artwork || "",
            author: first.artist || "",
            lyric: first.rawLrc || first.lrc || "",
            id: String(first.id),
            platform: source.code,
            extra: firstExtra,
            playlist,
            currentIndex: 0,
          });
          return;
        }
      } catch (err) {
        console.error("[music] importPlaylist error:", err);
        // fall through to musicId
      }
    }

    // 优先级 2：musicId — 单曲
    if (setting.musicId) {
      try {
        const musicItem: MusicItem = { id: setting.musicId, platform: source.code };
        const [streamResult, info, lyricResult] = await Promise.all([
          source.getStreamUrl(musicItem, "standard").catch(() => ({ url: "" })),
          source.getInfo(musicItem).catch(() => ({})),
          source.getLyric(musicItem).catch(() => ({ rawLrc: "" })),
        ]);

        const streamUrl = (streamResult as any)?.url || "";
        if (streamUrl || setting.musicUrl) {
          res.json({
            name: (info as any)?.title || "",
            mp3url: toStreamUrl(source.code, setting.musicId),
            cover: (info as any)?.artwork || "",
            author: (info as any)?.artist || "",
            lyric: (lyricResult as any)?.rawLrc || "",
            id: setting.musicId,
          });
          return;
        }
      } catch (err) {
        console.error("[music] musicId resolve error:", err);
        // fall through to musicUrl
      }
    }

    // 优先级 3：自定义 URL
    if (setting.musicUrl) {
      res.json({
        name: "音乐",
        mp3url: setting.musicUrl,
        cover: "",
        author: "",
        lyric: "",
      });
      return;
    }

    res.json({ name: "", mp3url: "", cover: "", author: "", lyric: "" });
  } catch (err) {
    console.error("[music] GET / error:", err);
    try {
      const setting = await ensureSetting();
      if (setting.musicUrl) {
        res.json({
          name: "音乐",
          mp3url: setting.musicUrl,
          cover: "",
          author: "",
          lyric: "",
        });
        return;
      }
    } catch {
      // ignore
    }
    res.status(500).json({ message: "获取音乐失败" });
  }
});

// POST /api/music/preview — 预览歌曲（博主发动态/设置页用）
// body: { id, platform?, extra?, title?, artist?, artwork?, album? }
// 无 platform 时走 wy（旧数据兼容）
router.post("/preview", authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id, platform, extra, title, artist, artwork, album } = req.body;
    if (!id) {
      res.status(400).json({ message: "请提供歌曲 ID" });
      return;
    }

    const code = platform ? normalizePlatform(String(platform)) : "wy";
    const source = getSource(code);
    if (!source) {
      res.status(404).json({ message: "未找到可用音源" });
      return;
    }

    // 透传所有音源特定字段 + 搜索结果元数据（title/artist/artwork 作为 getInfo 回退）
    const musicItem: MusicItem = {
      id: String(id),
      platform: source.code,
      ...(title ? { title: String(title) } : {}),
      ...(artist ? { artist: String(artist) } : {}),
      ...(artwork ? { artwork: String(artwork) } : {}),
      ...(album ? { album: String(album) } : {}),
      ...(extra && typeof extra === "object" ? extra : {}),
    };

    // 并行获取：元数据 + 播放地址 + 歌词
    const [info, streamResult, lyricResult] = await Promise.all([
      source.getInfo(musicItem).catch(() => ({})),
      source.getStreamUrl(musicItem, "standard").catch(() => ({ url: "" })),
      source.getLyric(musicItem).catch(() => ({ rawLrc: "" })),
    ]);

    const resultExtra = extractExtraFields(musicItem);
    const streamUrl = (streamResult as any)?.url || "";

    res.json({
      name: (info as any)?.title || title || "",
      author: (info as any)?.artist || artist || "",
      cover: (info as any)?.artwork || artwork || "",
      mp3url: streamUrl ? toStreamUrl(source.code, String(id), resultExtra) : "",
      lyric: (lyricResult as any)?.rawLrc || "",
      tlyric: (lyricResult as any)?.translation || "",
      playable: !!streamUrl,
      platform: source.code,
      musicId: String(id),
      extra: resultExtra,
    });
  } catch (err) {
    console.error("[music] preview error:", err);
    res.status(500).json({ message: "获取歌曲失败" });
  }
});

// GET /api/music/playlist — 通过音源导入歌单（旧前端调用兼容）
router.get("/playlist", authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.query.id || "").trim();
    const platform = String(req.query.platform || "");
    if (!id) {
      res.status(400).json({ message: "请提供歌单 ID" });
      return;
    }

    const source = (platform ? getSource(platform) : null) || listSources()[0];
    if (!source) {
      res.status(404).json({ message: "未找到对应音源" });
      return;
    }

    const tracks = await source.importPlaylist(id);
    const data = (tracks || []).map((t) => {
      const extra = extractExtraFields(t);
      return {
        id: String(t.id || ""),
        name: t.title || "音乐",
        artist: t.artist || "",
        cover: t.artwork || "",
        mp3url: toStreamUrl(source.code, String(t.id), extra),
        lyric: t.rawLrc || t.lrc || "",
        platform: source.code,
        extra,
      };
    });
    res.json({ tracks: data });
  } catch (err) {
    console.error("[music] playlist error:", err);
    res.status(500).json({ message: "获取歌单失败" });
  }
});

export default router;
