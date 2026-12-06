import axios from "axios";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import he from "he";
import { AiRecord, SiteSetting } from "../models";

export type AiProtocol = "openai" | "claude";
export type AiSkill = {
  id: string;
  name: string;
  description: string;
  prompt: string;
  createdAt: string;
};

type ChatOptions = {
  system: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
};

export function normalizeBase(url: string): string {
  return String(url || "").trim().replace(/\/+$/, "");
}

export function getAiKey(setting: SiteSetting | null): string {
  return String(setting?.aiApiKey || setting?.deepseekApiKey || "").trim();
}

export function getAiConfig(setting: SiteSetting | null) {
  const protocol: AiProtocol = setting?.aiProtocol === "claude" ? "claude" : "openai";
  const baseUrl = normalizeBase(setting?.aiBaseUrl || "https://api.deepseek.com");
  const model = String(setting?.aiModel || "deepseek-chat").trim();
  const apiKey = getAiKey(setting);
  const imageProtocol = setting?.aiImageProtocol === "custom" ? "custom" : "openai";
  return {
    protocol,
    baseUrl,
    model,
    apiKey,
    imageProtocol,
    imageBaseUrl: normalizeBase(setting?.aiImageBaseUrl || ""),
    imageApiKey: String(setting?.aiImageApiKey || "").trim(),
    imageModel: String(setting?.aiImageModel || "gpt-image-1").trim(),
    imageSize: String(setting?.aiImageSize || "1024x1024").trim(),
    summaryEnabled: setting?.aiSummaryEnabled !== false,
  };
}

function chatEndpoint(baseUrl: string, protocol: AiProtocol): string {
  const base = normalizeBase(baseUrl);
  if (protocol === "claude") {
    if (/\/v1\/messages$/.test(base)) return base;
    if (/\/v1$/.test(base)) return `${base}/messages`;
    return `${base}/v1/messages`;
  }
  if (/\/chat\/completions$/.test(base)) return base;
  return `${base}/chat/completions`;
}

export async function chat(setting: SiteSetting | null, options: ChatOptions): Promise<string> {
  const config = getAiConfig(setting);
  if (!config.apiKey) {
    throw new Error("请先在后台「AI 写作」里填写 API Key");
  }
  if (!config.baseUrl || !config.model) {
    throw new Error("请先配置 AI 接口地址和模型");
  }

  const endpoint = chatEndpoint(config.baseUrl, config.protocol);
  const temperature = options.temperature ?? 0.7;
  const maxTokens = options.maxTokens ?? 8192;

  let body: Record<string, unknown>;
  let headers: Record<string, string>;

  if (config.protocol === "claude") {
    body = {
      model: config.model,
      max_tokens: maxTokens,
      temperature,
      system: options.system,
      messages: [{ role: "user", content: options.user }],
    };
    headers = {
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    };
  } else {
    body = {
      model: config.model,
      messages: [
        { role: "system", content: options.system },
        { role: "user", content: options.user },
      ],
      temperature,
      max_tokens: maxTokens,
      stream: false,
    };
    if (options.json) body.response_format = { type: "json_object" };
    headers = {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    };
  }

  const res = await axios.post(endpoint, body, {
    headers,
    timeout: 120000,
    validateStatus: () => true,
  });

  if (res.status < 200 || res.status >= 300) {
    const detail =
      res.data?.error?.message || res.data?.message || `AI 接口返回 ${res.status}`;
    throw new Error(detail);
  }

  let text = "";
  if (config.protocol === "claude") {
    const blocks = Array.isArray(res.data?.content) ? res.data.content : [];
    text = blocks
      .filter((block: any) => block?.type === "text")
      .map((block: any) => String(block.text || ""))
      .join("\n");
  } else {
    text = res.data?.choices?.[0]?.message?.content || "";
  }

  if (!text || typeof text !== "string") {
    throw new Error("AI 没有返回内容");
  }
  return text;
}

export function extractJson(raw: string): any {
  const text = String(raw || "").trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error("AI 返回格式无法解析");
  }
}

