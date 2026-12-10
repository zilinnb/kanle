import md5 from "blueimp-md5";
import { getImageUrl, useSiteSettings } from "./site-settings-store";

/**
 * 头像直连 WeAvatar / Cravatar，不再经过本站后端代理。
 *
 * 规则：
 * - auto：WeAvatar 优先；WeAvatar 无头像/加载失败时自动切换 Cravatar
 * - weavatar：WeAvatar
 * - cravatar：Cravatar
 * - 两家都失败：AvatarFallback 全局监听改为本站默认头像
 *
 * 为了让 auto 能在浏览器端无缝回退，WeAvatar URL 的 hash 中带了
 * Cravatar 备用地址（hash 不会发送给 WeAvatar 服务器）。
 */
export const DEFAULT_AVATAR_URL = "/default-avatar.webp";

type AvatarProvider = "auto" | "weavatar" | "cravatar";

function currentProvider(): AvatarProvider {
  try {
    const provider = useSiteSettings.getState().avatarProvider;
    return provider === "weavatar" || provider === "cravatar" ? provider : "auto";
  } catch {
    return "auto";
  }
}

function normalizedSource(source: string): string {
  return (source || "访客").trim().toLowerCase();
}

function avatarHash(source: string): string {
  return md5(normalizedSource(source));
}

function cravatarDirectUrl(source: string, size: number): string {
  return `https://cravatar.com/avatar/${avatarHash(source)}?s=${size}&d=404&r=g`;
}

function weavatarDirectUrl(source: string, size: number): string {
  const hash = avatarHash(source);
  const cravatarFallback = encodeURIComponent(cravatarDirectUrl(source, size));
  if (currentProvider() === "auto") {
    return `https://weavatar.com/avatar/${hash}?s=${size}&d=404&r=g#kanleFallback=${cravatarFallback}`;
  }
  return `https://weavatar.com/avatar/${hash}?s=${size}&d=404&r=g`;
}

/** 按站点设置生成直连头像 URL。 */
function providerAvatarUrl(source: string, size: number): string {
  const provider = currentProvider();
  if (provider === "cravatar") return cravatarDirectUrl(source, size);
  if (provider === "weavatar") return weavatarDirectUrl(source, size);
  return weavatarDirectUrl(source, size);
}

/** 兼容旧调用名：email 也可能是昵称。 */
export function cravatarUrl(email: string, size = 200): string {
  return providerAvatarUrl(email, size);
}

/**
 * 用户/评论者头像：
 * - 已上传图片直接使用
 * - 没有自定义头像时走 WeAvatar / Cravatar
 */
export function resolveAvatar(avatar: string, email: string, size = 200): string {
  if (avatar && avatar.trim()) {
    return getImageUrl(avatar);
  }
  return providerAvatarUrl(email, size);
}

/** 通知列表 actor 头像：没有 email 时用昵称作为头像源。 */
export function actorAvatarUrl(email: string, name: string, size = 64): string {
  return providerAvatarUrl(email || name, size);
}
