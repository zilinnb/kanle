"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Loader2, X, Image as ImageIcon, MapPin, Heart, MessageSquare, Pin, Link2, FolderOpen, Sparkles, Coffee, LayoutList } from "lucide-react";
import ArticleEditor, { buildMusicEmbedHtml, buildLinkCardHtml, buildVideoEmbedHtml } from "@/components/ArticleEditor";
import MediaPicker from "@/components/MediaPicker";
import { apiFetch, getToken } from "@/lib/api-fetch";
import { uploadImage, toAbsoluteUrl } from "@/lib/upload";
import { wgs84ToGcj02 } from "@/lib/coord-transform";
import { useSiteSettings } from "@/lib/site-settings-store";
import type { PostMusic, PostVideo, LinkCard } from "@/lib/mock-data";

interface ArticleEditorPageProps {
  articleId?: string;
}

type AiAction =
  | "typo"
  | "polish"
  | "expand"
  | "shorten"
  | "format"
  | "continue"
  | "generate"
  | "custom";

interface AiSkill {
  id: string;
  name: string;
  description: string;
  prompt: string;
}

interface AiResult {
  action: AiAction;
  html?: string;
  title?: string;
  summary?: string;
  imageUrl?: string;
  imageError?: string;
  selectedText?: string;
}

function htmlToPlainText(html: string): string {
  if (typeof document === "undefined") return html.replace(/<[^>]+>/g, " ");
  const el = document.createElement("div");
  el.innerHTML = html;
  return (el.textContent || "").replace(/\u00a0/g, " ").trim();
}

