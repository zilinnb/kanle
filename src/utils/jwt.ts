import jwt from "jsonwebtoken";
import dotenv from "dotenv";

dotenv.config();

const configuredSecret = process.env.JWT_SECRET || "";
if (!configuredSecret) {
  throw new Error("JWT_SECRET 未配置，拒绝启动");
}
if (process.env.NODE_ENV === "production" && configuredSecret.length < 32) {
  console.warn("[security] JWT_SECRET 长度不足 32，建议更换为更强的随机密钥");
}
const JWT_SECRET = configuredSecret;
const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN || "7d") as jwt.SignOptions["expiresIn"];

export interface TokenPayload {
  id: string;
  email: string;
  role: string;
}

export function generateToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

export function verifyToken(token: string): TokenPayload {
  return jwt.verify(token, JWT_SECRET) as TokenPayload;
}
