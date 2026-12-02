"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, X, Image as ImageIcon, MapPin, Heart, MessageSquare, Pin, Link2, FolderOpen, Sparkles, SpellCheck } from "lucide-react";
import ArticleEditor, { buildMusicEmbedHtml, buildLinkCardHtml, buildVideoEmbedHtml } from "@/components/ArticleEditor";
import MediaPicker from "@/components/MediaPicker";
import { apiFetch, getToken } from "@/lib/api-fetch";
import { uploadImage, toAbsoluteUrl } from "@/lib/upload";
import { wgs84ToGcj02 } from "@/lib/coord-transform";
import type { PostMusic, PostVideo, LinkCard } from "@/lib/mock-data";

interface ArticleEditorPageProps {
  articleId?: string;
}

interface AiIssue {
  original: string;
  corrected: string;
  reason?: string;
}

interface AiResult {
  mode: "typo" | "rewrite";
  issues?: AiIssue[];
  correctedText?: string;
  rewrittenHtml?: string;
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
  const [uploadingCover, setUploadingCover] = useState(false);
  const [region, setRegion] = useState("");
  const [locating, setLocating] = useState(false);
  const [likesDisabled, setLikesDisabled] = useState(false);
  const [commentsDisabled, setCommentsDisabled] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState<null | "typo" | "rewrite">(null);
  const [aiResult, setAiResult] = useState<AiResult | null>(null);
  const [aiError, setAiError] = useState("");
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

  const handleAi = useCallback(
    async (mode: "typo" | "rewrite") => {
      const plain = htmlToPlainText(content);
      if (!plain) {
        alert("正文为空，无法处理");
        return;
      }
      setAiLoading(mode);
      setAiError("");
      setAiResult(null);
      try {
        const res = await apiFetch("/ai/article", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode,
            title,
            text: mode === "typo" ? plain : content,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setAiError(data.message || "AI 处理失败");
          return;
        }
        setAiResult({ mode, ...data });
      } catch {
        setAiError("网络错误，请稍后重试");
      } finally {
        setAiLoading(null);
      }
    },
    [content, title]
  );

