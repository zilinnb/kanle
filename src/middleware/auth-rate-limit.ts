import { Request, Response, NextFunction } from "express";
import { getClientIp } from "../utils/ip";

const WINDOW_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 20;
const attempts = new Map<string, number[]>();

function key(req: Request): string {
  return `${req.path}:${getClientIp(req)}`;
}

/** 登录/注册接口简单限流，降低密码爆破与批量注册。 */
export function authRateLimit(req: Request, res: Response, next: NextFunction): void {
  const now = Date.now();
  const k = key(req);
  const recent = (attempts.get(k) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_ATTEMPTS) {
    attempts.set(k, recent);
    res.setHeader("Retry-After", String(Math.ceil(WINDOW_MS / 1000)));
    res.status(429).json({ message: "操作过于频繁，请稍后再试" });
    return;
  }
  recent.push(now);
  attempts.set(k, recent);
  if (attempts.size > 5000) {
    for (const [name, list] of attempts) {
      if (list.every((t) => now - t >= WINDOW_MS)) attempts.delete(name);
    }
  }
  next();
}