export function stripHtml(html: string): string {
  // 富文本块的完整 HTML 存在 data-rich-html-content 属性里（已转义）；
  // 先展开它，再解码并剥标签，否则整块会被当成一个 div 直接丢掉。
  const expanded = String(html || "")
    .replace(
      /<div[^>]*\bdata-rich-html-content=(["'])([\s\S]*?)\1[^>]*>[\s\S]*?<\/div>/gi,
      (_match, _quote, encoded: string) => encoded
    )
    .replace(
      /<div[^>]*\bdata-rich-html(?:=(?:["'][^"']*["']|[^\s>]+))?[^>]*>([\s\S]*?)<\/div>/gi,
      "$1"
    );

  return he
    .decode(he.decode(expanded))
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeAiHtml(html: string): string {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "")
    .trim();
}

export function plainToHtml(text: string): string {
  return String(text || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>`)
    .join("\n");
}

export function parseSkills(raw: string | null | undefined): AiSkill[] {
  try {
    const value = JSON.parse(String(raw || "[]"));
    if (!Array.isArray(value)) return [];
    return value
      .filter((item) => item && typeof item.name === "string" && typeof item.prompt === "string")
      .map((item) => ({
        id: String(item.id || crypto.randomUUID()),
        name: String(item.name).slice(0, 80),
        description: String(item.description || "").slice(0, 300),
        prompt: String(item.prompt).slice(0, 8000),
        createdAt: String(item.createdAt || new Date().toISOString()),
      }))
      .slice(0, 60);
  } catch {
    return [];
  }
}

export async function saveSkills(skills: AiSkill[]): Promise<string> {
  return JSON.stringify(skills.slice(0, 60));
}

export async function summarizeArticle(
  setting: SiteSetting | null,
  title: string,
  content: string
): Promise<string> {
  const text = stripHtml(content).slice(0, 12000);
  if (!text) throw new Error("正文为空，无法生成概括");
  const system = [
    "你是一位中文内容编辑。",
    "请阅读文章，并用 2-4 句、总共不超过 180 字概括文章真正讲了什么。",
    "要具体，包含主题、核心观点/事件、结论或对读者的价值，不要空话套话，不要分点。",
    "只返回概括正文，不要标题、不要引号、不要解释。",
  ].join("\n");
  const user = `标题：${title || "（无标题）"}\n\n正文：\n${text}`;
  return (await chat(setting, { system, user, temperature: 0.3, maxTokens: 500 })).trim();
}

function ensureAiDir(): string {
  const dir = path.join(__dirname, "../../public/uploads/ai");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function saveImageBuffer(buffer: Buffer, contentType = "image/png"): Promise<string> {
  const dir = ensureAiDir();
  const ext = contentType.includes("jpeg") ? "jpg" : contentType.includes("webp") ? "webp" : "png";
  const name = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  fs.writeFileSync(path.join(dir, name), buffer);
  return `/uploads/ai/${name}`;
}

async function persistImagePayload(payload: any): Promise<string> {
  const data = payload?.data?.[0] || payload?.images?.[0] || payload?.output?.[0] || payload;
  const url =
    data?.url ||
    (Array.isArray(data) ? data[0]?.url : "") ||
    payload?.url ||
    "";
  const b64 = data?.b64_json || payload?.b64_json || data?.base64 || payload?.base64 || "";

  if (b64) {
    const clean = String(b64).replace(/^data:[^;]+;base64,/, "");
    return saveImageBuffer(Buffer.from(clean, "base64"), "image/png");
  }
  if (url) {
    if (String(url).startsWith("data:")) {
      const [, base64] = String(url).split(",");
      return saveImageBuffer(Buffer.from(base64 || "", "base64"), "image/png");
    }
    const img = await axios.get(url, { responseType: "arraybuffer", timeout: 120000 });
    return saveImageBuffer(Buffer.from(img.data), String(img.headers["content-type"] || "image/png"));
  }
  throw new Error("绘图接口没有返回图片地址");
}

export async function logAiRecord(params: {
  type: string;
  action: string;
  title: string;
  prompt: string;
  result: string;
  postId?: string | null;
  provider?: string;
  model?: string;
  status?: string;
}) {
  try {
    await AiRecord.create({
      type: params.type,
      action: params.action,
      postId: params.postId || null,
      title: String(params.title || "").slice(0, 300),
      prompt: String(params.prompt || "").slice(0, 8000),
      result: String(params.result || "").slice(0, 12000),
      provider: String(params.provider || "openai"),
      model: String(params.model || ""),
      status: String(params.status || "success"),
    });
  } catch (err: any) {
    console.error("[ai-record] save failed:", err?.message || err);
  }
}
export async function generateImage(
  setting: SiteSetting | null,
  prompt: string,
  size?: string
): Promise<string> {
  const config = getAiConfig(setting);
  if (!config.imageBaseUrl) throw new Error("请先在后台配置绘图接口地址");
  const key = config.imageApiKey || config.apiKey;
  if (!key) throw new Error("请先在后台配置绘图 API Key");
  const imageSize = size || config.imageSize || "1024x1024";

  if (config.imageProtocol === "custom") {
    const res = await axios.post(
      config.imageBaseUrl,
      { prompt, size: imageSize, model: config.imageModel },
      {
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        timeout: 180000,
        validateStatus: () => true,
      }
    );
    if (res.status < 200 || res.status >= 300) {
      throw new Error(res.data?.error?.message || res.data?.message || `绘图接口返回 ${res.status}`);
    }
    return persistImagePayload(res.data);
  }

  const endpoint = /\/images\/generations$/.test(config.imageBaseUrl)
    ? config.imageBaseUrl
    : `${config.imageBaseUrl}/images/generations`;
  const res = await axios.post(
    endpoint,
    {
      model: config.imageModel,
      prompt,
      n: 1,
      size: imageSize,
    },
    {
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      timeout: 180000,
      validateStatus: () => true,
    }
  );
  if (res.status < 200 || res.status >= 300) {
    throw new Error(res.data?.error?.message || res.data?.message || `绘图接口返回 ${res.status}`);
  }
  return persistImagePayload(res.data);
}
