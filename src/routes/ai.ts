import { Router, Response } from "express";
import { AiRecord, SiteSetting } from "../models";
import { authenticate, requireAdmin, AuthRequest } from "../middleware/auth";
import {
  AiSkill,
  chat,
  extractJson,
  generateImage,
  getAiConfig,
  parseSkills,
  plainToHtml,
  sanitizeAiHtml,
  saveSkills,
  logAiRecord,
  stripHtml,
  summarizeArticle,
} from "../services/ai-service";

const router = Router();

type Action =
  | "typo"
  | "polish"
  | "expand"
  | "shorten"
  | "format"
  | "continue"
  | "generate"
  | "custom";

function fail(res: Response, err: any, status = 502) {
  const message = err?.response?.data?.error?.message || err?.message || "AI 请求失败";
  res.status(status).json({ message });
}

async function loadSetting() {
  return await SiteSetting.findByPk(1);
}

function skillPrompt(skills: AiSkill[], skillId: string): string {
  const skill = skills.find((item) => item.id === skillId);
  return skill ? `\n\n请严格遵循用户技能「${skill.name}」：\n${skill.prompt}` : "";
}

const EDIT_SYSTEM = [
  "你是一位非常资深的中文内容编辑、排版师和写作教练。",
  "必须保留输入 HTML 中的全部图片、视频、音乐、链接卡片、data-embed 标记和原有结构。",
  "不要编造原文没有的事实；除非用户明确要求扩写或生成。",
  "返回纯 JSON，不要 Markdown 代码块，不要解释。",
].join("\n");

function buildEditPrompt(action: Action, title: string, html: string, instruction: string) {
  const tasks: Record<Exclude<Action, "custom" | "generate">, string> = {
    typo: "只修正错别字、错误标点、明显语病和重复字词。不要润色，不要改变原意。",
    polish: "润色文字，使表达更自然、简洁、有节奏，保持原意和结构。",
    expand: "在不改变观点和事实的前提下扩写内容，补充过渡、细节和解释，使文章更完整。",
    shorten: "压缩冗余表达，保留核心信息、观点、图片和嵌入块，使文章更精炼。",
    format: "重新做中文文章排版：合理分段，给章节添加 h2/h3 小标题，必要时使用 ul/ol、blockquote，保持所有图片和嵌入块。",
    continue: "从正文结尾自然续写，延续原有语气和主题，不要重复已经写过的内容。",
  };
  const task =
    action === "custom"
      ? `按用户要求修改正文。用户要求：${instruction || "优化表达和排版"}`
      : tasks[action as keyof typeof tasks];
  return [
    `文章标题：${title || "（无标题）"}`,
    `任务：${task}`,
    action !== "custom" && instruction ? `额外要求：${instruction}` : "",
    "请返回 JSON：{\"html\":\"处理后的完整 HTML\"}",
    "正文 HTML：",
    html,
  ]
    .filter(Boolean)
    .join("\n\n");
}

