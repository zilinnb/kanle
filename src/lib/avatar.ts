import md5 from "blueimp-md5";
import { getImageUrl } from "./site-settings-store";

// Cravatar 默认图参数：
// blank = 透明的 PNG 图像；透明区域会透出 globals.css 里的本地 SVG 占位头像。
// 没有绑定 Cravatar 头像的陌生人/未注册访客使用这个占位。
const DEFAULT_AVATAR_PARAM = "blank";

/**
 * Generate a Cravatar avatar URL from an email address.
 * Hash: trim -> lowercase -> MD5
 * Docs: https://cravatar.com/developer/api
 *
 * URL params:
 *   s   - size in pixels
 *   d   - default image when no avatar exists (blank = transparent PNG)
 *   r   - rating (g = suitable for all audiences)
 */
export function cravatarUrl(email: string, size = 200): string {
  const normalized = (email || "").trim().toLowerCase();
  const hash = md5(normalized);
  return `https://cravatar.com/avatar/${hash}?s=${size}&d=${DEFAULT_AVATAR_PARAM}&r=g`;
}

/**
 * Resolve the avatar URL for a user/commenter.
 * - If avatar is an uploaded image (starts with /uploads/) or an absolute URL, use it directly.
 * - Otherwise, fall back to Cravatar based on email.
 */
export function resolveAvatar(avatar: string, email: string, size = 200): string {
  if (avatar && avatar.trim()) {
    return getImageUrl(avatar);
  }
  return cravatarUrl(email, size);
}

/**
 * 为通知列表中的 actor 生成头像 URL。
 * 有 email 用 email hash，无 email 用昵称 hash；没有 Cravatar 头像时显示透明占位图。
 */
export function actorAvatarUrl(email: string, name: string, size = 64): string {
  const source = (email || "").trim().toLowerCase() || (name || "访客").trim().toLowerCase();
  const hash = md5(source);
  return `https://cravatar.com/avatar/${hash}?s=${size}&d=${DEFAULT_AVATAR_PARAM}&r=g`;
}
