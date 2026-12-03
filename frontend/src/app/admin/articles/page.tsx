"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { PenLine, Trash2, Loader2, FileText, ExternalLink, Pin, PinOff, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api-fetch";
import { toAbsoluteUrl } from "@/lib/upload";
import { formatArticleTime } from "@/lib/mock-data";
import { useSiteSettings } from "@/lib/site-settings-store";

interface ArticleListItem {
  id: string;
  shortId: string;
  type: string;
  title: string;
  excerpt: string;
  aiSummary: string;
  cover: string;
  category: string;
  content: string;
  articleType: "original" | "repost" | "ai";
  repostUrl: string;
  pinned: boolean;
  isAd: boolean;
  status: "published" | "draft";
  createdAt: string;
  author: string;
}

const ARTICLE_TYPE_BADGE: Record<string, { label: string; cls: string }> = {
  original: { label: "原创", cls: "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400" },
  repost: { label: "转载", cls: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400" },
  ai: { label: "AI", cls: "bg-purple-50 text-purple-600 dark:bg-purple-500/15 dark:text-purple-400" },
};

export default function AdminArticlesPage() {
  const [articles, setArticles] = useState<ArticleListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [pinning, setPinning] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [summarizing, setSummarizing] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const defaultCover = useSiteSettings((s) => s.defaultCover);

  const fetchArticles = useCallback(async (p: number) => {
    setLoading(true);
    try {
      const res = await apiFetch(`/admin/posts?type=article&page=${p}&limit=20`);
      if (!res.ok) throw new Error("加载失败");
      const data = await res.json();
      setArticles(data.data || []);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchArticles(1);
  }, [fetchArticles]);

  const handleDelete = useCallback(
    async (id: string) => {
      if (!confirm("确定删除这篇文章吗？")) return;
      setDeleting(id);
      try {
        const res = await apiFetch(`/posts/${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("删除失败");
        setArticles((prev) => prev.filter((a) => a.id !== id));
      } catch (err) {
        alert(err instanceof Error ? err.message : "删除失败");
      } finally {
        setDeleting(null);
      }
    },
    []
  );

  const handlePin = useCallback(
    async (id: string, currentPinned: boolean) => {
      setPinning(id);
      try {
        const res = await apiFetch(`/posts/${id}/pin`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pinned: !currentPinned }),
        });
        if (!res.ok) throw new Error("操作失败");
        const data = await res.json();
        setArticles((prev) =>
          prev.map((a) => (a.id === id ? { ...a, pinned: !!data.pinned } : a))
        );
      } catch (err) {
        alert(err instanceof Error ? err.message : "操作失败");
      } finally {
        setPinning(null);
      }
    },
    []
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBatchSummary = async () => {
    if (!selectedIds.length || summarizing) return;
    setSummarizing(true);
    let done = 0;
    try {
      for (const id of selectedIds) {
        const article = articles.find((item) => item.id === id);
        if (!article) continue;
        try {
          const fullRes = await apiFetch(`/posts/${id}`);
          if (!fullRes.ok) continue;
          const full = await fullRes.json();
          const summaryRes = await apiFetch("/ai/summary", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: full.title || article.title, html: full.content || "" }),
          });
          if (!summaryRes.ok) continue;
          const summaryData = await summaryRes.json().catch(() => ({}));
          if (!summaryData.summary) continue;
          const saveRes = await apiFetch(`/posts/${id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ aiSummary: summaryData.summary }),
          });
          if (saveRes.ok) {
            done += 1;
            setArticles((prev) =>
              prev.map((item) => (item.id === id ? { ...item, aiSummary: summaryData.summary } : item))
            );
          }
        } catch {
          // 单篇失败不阻塞其余文章
        }
      }
    } finally {
      setSummarizing(false);
      setSelectedIds([]);
      alert(`已生成 ${done} 篇文章的 AI 概括`);
    }
  };
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-adm-text">文章管理</h1>
          <p className="mt-0.5 text-sm text-adm-text-secondary">
            管理已发布与草稿文章
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectionMode(true)}
            className={`rounded-lg border border-adm-border bg-adm-card px-3 py-2 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover ${selectionMode ? "hidden" : ""}`}
          >
            批量选择
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds(selectedIds.length === articles.length ? [] : articles.map((article) => article.id))}
            className={`rounded-lg border border-adm-border bg-adm-card px-3 py-2 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover ${selectionMode ? "" : "hidden"}`}
          >
            {selectedIds.length === articles.length && articles.length > 0 ? "取消全选" : "全选"}
          </button>
          <button
            type="button"
            onClick={handleBatchSummary}
            disabled={!selectedIds.length || summarizing}
            className={`flex items-center gap-1.5 rounded-lg border border-adm-border bg-adm-card px-3 py-2 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:cursor-not-allowed disabled:opacity-50 ${selectionMode ? "" : "hidden"}`}
          >
            {summarizing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            AI 概括选中 {selectedIds.length ? `(${selectedIds.length})` : ""}
          </button>
          <button
            type="button"
            onClick={() => { setSelectionMode(false); setSelectedIds([]); }}
            className={`rounded-lg border border-adm-border bg-adm-card px-3 py-2 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover ${selectionMode ? "" : "hidden"}`}
          >
            退出
          </button>
          <Link
            href="/admin/articles/new"
            className="flex items-center gap-1.5 rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
          >
            <PenLine className="h-4 w-4" />
            写文章
          </Link>
        </div>
      </div>

      {/* Article list */}
      {loading ? (
        <div className="flex h-40 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-adm-text-tertiary" />
        </div>
      ) : articles.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-adm-border py-20">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-adm-input">
            <FileText className="h-7 w-7 text-adm-text-tertiary" />
          </div>
          <p className="mt-3 text-sm text-adm-text-secondary">还没有文章</p>
          <Link
            href="/admin/articles/new"
            className="mt-4 text-sm font-medium text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
          >
            写第一篇文章 →
          </Link>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {articles.map((article) => (
              <div
                key={article.id}
                className="flex gap-4 rounded-xl border border-adm-border bg-adm-card p-4 transition-colors hover:bg-adm-card-hover"
              >
                {selectionMode && (
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(article.id)}
                    onChange={() => toggleSelect(article.id)}
                    className="mt-1 h-4 w-4 shrink-0 rounded border-adm-border text-adm-primary"
                    aria-label="选择文章"
                  />
                )}
                {/* Cover */}
                <div className="h-20 w-32 shrink-0 overflow-hidden rounded-lg bg-adm-input">
                  {article.cover || defaultCover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={toAbsoluteUrl(article.cover || defaultCover)}
                      alt={article.title}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <FileText className="h-6 w-6 text-adm-text-tertiary" />
                    </div>
                  )}
                </div>

                {/* Info */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate font-medium text-adm-text">
                          {article.title || "无标题"}
                        </h3>
                        {ARTICLE_TYPE_BADGE[article.articleType] && (
                          <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${ARTICLE_TYPE_BADGE[article.articleType].cls}`}>
                            {ARTICLE_TYPE_BADGE[article.articleType].label}
                          </span>
                        )}
                        {article.status === "draft" && (
                          <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                            草稿
                          </span>
                        )}
                        {article.pinned && (
                          <span className="shrink-0 rounded bg-green-50 px-1.5 py-0.5 text-[10px] font-medium text-green-600 dark:bg-green-500/15 dark:text-green-400">
                            置顶
                          </span>
                        )}
                      </div>
                      {article.aiSummary && (
                        <span className="mb-1 inline-block rounded bg-purple-50 px-1.5 py-0.5 text-[10px] font-medium text-purple-600 dark:bg-purple-500/15 dark:text-purple-400">
                          AI 已概括
                        </span>
                      )}
                      <p className="mt-1 line-clamp-2 text-sm text-adm-text-secondary">
                        {article.excerpt || article.content || "无摘要"}
                      </p>
                      <div className="mt-2 flex items-center gap-2 text-xs text-adm-text-tertiary">
                        {article.category && (
                          <span className="rounded bg-adm-input px-1.5 py-0.5">
                            {article.category}
                          </span>
                        )}
                        <span>
                          {formatArticleTime(article.createdAt)}
                        </span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex shrink-0 items-center gap-1">
                      {article.status === "published" && (
                        <Link
                          href={`/articles/${article.shortId || article.id}`}
                          target="_blank"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-adm-text-secondary transition-colors hover:bg-adm-input hover:text-adm-text"
                          title="查看文章"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </Link>
                      )}
                      {article.status === "published" && (
                        <button
                          type="button"
                          onClick={() => handlePin(article.id, !!article.pinned)}
                          disabled={pinning === article.id}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-adm-text-secondary transition-colors hover:bg-adm-input hover:text-adm-text disabled:opacity-50"
                          title={article.pinned ? "取消置顶" : "置顶"}
                        >
                          {pinning === article.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : article.pinned ? (
                            <PinOff className="h-4 w-4" />
                          ) : (
                            <Pin className="h-4 w-4" />
                          )}
                        </button>
                      )}
                      <Link
                        href={`/admin/articles/${article.id}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-adm-text-secondary transition-colors hover:bg-adm-input hover:text-adm-text"
                        title="编辑"
                      >
                        <PenLine className="h-4 w-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDelete(article.id)}
                        disabled={deleting === article.id}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-adm-text-secondary transition-colors hover:bg-red-50 hover:text-red-500 disabled:opacity-50 dark:hover:bg-red-500/10"
                        title="删除"
                      >
                        {deleting === article.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const p = Math.max(1, page - 1);
                  setPage(p);
                  fetchArticles(p);
                }}
                disabled={page <= 1}
                className="rounded-lg border border-adm-border px-3 py-1.5 text-sm text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:opacity-50"
              >
                上一页
              </button>
              <span className="px-3 text-sm text-adm-text-secondary">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => {
                  const p = Math.min(totalPages, page + 1);
                  setPage(p);
                  fetchArticles(p);
                }}
                disabled={page >= totalPages}
                className="rounded-lg border border-adm-border px-3 py-1.5 text-sm text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:opacity-50"
              >
                下一页
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