export default function ArticleEditorPage({ articleId }: ArticleEditorPageProps) {
  const router = useRouter();
  const isEdit = !!articleId;

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [cover, setCover] = useState("");
  const [articleType, setArticleType] = useState<"original" | "repost" | "ai">("original");
  const [repostUrl, setRepostUrl] = useState("");
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState<null | "published" | "draft">(null);
  const [exitOpen, setExitOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<null | "published" | "draft">(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [region, setRegion] = useState("");
  const [locating, setLocating] = useState(false);
  const [likesDisabled, setLikesDisabled] = useState(false);
  const [commentsDisabled, setCommentsDisabled] = useState(false);
  const [appreciationEnabled, setAppreciationEnabled] = useState(true);
  const [showInFeed, setShowInFeed] = useState(true);
  const [pinned, setPinned] = useState(false);
  const appreciationGlobalEnabled = useSiteSettings((s) => s.appreciationEnabled);
  const appreciationQr = useSiteSettings((s) => s.appreciationQr);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState<AiAction | null>(null);
  const [aiResult, setAiResult] = useState<AiResult | null>(null);
  const [aiError, setAiError] = useState("");
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiInstruction, setAiInstruction] = useState("");
  const [aiSkills, setAiSkills] = useState<AiSkill[]>([]);
  const [selectedSkill, setSelectedSkill] = useState("");
  const [aiSummary, setAiSummary] = useState("");
  const [aiSummaryLoading, setAiSummaryLoading] = useState(false);
  const [aiCoverLoading, setAiCoverLoading] = useState(false);
  const [aiImageLoading, setAiImageLoading] = useState(false);
  const [generateImages, setGenerateImages] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  // 编辑模式：加载完成后记录初始快照，用于判断是否有未保存改动
  const initialSnapshotRef = useRef<{ title: string; content: string } | null>(null);

  useEffect(() => {
    if (!articleId) return;
    (async () => {
      try {
        const res = await apiFetch(`/posts/${articleId}`);
        if (!res.ok) throw new Error("加载失败");
        const data = await res.json();
        setTitle(data.title || "");
        setAiSummary(data.aiSummary || "");
        let mergedContent = data.content || "";

        // 旧数据兼容：将独立的 music/linkCard/video 字段注入到 content 中作为内联嵌入块
        // 新文章已内联到正文，这些字段为 null，不会触发注入
        if (data.music && !/data-embed="music"/.test(mergedContent)) {
          mergedContent += buildMusicEmbedHtml(data.music as PostMusic);
        }
        if (data.linkCard && !/class="[^"]*link-card[^"]*"/.test(mergedContent)) {
          mergedContent += buildLinkCardHtml(data.linkCard as LinkCard);
        }
        if (data.video && !/data-embed="video"/.test(mergedContent)) {
          mergedContent += buildVideoEmbedHtml(data.video as PostVideo);
        }

        setContent(mergedContent);
        setCover(data.cover || "");
        setArticleType(data.articleType || "original");
        setRepostUrl(data.repostUrl || "");
        setRegion(data.region || "");
        setLikesDisabled(!!data.likesDisabled);
        setCommentsDisabled(!!data.commentsDisabled);
        setAppreciationEnabled(data.appreciationEnabled !== false);
        setShowInFeed(data.showInFeed !== false);
        setPinned(!!data.pinned);
        initialSnapshotRef.current = { title: data.title || "", content: mergedContent };
      } catch (err) {
        alert(err instanceof Error ? err.message : "加载文章失败");
        router.push("/admin/articles");
      } finally {
        setLoading(false);
      }
    })();
  }, [articleId, router]);

  const handleAutoLocate = useCallback(async () => {
    setLocating(true);
    try {
      // 优先使用浏览器 GPS 定位（精度最高）
      if (navigator.geolocation) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 20000,
              maximumAge: 0,
            });
          });
          const { longitude, latitude } = pos.coords;
          const [gcjLng, gcjLat] = wgs84ToGcj02(longitude, latitude);
          const regeoRes = await apiFetch(`/location/regeo?lng=${gcjLng}&lat=${gcjLat}`);
          if (regeoRes.ok) {
            const regeoData = await regeoRes.json();
            if (regeoData.province) {
              setRegion(regeoData.province);
              return;
            }
          }
        } catch {
          // GPS 失败（权限拒绝或超时），降级到 IP
        }
      }
      // IP 定位兜底
      const res = await apiFetch("/location/ip");
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "定位失败");
      }
      const data = await res.json();
      if (data.province) {
        setRegion(data.province);
      } else {
        throw new Error("无法获取定位信息");
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "定位失败");
    } finally {
      setLocating(false);
    }
  }, []);

  const handleCoverUpload = useCallback(async (file: File) => {
    const token = getToken();
    if (!token) {
      alert("请先登录");
      return;
    }
    setUploadingCover(true);
    try {
      const url = await uploadImage(file, token);
      setCover(url);
    } catch (err) {
      alert(err instanceof Error ? err.message : "封面上传失败");
    } finally {
      setUploadingCover(false);
    }
  }, []);

  const onCoverChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleCoverUpload(file);
      e.target.value = "";
    },
    [handleCoverUpload]
  );

  const loadSkills = useCallback(async () => {
    try {
      const res = await apiFetch("/ai/skills");
      if (!res.ok) return;
      const data = await res.json();
      setAiSkills(Array.isArray(data.skills) ? data.skills : []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (aiPanelOpen) loadSkills();
  }, [aiPanelOpen, loadSkills]);

  const handleAi = useCallback(
    async (action: AiAction, instructionOverride?: string) => {
      const plain = htmlToPlainText(content);
      if (action !== "generate" && !plain && !content.includes("<img")) {
        alert("正文为空，无法处理");
        return;
      }
      const instruction = (instructionOverride ?? aiInstruction).trim();
      if (action === "generate" && !instruction) {
        alert("请先写下你的想法，再让 AI 生成文章");
        return;
      }
      const selectedText = window.getSelection()?.toString().trim() || "";
      setAiLoading(action);
      setAiError("");
      setAiResult(null);
      try {
        const res = await apiFetch("/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            title,
            html: content,
            instruction,
            skillId: selectedSkill,
            selectedText: action === "generate" ? "" : selectedText,
            generateImages: action === "generate" ? generateImages : false,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setAiError(data.message || "AI 处理失败");
          return;
        }
        setAiResult({
          action,
          html: data.html || "",
          title: data.title || "",
          summary: data.summary || "",
          imageUrl: data.imageUrl || "",
          imageError: data.imageError || "",
          selectedText: data.selectedText || selectedText,
        });
      } catch {
        setAiError("网络错误，请稍后重试");
      } finally {
        setAiLoading(null);
      }
    },
    [content, title, aiInstruction, selectedSkill, generateImages]
  );

  const applyAiResult = useCallback(() => {
    if (!aiResult) return;
    if (aiResult.title) setTitle(aiResult.title);
    if (aiResult.html) {
      if (aiResult.selectedText) {
        setContent((prev) => prev.replace(aiResult.selectedText!, aiResult.html!));
      } else {
        setContent(aiResult.html);
      }
    }
    if (aiResult.summary) setAiSummary(aiResult.summary);
    if (aiResult.imageUrl && !cover) setCover(aiResult.imageUrl);
    setAiResult(null);
  }, [aiResult, cover]);

  const handleSummary = useCallback(async () => {
    if (!htmlToPlainText(content)) {
      alert("正文为空，无法生成概括");
      return;
    }
    setAiSummaryLoading(true);
    setAiError("");
    try {
      const res = await apiFetch("/ai/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, html: content }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiError(data.message || "生成概括失败");
        return;
      }
      setAiSummary(data.summary || "");
    } catch {
      setAiError("网络错误，请稍后重试");
    } finally {
      setAiSummaryLoading(false);
    }
  }, [title, content]);

  const handleAiCover = useCallback(async () => {
    setAiCoverLoading(true);
    setAiError("");
    try {
      const res = await apiFetch("/ai/cover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          summary: aiSummary || htmlToPlainText(content).slice(0, 300),
          idea: aiInstruction,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiError(data.message || "生成封面失败");
        return;
      }
      if (data.url) setCover(data.url);
    } catch {
      setAiError("网络错误，请稍后重试");
    } finally {
      setAiCoverLoading(false);
    }
  }, [title, aiSummary, content, aiInstruction]);

  const handleAiImage = useCallback(async () => {
    const prompt = window.prompt("描述这张配图（留空则根据标题自动生成）", "")?.trim();
    if (prompt === undefined) return;
    setAiImageLoading(true);
    setAiError("");
    try {
      const res = await apiFetch("/ai/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt || `文章《${title}》的配图，干净有氛围感，不要文字` }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiError(data.message || "生成配图失败");
        return;
      }
      if (data.url) setContent((prev) => `${prev}\n<p><img src="${data.url}" alt="AI 配图" /></p>`);
    } catch {
      setAiError("网络错误，请稍后重试");
    } finally {
      setAiImageLoading(false);
    }
  }, [title]);

  const handleCreateSkill = useCallback(async () => {
    const name = window.prompt("技能名称，例如：我的随笔风格")?.trim();
    if (!name) return;
    const prompt = window.prompt("技能提示词：告诉 AI 应该怎么模仿这个风格/工作流")?.trim();
    if (!prompt) return;
    setAiError("");
    try {
      const res = await apiFetch("/ai/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, prompt }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiError(data.message || "安装技能失败");
        return;
      }
      if (Array.isArray(data.skills)) setAiSkills(data.skills);
      if (data.skill?.id) setSelectedSkill(data.skill.id);
    } catch {
      setAiError("网络错误，请稍后重试");
    }
  }, []);
  const handleGenerateSkill = useCallback(async () => {
    if (!htmlToPlainText(content)) {
      alert("正文为空，无法生成技能");
      return;
    }
    setAiError("");
    try {
      const res = await apiFetch("/ai/skills/from-article", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, html: content }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiError(data.message || "生成技能失败");
        return;
      }
      if (Array.isArray(data.skills)) setAiSkills(data.skills);
      if (data.skill?.id) setSelectedSkill(data.skill.id);
    } catch {
      setAiError("网络错误，请稍后重试");
    }
  }, [title, content]);


  const leaveToArticles = useCallback(() => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => {
      router.push("/admin/articles");
      router.refresh();
    }, 280);
  }, [leaving, router]);

  const handleSave = useCallback(async (status: "published" | "draft" = "published") => {
    if (status === "published") {
      if (!title.trim()) {
        alert("请输入标题");
        return;
      }
      if (!content.trim()) {
        alert("请输入正文内容");
        return;
      }
      if (articleType === "repost" && !repostUrl.trim()) {
        alert("转载文章请填写转载来源链接");
        return;
      }
    }
    setSaving(status);
    try {
      const token = getToken();
      if (!token) {
        alert("请先登录");
        router.push("/admin");
        return;
      }
      const body: Record<string, unknown> = {
        type: "article" as const,
        title: title.trim(),
        content,
        excerpt: title.trim(),
        aiSummary,
        cover,
        category: "",
        articleType,
        repostUrl: articleType === "repost" ? repostUrl.trim() : "",
        region: region || undefined,
        likesDisabled,
        commentsDisabled,
        appreciationEnabled,
        showInFeed,
        pinned,
        status,
      };

      if (isEdit) {
        // 编辑时清除独立的 music/linkCard/video 字段（已内联到 content 中）
        // 避免文章详情页 fallback 渲染导致重复显示
        body.music = null;
        body.linkCard = null;
        body.video = null;
        const res = await apiFetch(`/posts/${articleId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || "保存失败");
        }
      } else {
        const res = await apiFetch(`/posts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || "发布失败");
        }
      }

      savedDraftRef.current = true;
      setSaveNotice(status);
      setLeaving(true);
      window.setTimeout(() => {
        router.push("/admin/articles");
        router.refresh();
      }, 420);
    } catch (err) {
      alert(err instanceof Error ? err.message : "操作失败");
    } finally {
      setSaving(null);
    }
  }, [title, content, aiSummary, cover, articleType, repostUrl, region, likesDisabled, commentsDisabled, appreciationEnabled, showInFeed, pinned, isEdit, articleId, router]);

  // 判断是否有未保存改动
  // - 新建模式：标题或正文任一非空即视为有内容
  // - 编辑模式：与初始快照比较，任一不同即视为有改动
  const hasUnsavedContent = useCallback(() => {
    if (!isEdit) {
      return title.trim().length > 0 || content.trim().length > 0;
    }
    const snap = initialSnapshotRef.current;
    if (!snap) return false;
    return snap.title !== title || snap.content !== content;
  }, [title, content, isEdit]);

  // 草稿提交状态记录：避免保存后触发 beforeunload 提示
  const savedDraftRef = useRef(false);

  // 返回按钮：无改动直接淡出离开；有未保存内容时用自定义弹窗确认
  const handleBack = useCallback(() => {
    if (savedDraftRef.current || !hasUnsavedContent()) {
      leaveToArticles();
      return;
    }
    setExitOpen(true);
  }, [hasUnsavedContent, leaveToArticles]);

  // 浏览器关闭/刷新时提醒（仅当有未保存内容时）
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (savedDraftRef.current) return;
      if (hasUnsavedContent()) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hasUnsavedContent]);

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-adm-text-tertiary" />
      </div>
    );
  }

  return (
    <>
      <div
        className={`mx-auto max-w-[1400px] px-4 py-4 transition-all duration-300 ease-out lg:flex lg:h-[calc(100dvh-100px)] lg:flex-col lg:overflow-hidden lg:py-0 ${
          leaving ? "pointer-events-none -translate-y-1 opacity-0" : "opacity-100"
        }`}
      >
      {/* 顶部一行：返回 + 标题 + 草稿 + 发布按钮 — 移动端吸顶，桌面端固定不滚动 */}
      <div className="sticky top-14 z-20 -mx-4 mb-3 flex items-center gap-2 bg-adm-bg px-4 py-2 lg:static lg:z-auto lg:mb-0 lg:shrink-0 lg:border-b lg:border-adm-border lg:py-2.5">
        <button
          type="button"
          onClick={handleBack}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-adm-text-secondary transition-all hover:bg-adm-card-hover active:scale-95"
          aria-label="返回"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="标题"
          maxLength={200}
          className="min-w-0 flex-1 rounded-xl border border-adm-border bg-adm-card px-4 py-2.5 text-lg font-bold text-adm-text placeholder:text-adm-text-tertiary focus:outline-none focus:ring-2 focus:ring-gray-400/30 dark:bg-[#1e1e22]"
        />
        <button
          type="button"
          onClick={() => handleSave("draft")}
          disabled={saving !== null || leaving}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-adm-border bg-adm-card px-4 py-2.5 text-sm font-medium text-adm-text-secondary transition-all hover:bg-adm-card-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#1e1e22]"
        >
          {saving === "draft" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          保存草稿
        </button>
        <button
          type="button"
          onClick={() => handleSave("published")}
          disabled={saving !== null || leaving || !title.trim()}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-gray-900 px-5 py-2.5 text-sm font-medium text-white transition-all hover:bg-gray-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-500 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200 dark:disabled:bg-white/10 dark:disabled:text-gray-600"
        >
          {saving === "published" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {isEdit ? "保存" : "发布"}
        </button>
      </div>

      {/* 文章类型选择 */}
      <div className="mb-3 flex flex-wrap items-center gap-2 lg:-mx-4 lg:mb-0 lg:shrink-0 lg:border-b lg:border-adm-border lg:px-4 lg:py-2">
        <span className="shrink-0 text-xs font-medium text-adm-text-secondary">类型</span>
        <div className="flex gap-1">
          {[
            { value: "original", label: "原创" },
            { value: "repost", label: "转载" },
            { value: "ai", label: "AI生成" },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setArticleType(opt.value as "original" | "repost" | "ai")}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                articleType === opt.value
                  ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                  : "bg-adm-input text-adm-text-secondary hover:bg-adm-card-hover"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {/* 转载链接输入框 */}
        {articleType === "repost" && (
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <Link2 className="h-3.5 w-3.5 shrink-0 text-adm-text-tertiary" />
            <input
              type="url"
              value={repostUrl}
              onChange={(e) => setRepostUrl(e.target.value)}
              placeholder="转载来源链接（必填）"
              maxLength={500}
              className="min-w-0 flex-1 rounded-lg border border-adm-border bg-adm-card px-3 py-1.5 text-xs text-adm-text placeholder:text-adm-text-tertiary focus:outline-none focus:ring-2 focus:ring-gray-400/30 dark:bg-[#1e1e22]"
            />
          </div>
        )}
      </div>

      {/* AI 写作助手 */}
      <div className="mb-3 rounded-xl border border-adm-border bg-adm-card lg:mb-2">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          <button
            type="button"
            onClick={() => setAiPanelOpen((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg bg-adm-input px-2.5 py-1.5 text-xs font-medium text-adm-text transition-colors hover:bg-adm-card-hover"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI 助手
          </button>
          {[
            ["typo", "校对"],
            ["polish", "润色"],
            ["expand", "扩写"],
            ["format", "排版"],
          ].map(([action, label]) => (
            <button
              key={action}
              type="button"
              onClick={() => handleAi(action as AiAction)}
              disabled={aiLoading !== null}
              className="flex items-center gap-1.5 rounded-lg border border-adm-border bg-adm-input px-2.5 py-1.5 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {aiLoading === action ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={handleSummary}
            disabled={aiSummaryLoading || aiLoading !== null}
            className="flex items-center gap-1.5 rounded-lg border border-adm-border bg-adm-input px-2.5 py-1.5 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:opacity-50"
          >
            {aiSummaryLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            AI 概括
          </button>
          <button
            type="button"
            onClick={handleAiCover}
            disabled={aiCoverLoading}
            className="flex items-center gap-1.5 rounded-lg border border-adm-border bg-adm-input px-2.5 py-1.5 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:opacity-50"
          >
            {aiCoverLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
            AI 封面
          </button>
          <button
            type="button"
            onClick={handleAiImage}
            disabled={aiImageLoading}
            className="flex items-center gap-1.5 rounded-lg border border-adm-border bg-adm-input px-2.5 py-1.5 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:opacity-50"
          >
            {aiImageLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
            AI 配图
          </button>
          {aiError && <span className="text-xs text-red-500">{aiError}</span>}
          {aiLoading && <span className="text-xs text-adm-text-tertiary">AI 处理中…</span>}
        </div>

        {aiPanelOpen && (
          <div className="space-y-3 border-t border-adm-border px-3 py-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                ["shorten", "缩写"],
                ["continue", "续写"],
                ["custom", "自定义执行"],
              ].map(([action, label]) => (
                <button
                  key={action}
                  type="button"
                  onClick={() => handleAi(action as AiAction)}
                  disabled={aiLoading !== null}
                  className="rounded-lg border border-adm-border bg-adm-input px-2.5 py-1.5 text-xs text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:opacity-50"
                >
                  {label}
                </button>
              ))}
            </div>

            <textarea
              value={aiInstruction}
              onChange={(e) => setAiInstruction(e.target.value)}
              rows={3}
              placeholder="告诉 AI 你的想法：比如写一篇关于秋天和旧电脑的文章；或者对上面操作补充要求……"
              className="w-full resize-y rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-xs leading-5 text-adm-text placeholder:text-adm-text-tertiary focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
            />
            <p className="text-[11px] text-adm-text-tertiary">提示：在正文中选中一段文字后再点扩写/润色/缩写，AI 只处理选中的片段。</p>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-adm-text-secondary">
                <input
                  type="checkbox"
                  checked={generateImages}
                  onChange={(e) => setGenerateImages(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-adm-border text-adm-primary"
                />
                生成文章时顺便生成一张配图
              </label>
              <button
                type="button"
                onClick={() => handleAi("generate")}
                disabled={aiLoading !== null}
                className="flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-gray-700 disabled:opacity-50 dark:bg-white dark:text-gray-900"
              >
                {aiLoading === "generate" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                根据想法生成文章
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-adm-border pt-2">
              <select
                value={selectedSkill}
                onChange={(e) => setSelectedSkill(e.target.value)}
                className="min-w-[160px] flex-1 rounded-lg border border-adm-border bg-adm-bg px-2.5 py-1.5 text-xs text-adm-text focus:outline-none"
              >
                <option value="">不使用自定义技能</option>
                {aiSkills.map((skill) => (
                  <option key={skill.id} value={skill.id}>
                    {skill.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleCreateSkill}
                className="rounded-lg border border-adm-border bg-adm-input px-2.5 py-1.5 text-xs text-adm-text-secondary transition-colors hover:bg-adm-card-hover"
              >
                安装技能
              </button>
              <button
                type="button"
                onClick={handleGenerateSkill}
                className="rounded-lg border border-adm-border bg-adm-input px-2.5 py-1.5 text-xs text-adm-text-secondary transition-colors hover:bg-adm-card-hover"
              >
                从当前文章生成技能
              </button>
              <button
                type="button"
                onClick={loadSkills}
                className="rounded-lg border border-adm-border bg-adm-input px-2.5 py-1.5 text-xs text-adm-text-secondary transition-colors hover:bg-adm-card-hover"
              >
                刷新技能
              </button>
            </div>
            {aiSummary && (
              <p className="rounded-lg bg-adm-input px-3 py-2 text-xs leading-5 text-adm-text-secondary">
                AI 概括：{aiSummary}
              </p>
            )}
          </div>
        )}
      </div>
      {/* 左右分栏：编辑器（左/中） + 封面（右） — 桌面端各自独立滚动 */}
      <div className="flex flex-col gap-4 lg:min-h-0 lg:flex-1 lg:flex-row lg:gap-4 lg:overflow-hidden lg:py-4">
        {/* 编辑区域 — 桌面端独立滚动 */}
        <div className="min-w-0 flex-1 lg:overflow-y-auto lg:pr-1">
          <ArticleEditor
            value={content}
            onChange={setContent}
            token={getToken() || ""}
            placeholder="开始写作..."
          />
        </div>

        {/* 封面 + 定位 + 互动 — 桌面端固定不滚动，内容多时内部滚动 */}
        <aside className="lg:w-80 lg:shrink-0 lg:overflow-y-auto lg:pl-1">
          <div className="space-y-4 lg:pb-2">
            {/* 封面 */}
            <div className="rounded-xl border border-adm-border bg-adm-card p-4">
              <label className="mb-2 block text-xs font-medium text-adm-text-secondary">
                封面图片
              </label>
              {cover ? (
                <div className="group relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={toAbsoluteUrl(cover)}
                    alt="封面"
                    className="aspect-video w-full rounded-lg object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setCover("")}
                    className="absolute right-1 top-1 rounded bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-adm-border text-adm-text-tertiary">
                  {uploadingCover ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <>
                      <ImageIcon className="h-5 w-5" />
                      <span className="text-xs">未设置封面</span>
                    </>
                  )}
                </div>
              )}
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  disabled={uploadingCover}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-adm-border bg-adm-card px-3 py-2 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:opacity-50"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  上传图片
                </button>
                <button
                  type="button"
                  onClick={() => setMediaPickerOpen(true)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-adm-border bg-adm-card px-3 py-2 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  媒体库
                </button>
                <button
                  type="button"
                  onClick={handleAiCover}
                  disabled={aiCoverLoading}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-adm-border bg-adm-card px-3 py-2 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:opacity-50"
                >
                  {aiCoverLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  AI 生成
                </button>
              </div>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                onChange={onCoverChange}
                className="hidden"
              />
            </div>

            {/* 定位 */}
            <div className="rounded-xl border border-adm-border bg-adm-card p-4">
              <label className="mb-2 block text-xs font-medium text-adm-text-secondary">
                定位（仅显示省份）
              </label>
              {region ? (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <MapPin className="h-4 w-4 shrink-0 text-adm-text-secondary" />
                    <span className="truncate text-sm text-adm-text">{region}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRegion("")}
                    className="rounded p-1 text-adm-text-tertiary transition-colors hover:bg-adm-card-hover hover:text-adm-text"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleAutoLocate}
                  disabled={locating}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-adm-border py-2.5 text-xs text-adm-text-tertiary transition-colors hover:border-gray-500 hover:text-gray-600 disabled:opacity-50 dark:hover:border-gray-400 dark:hover:text-gray-300"
                >
                  {locating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MapPin className="h-4 w-4" />
                  )}
                  {locating ? "定位中..." : "添加定位"}
                </button>
              )}
            </div>

            {/* 互动设置 */}
            <div className="rounded-xl border border-adm-border bg-adm-card p-4">
              <label className="mb-3 block text-xs font-medium text-adm-text-secondary">
                互动设置
              </label>
              <div className="space-y-3">
                <ToggleRow
                  icon={<Heart className="h-4 w-4" />}
                  label="允许点赞"
                  checked={!likesDisabled}
                  onChange={(v) => setLikesDisabled(!v)}
                />
                <ToggleRow
                  icon={<MessageSquare className="h-4 w-4" />}
                  label="允许评论"
                  checked={!commentsDisabled}
                  onChange={(v) => setCommentsDisabled(!v)}
                />
                {appreciationGlobalEnabled && (
                  <ToggleRow
                    icon={<Coffee className="h-4 w-4" />}
                    label={appreciationQr ? "开启赞赏" : "开启赞赏（请先在后台上传收款码）"}
                    checked={appreciationEnabled}
                    onChange={setAppreciationEnabled}
                  />
                )}
                <ToggleRow
                  icon={<LayoutList className="h-4 w-4" />}
                  label="显示在首页动态（归档始终显示）"
                  checked={showInFeed}
                  onChange={setShowInFeed}
                />
                <ToggleRow
                  icon={<Pin className="h-4 w-4 rotate-45" />}
                  label="置顶文章"
                  checked={pinned}
                  onChange={setPinned}
                />
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* 媒体库选择器 */}
      <MediaPicker
        open={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        onSelect={(item) => {
          setCover(item.url);
          setMediaPickerOpen(false);
        }}
        category="image"
        title="选择封面图片"
      />
      {/* AI 结果弹窗 */}
      {aiResult && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4"
          onClick={() => setAiResult(null)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-adm-border bg-adm-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-adm-border px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-adm-text-secondary" />
                <h3 className="text-sm font-semibold text-adm-text">
                  {aiResult.action === "generate" ? "AI 文章预览" : "AI 改文预览"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAiResult(null)}
                className="rounded-lg p-1.5 text-adm-text-tertiary transition-colors hover:bg-adm-card-hover hover:text-adm-text"
                aria-label="关闭"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <p className="mb-3 text-xs text-adm-text-tertiary">
                {aiResult.action === "generate"
                  ? "确认后会把标题和正文写入编辑器，可继续手动修改。"
                  : "确认后会替换正文，HTML 格式和嵌入块会保留。"}
              </p>
              {aiResult.title && (
                <p className="mb-2 text-sm font-semibold text-adm-text">{aiResult.title}</p>
              )}
              <div
                className="max-h-[50vh] overflow-y-auto rounded-lg border border-adm-border bg-adm-input p-3 text-sm leading-7 text-adm-text [&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-lg"
                dangerouslySetInnerHTML={{ __html: aiResult.html || "" }}
              />
              {aiResult.summary && (
                <p className="mt-3 rounded-lg bg-adm-input p-3 text-xs leading-5 text-adm-text-secondary">
                  AI 概括：{aiResult.summary}
                </p>
              )}
              {aiResult.imageError && (
                <p className="mt-2 text-xs text-amber-500">配图生成失败：{aiResult.imageError}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-adm-border px-5 py-3">
              <button
                type="button"
                onClick={() => setAiResult(null)}
                className="rounded-lg border border-adm-border px-4 py-2 text-sm text-adm-text-secondary transition-colors hover:bg-adm-card-hover"
              >
                取消
              </button>
              <button
                type="button"
                onClick={applyAiResult}
                disabled={!aiResult.html}
                className="rounded-lg bg-adm-primary px-4 py-2 text-sm font-medium text-adm-primary-text transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                应用到编辑器
              </button>
            </div>
          </div>
        </div>
      )}
      </div>

      {leaving && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-adm-bg/65 p-4 backdrop-blur-[2px] animate-emoji-fade-in">
          <div className="animate-pop-in flex items-center gap-3 rounded-2xl border border-adm-border bg-adm-card px-5 py-4 shadow-2xl">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
              <Check className="h-5 w-5" strokeWidth={2.5} />
            </span>
            <div>
              <p className="text-sm font-semibold text-adm-text">
                {saveNotice === "draft"
                  ? "草稿已保存"
                  : saveNotice === "published"
                  ? "发布成功"
                  : "正在离开编辑器"}
              </p>
              <p className="mt-0.5 text-xs text-adm-text-tertiary">正在返回文章列表…</p>
            </div>
          </div>
        </div>
      )}

      {exitOpen && (
        <div
          className="fixed inset-0 z-[210] flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px] animate-emoji-fade-in"
          onClick={() => setExitOpen(false)}
        >
          <div
            className="animate-pop-in w-full max-w-sm rounded-2xl border border-adm-border bg-adm-card p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-adm-text">有未保存的修改</h3>
            <p className="mt-2 text-sm leading-6 text-adm-text-secondary">
              离开前要把当前内容保存为草稿吗？保存后仅后端可见，不会在首页显示。
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setExitOpen(false)}
                className="rounded-lg border border-adm-border px-3.5 py-2 text-sm text-adm-text-secondary transition-colors hover:bg-adm-card-hover"
              >
                继续编辑
              </button>
              <button
                type="button"
                onClick={() => {
                  setExitOpen(false);
                  savedDraftRef.current = true;
                  leaveToArticles();
                }}
                className="rounded-lg border border-red-200 px-3.5 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                直接离开
              </button>
              <button
                type="button"
                onClick={() => {
                  setExitOpen(false);
                  handleSave("draft");
                }}
                className="rounded-lg bg-adm-primary px-3.5 py-2 text-sm font-medium text-adm-primary-text transition-opacity hover:opacity-90"
              >
                保存草稿
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function ToggleRow({
  icon,
  label,
  checked,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2 text-sm text-adm-text">
        <span className="text-adm-text-secondary">{icon}</span>
        <span>{label}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-[#07c160]" : "bg-adm-input"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-4" : "translate-x-0.5"
          }`}
        />
      </button>
    </div>
  );
}