router.post("/chat", authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  const action: Action = [
    "typo",
    "polish",
    "expand",
    "shorten",
    "format",
    "continue",
    "generate",
    "custom",
  ].includes(req.body?.action)
    ? req.body.action
    : "polish";
  const title = String(req.body?.title || "").trim().slice(0, 200);
  const html = String(req.body?.html || req.body?.text || "").slice(0, 60000);
  const instruction = String(req.body?.instruction || "").trim().slice(0, 4000);
  const selectedText = String(req.body?.selectedText || "").trim().slice(0, 6000);
  const skillId = String(req.body?.skillId || "");
  const generateImages = !!req.body?.generateImages;

  if (action !== "generate" && !stripHtml(html) && !html.includes("<img")) {
    res.status(400).json({ message: "正文为空，无法处理" });
    return;
  }

  try {
    const setting = await loadSetting();
    const config = getAiConfig(setting);
    if (!config.apiKey) {
      res.status(400).json({ message: "请先在后台「AI 写作」里填写 API Key" });
      return;
    }
    const skills = parseSkills(setting?.aiSkills);
    const skill = skillPrompt(skills, skillId);

    if (action === "generate") {
      const system =
        EDIT_SYSTEM +
        skill +
        "\n\n你是文章创作 agent。根据用户想法，直接写出一篇完整、可发布的中文文章。";
      const user = [
        `想法：${instruction || title || "写一篇有感而发的文章"}`,
        "要求：标题吸引人但不夸张；正文有开头、2-4 个有信息量的小节、结尾；使用 HTML（h2/p/blockquote/ul 可选）。",
        generateImages ? "正文中至少预留一个图片位置，用 <p>[AI_IMAGE]</p> 标记，稍后由系统替换。" : "",
        "返回 JSON：{\"title\":\"标题\",\"html\":\"正文HTML\",\"summary\":\"2-3句话概括\"}",
      ]
        .filter(Boolean)
        .join("\n\n");
      const raw = await chat(setting, { system, user, temperature: 0.8, maxTokens: 8192 });
      const parsed = extractJson(raw);
      let articleHtml = sanitizeAiHtml(parsed.html || plainToHtml(parsed.content || ""));
      let imageError = "";
      let imageUrl = "";
      if (generateImages && config.imageBaseUrl) {
        try {
          const prompt = `为文章《${parsed.title || title}》生成一张适合作为正文配图的图片，风格干净、有氛围感，不要出现文字。`;
          imageUrl = await generateImage(setting, prompt);
          articleHtml = articleHtml.replace("<p>[AI_IMAGE]</p>", `<p><img src="${imageUrl}" alt="AI 配图" /></p>`);
        } catch (err: any) {
          imageError = err?.message || "配图生成失败";
        }
      }
      void logAiRecord({
        type: "article",
        action: "generate",
        title: String(parsed.title || title || "untitled"),
        prompt: instruction,
        result: articleHtml,
        provider: config.protocol,
        model: config.model,
      });
      res.json({
        action,
        title: String(parsed.title || title || "未命名文章").slice(0, 200),
        html: articleHtml,
        summary: String(parsed.summary || ""),
        imageUrl,
        imageError,
      });
      return;
    }

    const system = EDIT_SYSTEM + skill;
    const user = selectedText
      ? [
          `文章标题：${title || "（无标题）"}`,
          `用户选中的片段：\n${selectedText}`,
          `任务：只处理上面的选中片段。${action === "expand" ? "扩写这个片段，补充细节和过渡，保持原意。" : action === "shorten" ? "压缩这个片段，保留核心信息。" : action === "typo" ? "只修正这个片段里的错别字和标点。" : action === "format" ? "把这个片段排成更易读的 HTML。" : "润色这个片段，使表达更自然。"}${instruction ? ` 用户额外要求：${instruction}` : ""}`,
          "不要改写选中片段之外的正文，不要输出整篇文章。",
          "返回 JSON：{\"html\":\"用于替换选中片段的 HTML 片段\"}",
        ].join("\n\n")
      : buildEditPrompt(action, title, html, instruction);
    const raw = await chat(setting, {
      system,
      user,
      temperature: action === "typo" ? 0.1 : 0.65,
      maxTokens: selectedText ? 4000 : 8192,
    });
    const parsed = extractJson(raw);
    let resultHtml = sanitizeAiHtml(parsed.html || parsed.rewrittenHtml || parsed.content || "");
    if (!resultHtml.trim()) throw new Error("AI 没有返回可用正文");

    if (!selectedText && /<img\b/i.test(html)) {
      const originalImages = Array.from(html.matchAll(/<img\b[^>]*>/gi)).map((m) => m[0]);
      const missing = originalImages.filter((tag) => !resultHtml.includes(tag));
      if (missing.length > 0) resultHtml += `\n<p>${missing.join("")}</p>`;
    }

    void logAiRecord({ type: "article", action, title, prompt: instruction || action, result: resultHtml, provider: getAiConfig(setting).protocol, model: getAiConfig(setting).model });
    res.json({ action, html: resultHtml, selectedText });
  } catch (err) {
    fail(res, err);
  }
});

