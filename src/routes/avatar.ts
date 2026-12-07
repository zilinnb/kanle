import crypto from "crypto";
import path from "path";
import { Router, Request, Response } from "express";
import { SiteSetting } from "../models";

const router = Router();

/**
 * 头像代理。
 *
 * 后端统一处理 WeAvatar / Cravatar：
 * - 后台可选择 auto / weavatar / cravatar
 * - auto：WeAvatar 失败自动切 Cravatar
 * - 两家都拿不到时返回本站默认头像
 *
 * 不在浏览器端做多源探测，避免每张头像产生多条失败请求。
 */

const DEFAULT_AVATAR = path.join(__dirname, "../../public/default-avatar.webp");
const CACHE_TTL = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT = 3500;

interface CachedAvatar {
  buffer: Buffer;
  contentType: string;
  expiresAt: number;
}

const cache = new Map<string, CachedAvatar>();

function normalizeSource(email: string, name: string): string {
  return (email || name || "访客").trim().toLowerCase();
}

function md5(value: string): string {
  return crypto.createHash("md5").update(value).digest("hex");
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function providerUrl(provider: "weavatar" | "cravatar", source: string, size: number): string {
  if (provider === "weavatar") {
    return `https://weavatar.com/avatar/${sha256(source)}?s=${size}&d=404&r=g`;
  }
  return `https://cravatar.com/avatar/${md5(source)}?s=${size}&d=404&r=g`;
}

function qqNumber(source: string): string {
  const match = source.match(/^(\d{5,12})@qq\.com$/i);
  return match ? match[1] : "";
}

async function fetchQqAvatar(qq: string, size: number): Promise<CachedAvatar | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
  try {
    const res = await fetch(`https://q1.qlogo.cn/g?b=qq&nk=${encodeURIComponent(qq)}&s=${size}`, {
      signal: controller.signal,
      redirect: "follow",
      headers: { "User-Agent": "kanle-avatar-proxy/1.0", Accept: "image/*" },
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!contentType.startsWith("image/")) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length < 32) return null;
    return { buffer, contentType, expiresAt: Date.now() + CACHE_TTL };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAvatar(
  provider: "weavatar" | "cravatar",
  source: string,
  size: number
): Promise<CachedAvatar | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
  try {
    const res = await fetch(providerUrl(provider, source, size), {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": "kanle-avatar-proxy/1.0",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      },
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!contentType.startsWith("image/")) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length < 32) return null;
    return { buffer, contentType, expiresAt: Date.now() + CACHE_TTL };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function sendDefault(res: Response): void {
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.setHeader("Content-Type", "image/webp");
  res.sendFile(DEFAULT_AVATAR, (error) => {
    if (error && !res.headersSent) {
      res.status(404).end();
    }
  });
}

router.get("/", async (req: Request, res: Response) => {
  const email = String(req.query.email || "");
  const name = String(req.query.name || "");
  const source = normalizeSource(email, name);
  const size = Math.min(512, Math.max(24, Number(req.query.size) || 80));

  let provider = "auto";
  try {
    const setting = await SiteSetting.findByPk(1, { attributes: ["avatarProvider"] });
    provider = setting?.avatarProvider || "auto";
  } catch {
    provider = "auto";
  }

  const key = `${provider}:${source}:${size}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    res.setHeader("Content-Type", cached.contentType);
    res.setHeader("Cache-Control", "public, max-age=21600");
    res.send(cached.buffer);
    return;
  }

  // 数字 QQ 邮箱优先走 QQ 官方头像，避免 WeAvatar 限流时退回默认图
  const qq = qqNumber(source);
  if (provider === "auto" && qq) {
    const qqAvatar = await fetchQqAvatar(qq, size);
    if (qqAvatar) {
      cache.set(key, qqAvatar);
      res.setHeader("Content-Type", qqAvatar.contentType);
      res.setHeader("Cache-Control", "public, max-age=21600");
      res.send(qqAvatar.buffer);
      return;
    }
  }

  const providers: Array<"weavatar" | "cravatar"> =
    provider === "weavatar"
      ? ["weavatar"]
      : provider === "cravatar"
        ? ["cravatar"]
        : ["weavatar", "cravatar"];

  for (const item of providers) {
    const avatar = await fetchAvatar(item, source, size);
    if (avatar) {
      cache.set(key, avatar);
      // 简单控制内存缓存条数
      if (cache.size > 1000) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      res.setHeader("Content-Type", avatar.contentType);
      res.setHeader("Cache-Control", "public, max-age=21600");
      res.send(avatar.buffer);
      return;
    }
  }

  sendDefault(res);
});

export default router;