  const applyAiResult = useCallback(() => {
    if (!aiResult) return;
    if (aiResult.mode === "rewrite" && aiResult.rewrittenHtml) {
      setContent(aiResult.rewrittenHtml);
    } else if (aiResult.mode === "typo" && aiResult.issues?.length) {
      let next = content;
      for (const issue of aiResult.issues) {
        if (!issue.original || issue.original === issue.corrected) continue;
        next = next.split(issue.original).join(issue.corrected);
      }
      setContent(next);
    }
    setAiResult(null);
  }, [aiResult, content]);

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
        cover,
        category: "",
        articleType,
        repostUrl: articleType === "repost" ? repostUrl.trim() : "",
        region: region || undefined,
        likesDisabled,
        commentsDisabled,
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
      router.push("/admin/articles");
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "操作失败");
    } finally {
      setSaving(null);
    }
  }, [title, content, cover, articleType, repostUrl, region, likesDisabled, commentsDisabled, pinned, isEdit, articleId, router]);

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

  // 返回按钮：若有未保存内容，提醒是否保存为草稿
  const handleBack = useCallback(() => {
    if (savedDraftRef.current) {
      router.push("/admin/articles");
      return;
    }
    if (hasUnsavedContent()) {
      const ok = window.confirm("你有未保存的内容，是否保存为草稿？\n\n点击「确定」保存为草稿（仅后端可见，不会在首页显示）；\n点击「取消」放弃当前内容并离开。");
      if (ok) {
        handleSave("draft");
        return;
      }
    }
    router.push("/admin/articles");
  }, [hasUnsavedContent, handleSave, router]);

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
    <div className="mx-auto max-w-[1400px] px-4 py-4 lg:flex lg:h-[calc(100dvh-100px)] lg:flex-col lg:overflow-hidden lg:py-0">
      {/* 顶部一行：返回 + 标题 + 草稿 + 发布按钮 — 移动端吸顶，桌面端固定不滚动 */}
      <div className="sticky top-14 z-20 -mx-4 mb-3 flex items-center gap-2 bg-adm-bg px-4 py-2 lg:static lg:z-auto lg:mb-0 lg:shrink-0 lg:border-b lg:border-adm-border lg:py-2.5">
        <button
          type="button"
          onClick={handleBack}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-adm-text-secondary transition-colors hover:bg-adm-card-hover"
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
          disabled={saving !== null}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-adm-border bg-adm-card px-4 py-2.5 text-sm font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#1e1e22]"
        >
          {saving === "draft" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          保存草稿
        </button>
        <button
          type="button"
          onClick={() => handleSave("published")}
          disabled={saving !== null || !title.trim()}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-gray-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-gray-700 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-500 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200 dark:disabled:bg-white/10 dark:disabled:text-gray-600"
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
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-adm-border bg-adm-card px-3 py-2 lg:mb-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-adm-text-secondary">
          <Sparkles className="h-3.5 w-3.5" />
          AI 助手
        </span>
        <button
          type="button"
          onClick={() => handleAi("typo")}
          disabled={aiLoading !== null}
          className="flex items-center gap-1.5 rounded-lg border border-adm-border bg-adm-input px-2.5 py-1.5 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {aiLoading === "typo" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <SpellCheck className="h-3.5 w-3.5" />}
          错别字识别
        </button>
        <button
          type="button"
          onClick={() => handleAi("rewrite")}
          disabled={aiLoading !== null}
          className="flex items-center gap-1.5 rounded-lg border border-adm-border bg-adm-input px-2.5 py-1.5 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {aiLoading === "rewrite" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          AI 改文
        </button>
        {aiError && <span className="text-xs text-red-500">{aiError}</span>}
        {aiLoading && <span className="text-xs text-adm-text-tertiary">DeepSeek 处理中，请稍候…</span>}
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
                  {aiResult.mode === "typo" ? "错别字识别结果" : "AI 改文预览"}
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
              {aiResult.mode === "typo" ? (
                aiResult.issues && aiResult.issues.length > 0 ? (
                  <div className="space-y-2">
                    <p className="mb-3 text-xs text-adm-text-tertiary">
                      共发现 {aiResult.issues.length} 处，可一键应用到正文。
                    </p>
                    {aiResult.issues.map((issue, idx) => (
                      <div key={idx} className="rounded-lg border border-adm-border bg-adm-input px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="rounded bg-red-500/10 px-1.5 py-0.5 text-red-500 line-through">
                            {issue.original}
                          </span>
                          <span className="text-adm-text-tertiary">→</span>
                          <span className="rounded bg-green-500/10 px-1.5 py-0.5 text-green-600 dark:text-green-400">
                            {issue.corrected}
                          </span>
                        </div>
                        {issue.reason && <p className="mt-1 text-xs text-adm-text-tertiary">{issue.reason}</p>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-8 text-center text-sm text-adm-text-secondary">
                    没有发现明显的错别字或语病。
                  </p>
                )
              ) : (
                <div>
                  <p className="mb-3 text-xs text-adm-text-tertiary">
                    预览（应用后会替换正文，HTML 格式和嵌入块会保留）：
                  </p>
                  <div className="max-h-[45vh] overflow-y-auto whitespace-pre-wrap rounded-lg border border-adm-border bg-adm-input p-3 text-sm leading-7 text-adm-text">
                    {htmlToPlainText(aiResult.rewrittenHtml || "")}
                  </div>
                </div>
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
                disabled={aiResult.mode === "typo" && !(aiResult.issues && aiResult.issues.length > 0)}
                className="rounded-lg bg-adm-primary px-4 py-2 text-sm font-medium text-adm-primary-text transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                应用到正文
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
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