router.post("/summary", authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const setting = await loadSetting();
    if (setting?.aiSummaryEnabled === false) {
      res.status(400).json({ message: "AI 概括已在后台关闭" });
      return;
    }
    if (!getAiConfig(setting).apiKey) {
      res.status(400).json({ message: "请先配置 AI 接口" });
      return;
    }
    const summary = await summarizeArticle(
      setting,
      String(req.body?.title || ""),
      String(req.body?.html || req.body?.content || "")
    );
    void logAiRecord({
      type: "summary",
      action: "summary",
      title: String(req.body?.title || ""),
      prompt: "summarize",
      result: summary,
      provider: getAiConfig(setting).protocol,
      model: getAiConfig(setting).model,
    });
    res.json({ summary });
  } catch (err) {
    fail(res, err);
  }
});

router.post("/image", authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const setting = await loadSetting();
    const prompt = String(req.body?.prompt || "").trim();
    if (!prompt) {
      res.status(400).json({ message: "请输入绘图提示词" });
      return;
    }
    const url = await generateImage(setting, prompt, String(req.body?.size || ""));
    void logAiRecord({
      type: "image",
      action: "image",
      title: "AI 配图",
      prompt,
      result: url,
      provider: getAiConfig(setting).imageProtocol,
      model: getAiConfig(setting).imageModel,
    });
    res.json({ url });
  } catch (err) {
    fail(res, err);
  }
});

router.post("/cover", authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const setting = await loadSetting();
    const title = String(req.body?.title || "").trim();
    const summary = String(req.body?.summary || "").trim();
    const idea = String(req.body?.idea || "").trim();
    if (!getAiConfig(setting).apiKey) {
      res.status(400).json({ message: "请先配置 AI 接口" });
      return;
    }
    const promptRaw = await chat(setting, {
      system:
        "你是视觉创意总监。根据文章标题、摘要或想法，写一段用于 AI 绘图的英文提示词。要求：画面感强、适合文章封面、横版 16:9、不要出现文字、不要解释。只返回提示词。",
      user: [title && `标题：${title}`, summary && `摘要：${summary}`, idea && `想法：${idea}`]
        .filter(Boolean)
        .join("\n"),
      temperature: 0.8,
      maxTokens: 400,
    });
    const prompt = promptRaw.trim().replace(/^["']|["']$/g, "");
    const url = await generateImage(setting, prompt, "1536x1024");
    void logAiRecord({
      type: "cover",
      action: "cover",
      title,
      prompt,
      result: url,
      provider: getAiConfig(setting).imageProtocol,
      model: getAiConfig(setting).imageModel,
    });
    res.json({ url, prompt });
  } catch (err) {
    fail(res, err);
  }
});

router.get("/skills", authenticate, requireAdmin, async (_req: AuthRequest, res: Response) => {
  const setting = await loadSetting();
  res.json({ skills: parseSkills(setting?.aiSkills) });
});

router.post("/skills", authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const setting = await loadSetting();
    const skills = parseSkills(setting?.aiSkills);
    const name = String(req.body?.name || "").trim().slice(0, 80);
    const prompt = String(req.body?.prompt || "").trim().slice(0, 8000);
    if (!name || !prompt) {
      res.status(400).json({ message: "技能名称和提示词不能为空" });
      return;
    }
    const skill: AiSkill = {
      id: String(req.body?.id || "") || `skill-${Date.now()}`,
      name,
      description: String(req.body?.description || "").slice(0, 300),
      prompt,
      createdAt: new Date().toISOString(),
    };
    const next = [skill, ...skills.filter((item) => item.id !== skill.id && item.name !== name)];
    await setting?.update({ aiSkills: await saveSkills(next) });
    res.json({ skill, skills: next });
  } catch (err) {
    fail(res, err);
  }
});

