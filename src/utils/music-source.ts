/**
 * 音乐平台识别：插件 platform 是聚合插件名（如「蓝克音乐」），
 * 实际来源在 music.extra.source / musicId 前缀 / stream URL 的 source 参数里。
 */

const MUSIC_SOURCE_LABELS: Record<string, string> = {
  tx: "QQ音乐",
  qq: "QQ音乐",
  wy: "网易云音乐",
  netease: "网易云音乐",
  kw: "酷我音乐",
  kuwo: "酷我音乐",
  kg: "酷狗音乐",
  kugou: "酷狗音乐",
  mg: "咪咕音乐",
  migu: "咪咕音乐",
};

/** 旧版单平台插件名 → 平台名 */
const LEGACY_PLUGIN_LABELS: Record<string, string> = {
  小秋音乐: "QQ音乐",
  小蜗音乐: "酷我音乐",
  小枸音乐: "酷狗音乐",
  小蜜音乐: "咪咕音乐",
  小芸音乐: "网易云音乐",
};

/** 从一条 music 数据中推断真实来源代码：tx / wy / kw / kg / mg */
export function detectMusicSourceCode(music: any): string | null {
  if (!music) return null;

  let extra: Record<string, any> | null = null;
  if (typeof music.extra === "string") {
    try {
      extra = JSON.parse(music.extra);
    } catch {
      extra = null;
    }
  } else if (music.extra && typeof music.extra === "object") {
    extra = music.extra;
  }

  const extraSource = extra?.source;
  if (typeof extraSource === "string" && extraSource.trim()) {
    return extraSource.trim().toLowerCase();
  }

  const idPrefix = String(music.musicId || "").split("|")[0];
  if (idPrefix && idPrefix !== "undefined" && idPrefix !== "null") {
    return idPrefix.toLowerCase();
  }

  try {
    const url = new URL(String(music.url || ""), "http://localhost");
    const urlSource = url.searchParams.get("source");
    if (urlSource) return urlSource.toLowerCase();
  } catch {
    // ignore invalid URL
  }

  if (music.source && music.source !== "musicfree" && music.source !== "upload") {
    return String(music.source).toLowerCase();
  }

  return null;
}

/** 返回给前端展示的真实平台名，例如 QQ音乐 / 网易云音乐 / 酷狗音乐 */
export function getMusicSourceLabel(music: any): string | null {
  if (!music) return null;

  const code = detectMusicSourceCode(music);
  if (code && MUSIC_SOURCE_LABELS[code]) {
    return MUSIC_SOURCE_LABELS[code];
  }

  const platform = String(music.platform || "");
  if (LEGACY_PLUGIN_LABELS[platform]) {
    return LEGACY_PLUGIN_LABELS[platform];
  }

  if (music.source === "upload") {
    return "本地上传";
  }

  return null;
}
