import crypto from "crypto";

/** 判断主机名是否指向本机/内网/保留地址，防止 SSRF。 */
export function isPrivateHostname(rawHost: string): boolean {
  const host = String(rawHost || "")
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return true;
  }

  // IPv4
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const parts = v4.slice(1).map(Number);
    if (parts.some((n) => n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // link-local / metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  // IPv6
  const v6 = host.replace(/%.*$/, "");
  if (v6 === "::1" || v6 === "::") return true;
  if (/^f[cd][0-9a-f]{2}:/.test(v6)) return true; // fc00::/7
  if (/^fe[89ab][0-9a-f]:/.test(v6)) return true; // fe80::/10
  if (v6.startsWith("::ffff:")) {
    return isPrivateHostname(v6.slice("::ffff:".length));
  }
  return false;
}

/** 只接受 http/https，且拒绝内网主机。返回 null 表示不安全。 */
export function safePublicHttpUrl(raw: string): URL | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    if (isPrivateHostname(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

/**
 * 评论/用户网站地址规范化：
 * - 裸域名自动补 https://
 * - 只允许 http/https
 * - 拒绝 javascript:、data:、内网地址
 * 返回空字符串表示不合法。
 */
export function normalizeWebsiteUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let value = raw.trim();
  if (!value) return "";
  if (value.length > 255) return "";
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    if (!/^[^\s/]+\.[^\s/]+/.test(value)) return "";
    value = `https://${value}`;
  }
  const url = safePublicHttpUrl(value);
  return url ? url.href : "";
}

function notificationSecret(): string {
  return (
    process.env.NOTIFICATION_SECRET ||
    process.env.JWT_SECRET ||
    "kanle-notification-dev-secret"
  );
}

/** 访客通知接口的邮箱能力令牌，避免仅凭邮箱查询他人回复。 */
export function signNotificationEmail(email: string): string {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized) return "";
  return crypto
    .createHmac("sha256", notificationSecret())
    .update(normalized)
    .digest("hex");
}

export function verifyNotificationEmail(email: string, token: string): boolean {
  const expected = signNotificationEmail(email);
  if (!expected || !token) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(String(token));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