router.delete("/skills/:id", authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const setting = await loadSetting();
    const next = parseSkills(setting?.aiSkills).filter((item) => item.id !== req.params.id);
    await setting?.update({ aiSkills: await saveSkills(next) });
    res.json({ skills: next });
  } catch (err) {
    fail(res, err);
  }
});

router.post(
  "/skills/from-article",
  authenticate,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const setting = await loadSetting();
      if (!getAiConfig(setting).apiKey) {
        res.status(400).json({ message: "请先配置 AI 接口" });
        return;
      }
      const title = String(req.body?.title || "").trim();
      const content = String(req.body?.html || req.body?.content || "");
      const raw = await chat(setting, {
        system: [
          "你是写作风格分析师。",
          "阅读文章后，提炼一套可复用的写作技能，让 AI 以后能模仿这位作者。",
          "返回 JSON：{\"name\":\"技能名（不超过20字）\",\"description\":\"一句话说明\",\"prompt\":\"给 AI 的详细写作指令，包含语气、结构、句式、开头结尾偏好、禁忌，200-600字\"}",
          "只返回 JSON。",
        ].join("\n"),
        user: `标题：${title || "（无标题）"}\n\n正文：\n${stripHtml(content).slice(0, 12000)}`,
        temperature: 0.4,
        maxTokens: 2000,
      });
      const parsed = extractJson(raw);
      const skills = parseSkills(setting?.aiSkills);
      const skill: AiSkill = {
        id: `skill-${Date.now()}`,
        name: String(parsed.name || title || "我的写作风格").slice(0, 80),
        description: String(parsed.description || "").slice(0, 300),
        prompt: String(parsed.prompt || "").slice(0, 8000),
        createdAt: new Date().toISOString(),
      };
      const next = [skill, ...skills];
      await setting?.update({ aiSkills: await saveSkills(next) });
      res.json({ skill, skills: next });
    } catch (err) {
      fail(res, err);
    }
  }
);

// Backward-compatible endpoint used by older editor builds.
router.post("/article", authenticate, requireAdmin, async (req: AuthRequest, res: Response) => {
  const mode = req.body?.mode === "rewrite" ? "rewrite" : "typo";
  try {
    const setting = await loadSetting();
    if (!getAiConfig(setting).apiKey) {
      res.status(400).json({ message: "请先配置 AI 接口" });
      return;
    }
    const title = String(req.body?.title || "");
    const input = String(req.body?.text || "");
    if (mode === "typo") {
      const corrected = await chat(setting, {
        system:
          "你是严谨的中文校对编辑。只修正错别字、错误标点、明显语病，不改文风。返回 JSON：{\"correctedText\":\"校对后的纯文本\"}",
        user: `标题：${title}\n\n正文：\n${stripHtml(input)}`,
        temperature: 0.1,
        maxTokens: 8192,
      });
      const parsed = extractJson(corrected);
      res.json({ mode, issues: [], correctedText: parsed.correctedText || stripHtml(input) });
      return;
    }
    const rewritten = await chat(setting, {
      system: EDIT_SYSTEM,
      user: `润色以下 HTML，保留全部标签和嵌入块，返回 JSON：{"rewrittenHtml":"..."}\n\n${input}`,
      temperature: 0.65,
      maxTokens: 8192,
    });
    const parsed = extractJson(rewritten);
    res.json({ mode, rewrittenHtml: sanitizeAiHtml(parsed.rewrittenHtml || "") });
  } catch (err) {
    fail(res, err);
  }
});

router.get("/records", authenticate, requireAdmin, async (_req: AuthRequest, res: Response) => {
  const records = await AiRecord.findAll({
    order: [["createdAt", "DESC"]],
    limit: 60,
  });
  res.json({ records });
});

export default router;
