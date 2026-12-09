import crypto from "crypto";

/**
 * 评论机器人守卫：
 * - 服务端签发一次性 challenge（nonce + 时间戳 + HMAC 签名）
 * - 前端在评论时附带浏览器行为指标
 * - 服务端对无头浏览器、异常视口、过快提交、无交互等行为静默丢弃
 *
 * 注意：结果不会通过错误码暴露给提交方，避免 AI 根据响应调整策略。
 */

const MAX_AGE_MS = 15 * 60 * 1000;
const NONCE_TTL_MS = 20 * 60 * 1000;

const challenges = new Map<string, number>();

function secret(): string {
  return (
    process.env.COMMENT_GUARD_SECRET ||
    process.env.JWT_SECRET ||
    "kanle-comment-guard-2026"
  );
}

function sign(nonce: string, ts: number): string {
  return crypto
    .createHmac("sha256", secret())
    .update(`${nonce}:${ts}`)
    .digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export interface CommentChallenge {
  nonce: string;
  ts: number;
  sig: string;
}

export function createCommentChallenge(): CommentChallenge {
  const now = Date.now();
  for (const [nonce, expiresAt] of challenges) {
    if (expiresAt <= now) challenges.delete(nonce);
  }
  const nonce = crypto.randomBytes(18).toString("hex");
  challenges.set(nonce, now + NONCE_TTL_MS);
  return { nonce, ts: now, sig: sign(nonce, now) };
}

export interface CommentGuardPayload {
  nonce?: string;
  ts?: number;
  sig?: string;
  elapsedMs?: number;
  width?: number;
  height?: number;
  keys?: number;
  clicks?: number;
  scrolls?: number;
  webdriver?: boolean;
}

export interface CommentGuardResult {
  valid: boolean;
  suspicious: boolean;
  hardBot: boolean;
  reason: string;
}

export function verifyCommentGuard(payload: unknown): CommentGuardResult {
  const data = (payload && typeof payload === "object"
    ? payload
    : {}) as CommentGuardPayload;

  const nonce = typeof data.nonce === "string" ? data.nonce : "";
  const ts = Number(data.ts) || 0;
  const sig = typeof data.sig === "string" ? data.sig : "";
  const now = Date.now();

  let valid = false;
  if (nonce && ts && sig && now - ts <= MAX_AGE_MS && ts <= now + 60_000) {
    const expiresAt = challenges.get(nonce);
    if (expiresAt && expiresAt > now) {
      valid = safeEqual(sig, sign(nonce, ts));
      // 一次性使用：无论签名是否匹配都消耗
      challenges.delete(nonce);
    }
  }

  const elapsedMs = Math.max(0, Number(data.elapsedMs) || 0);
  const width = Number(data.width) || 0;
  const height = Number(data.height) || 0;
  const keys = Math.max(0, Number(data.keys) || 0);
  const clicks = Math.max(0, Number(data.clicks) || 0);
  const scrolls = Math.max(0, Number(data.scrolls) || 0);
  const webdriver = data.webdriver === true;

  const hardBot = !valid || webdriver || width <= 0 || height <= 0;
  const softBot =
    elapsedMs < 8_000 ||
    (elapsedMs < 15_000 && keys + clicks + scrolls < 2);

  return {
    valid,
    suspicious: hardBot || softBot,
    hardBot,
    reason: hardBot
      ? "评论环境异常"
      : softBot
      ? "评论行为异常"
      : "",
  };
}
