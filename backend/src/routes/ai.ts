import { Router, Request, Response } from "express";
import axios from "axios";
import { SiteSetting } from "../models";
import { authenticate, requireAdmin, AuthRequest } from "../middleware/auth";

const router = Router();

type AiMode = "typo" | "rewrite";

interface TypoIssue {
  original: string;
  corrected: string;
  reason?: string;
}

/** 从模型回复中提取 JSON（兼容 ```json 代码块和前后说明文字）。 */
function extractJson(raw: string): any {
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
    throw new Error("invalid json");
  }
}

/** 只保留基本 HTML，去掉脚本、事件属性和 javascript: 协议。 */
function sanitizeAiHtml(html: string): string {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}

function plainToParagraphs(text: string): string {
  return String(text || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>`)
    .join("\n");
}

router.post(
  "/article",
  authenticate,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    const mode: AiMode = req.body?.mode === "rewrite" ? "rewrite" : "typo";
    const title = String(req.body?.title || "").trim().slice(0, 200);
    const input = String(req.body?.text || "").trim();

    if (!input) {
      res.status(400).json({ message: "正文为空，无法处理" });
      return;
    }
    if (input.length > 30000) {
      res.status(400).json({ message: "正文超过 30000 字，请分段处理" });
      return;
    }

    const setting = await SiteSetting.findByPk(1);
    const apiKey = String(setting?.deepseekApiKey || "").trim();
    if (!apiKey) {
      res.status(400).json({ message: "请先在后台「网站设置 → DeepSeek AI」里填写 API Key" });
      return;
    }

    const systemPrompt =
      mode === "typo"
        ? [
            "你是严谨的中文文章校对编辑。",
            "只找出确定的错别字、错误标点、明显语病和重复字词，不要润色文风，不要改变原意。",
            "返回纯 JSON，不要 Markdown 代码块，不要解释。",
            'JSON 结构：{"issues":[{"original":"原文片段","corrected":"修改后片段","reason":"简短原因"}],"correctedText":"校对后的完整纯文本"}',
            "original 必须是原文中能精确找到的连续片段；如果没有问题，issues 返回空数组。",
          ].join("\n")
        : [
            "你是专业的中文文章编辑和润色作者。",
            "在完全不改变事实、观点和文章结构的前提下，润色文字，使表达更自然、简洁、有节奏。",
            "必须保留输入中的全部 HTML 标签、属性、图片、视频、音乐、链接卡片和 data-embed 标记，不能删除或重排嵌入块。",
            "不要添加原文没有的事实，不要输出解释。",
            "返回纯 JSON，不要 Markdown 代码块：",
            '{"rewrittenHtml":"润色后的完整 HTML"}',
          ].join("\n");

    const userPrompt =
      mode === "typo"
        ? `文章标题：${title || "（无标题）"}\n\n正文：\n${input}`
        : `文章标题：${title || "（无标题）"}\n\n正文 HTML：\n${input}`;

    try {
      const apiRes = await axios.post(
        "https://api.deepseek.com/chat/completions",
        {
          model: "deepseek-chat",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: mode === "typo" ? 0.1 : 0.7,
          max_tokens: 8192,
          stream: false,
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          timeout: 90000,
          validateStatus: () => true,
        }
      );

      if (apiRes.status < 200 || apiRes.status >= 300) {
        const detail =
          apiRes.data?.error?.message ||
          apiRes.data?.message ||
          `DeepSeek API 返回 ${apiRes.status}`;
        const message =
          apiRes.status === 401
            ? "DeepSeek API Key 无效，请检查网站设置"
            : apiRes.status === 429
              ? "DeepSeek API 请求过于频繁，请稍后再试"
              : `DeepSeek 请求失败：${detail}`;
        res.status(502).json({ message });
        return;
      }

      const content = apiRes.data?.choices?.[0]?.message?.content;
      if (!content || typeof content !== "string") {
        res.status(502).json({ message: "DeepSeek 没有返回内容" });
        return;
      }

      let parsed: any;
      try {
        parsed = extractJson(content);
      } catch {
        res.status(502).json({ message: "DeepSeek 返回格式无法解析，请重试" });
        return;
      }

      if (mode === "typo") {
        const issues: TypoIssue[] = Array.isArray(parsed.issues)
          ? parsed.issues
              .filter(
                (item: any) =>
                  item &&
                  typeof item.original === "string" &&
                  typeof item.corrected === "string" &&
                  item.original &&
                  item.original !== item.corrected
              )
              .slice(0, 100)
              .map((item: any) => ({
                original: item.original,
                corrected: item.corrected,
                reason: typeof item.reason === "string" ? item.reason : "",
              }))
          : [];

        res.json({
          mode,
          issues,
          correctedText: typeof parsed.correctedText === "string" ? parsed.correctedText : input,
        });
        return;
      }

      const rewrittenHtml =
        typeof parsed.rewrittenHtml === "string" && parsed.rewrittenHtml.trim()
          ? sanitizeAiHtml(parsed.rewrittenHtml)
          : plainToParagraphs(parsed.rewrittenText || parsed.text || "");

      if (!rewrittenHtml.trim()) {
        res.status(502).json({ message: "DeepSeek 没有返回改写内容" });
        return;
      }

      res.json({ mode, rewrittenHtml });
    } catch (err: any) {
      if (err?.code === "ECONNABORTED") {
        res.status(504).json({ message: "DeepSeek 响应超时，请稍后重试" });
        return;
      }
      console.error("[ai] DeepSeek request error:", err?.message || err);
      res.status(502).json({ message: "连接 DeepSeek 失败，请稍后重试" });
    }
  }
);

export default router;
