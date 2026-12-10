"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { Film, Star } from "lucide-react";
import { getApiUrl } from "@/lib/api-fetch";
import { getImageUrl } from "@/lib/site-settings-store";

type DoubanStatus = "collect" | "do" | "wish";

interface DoubanItem {
  title: string;
  cover: string;
  link: string;
  rating: number;
  date: string;
  intro: string;
  comment: string;
  status: DoubanStatus;
  statusLabel: string;
}

interface PaginatedDouban {
  data: DoubanItem[];
  pagination: { page: number; limit: number; total: number; hasMore: boolean };
  typeCounts: { movie: number; book: number; music: number };
  statusCounts: { all: number; collect: number; do: number; wish: number };
  syncedAt: string;
  doubanId: string;
}

type Tab = "movie" | "book" | "music";
type StatusFilter = "all" | DoubanStatus;

const TABS: { key: Tab; label: string }[] = [
  { key: "movie", label: "电影" },
  { key: "book", label: "图书" },
  { key: "music", label: "音乐" },
];

const STATUS_FILTERS: Record<Tab, { key: DoubanStatus; label: string }[]> = {
  movie: [
    { key: "collect", label: "看过" },
    { key: "do", label: "在看" },
    { key: "wish", label: "想看" },
  ],
  book: [
    { key: "collect", label: "读过" },
    { key: "do", label: "在读" },
    { key: "wish", label: "想读" },
  ],
  music: [
    { key: "collect", label: "听过" },
    { key: "do", label: "在听" },
    { key: "wish", label: "想听" },
  ],
};

const STATUS_DOTS: Record<DoubanStatus, string> = {
  collect: "bg-emerald-500",
  do: "bg-sky-500",
  wish: "bg-amber-400",
};

const PAGE_LIMIT = 5;

function formatDate(dateStr: string): string {
  if (!dateStr) return "";
  const m = dateStr.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${parseInt(m[2])}月${parseInt(m[3])}日`;
  return dateStr;
}

function Rating({ rating }: { rating: number }) {
  if (rating <= 0) return null;
  return (
    <span className="inline-flex items-center gap-0.5 text-wechat-text/70">
      <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
      <span className="tabular-nums">{rating.toFixed(1)}</span>
    </span>
  );
}

/** 骨架屏：与新版条目留白保持一致 */
function DoubanSkeleton({ count = 3 }: { count?: number }) {
  return (
    <>
      {[...Array(count)].map((_, i) => (
        <div key={i} className="flex items-start gap-3 py-3">
          <div className="h-16 w-11 shrink-0 animate-pulse rounded-lg bg-wechat-bubble dark:bg-white/5" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-3 w-4/5 animate-pulse rounded bg-wechat-bubble dark:bg-white/5" />
            <div className="h-2.5 w-1/2 animate-pulse rounded bg-wechat-bubble dark:bg-white/5" />
          </div>
        </div>
      ))}
    </>
  );
}

export default function DoubanSidebar({
  embedded = false,
  onDataStatus,
}: {
  embedded?: boolean;
  onDataStatus?: (hasData: boolean) => void;
} = {}) {
  const API_URL = getApiUrl();

  const [items, setItems] = useState<DoubanItem[]>([]);
  const [typeCounts, setTypeCounts] = useState<{ movie: number; book: number; music: number } | null>(null);
  const [statusCounts, setStatusCounts] = useState<{ all: number; collect: number; do: number; wish: number } | null>(null);
  const [syncedAt, setSyncedAt] = useState("");
  const [activeTab, setActiveTab] = useState<Tab>("movie");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true); // 首屏/切换加载
  const [loadingMore, setLoadingMore] = useState(false); // 加载更多

  const loadingMoreRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  // 记录当前 tab+status，用于 append 请求的竞态守卫
  const reqKeyRef = useRef<string>("");

  // 加载更多（append）：手动点击触发，用 reqKey 守卫竞态
  const loadMore = useCallback(() => {
    if (loadingMoreRef.current || !hasMore || loading) return;
    const tab = activeTab;
    const status = statusFilter;
    const reqKey = `${tab}:${status}`;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    fetch(`${API_URL}/douban?type=${tab}&status=${status}&page=${page + 1}&limit=${PAGE_LIMIT}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((d: PaginatedDouban | null) => {
        if (!d) return;
        // tab/status 已变 → 丢弃
        if (reqKeyRef.current !== reqKey) return;
        setTypeCounts(d.typeCounts);
        setStatusCounts(d.statusCounts);
        setSyncedAt(d.syncedAt);
        setHasMore(d.pagination.hasMore);
        setPage(d.pagination.page);
        setItems((prev) => [...prev, ...d.data]);
      })
      .catch(() => {})
      .finally(() => {
        setLoadingMore(false);
        loadingMoreRef.current = false;
      });
  }, [activeTab, statusFilter, page, hasMore, loading, API_URL]);

  // 滚动到底部自动加载下一页
  useEffect(() => {
    if (!hasMore || loadingMore) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMore();
      },
      { root: null, rootMargin: "180px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, loadMore]);

  // 首屏 / 切换 tab / 切换 status：重置并请求第 1 页
  // 用 AbortController 取消上一个未完成的请求，避免旧响应覆盖新状态
  useEffect(() => {
    const controller = new AbortController();
    const reqKey = `${activeTab}:${statusFilter}`;
    reqKeyRef.current = reqKey;
    setLoading(true);
    setHasMore(false);
    setPage(1);
    fetch(`${API_URL}/douban?type=${activeTab}&status=${statusFilter}&page=1&limit=${PAGE_LIMIT}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: PaginatedDouban | null) => {
        if (!d || controller.signal.aborted) return;
        setTypeCounts(d.typeCounts);
        setStatusCounts(d.statusCounts);
        setSyncedAt(d.syncedAt);
        setHasMore(d.pagination.hasMore);
        setPage(d.pagination.page);
        setItems(d.data);
        // 首屏请求后：若当前 tab 无数据但其他 tab 有，自动切到第一个有数据的 tab
        if (d.typeCounts[activeTab] === 0) {
          const fallback = (["movie", "book", "music"] as Tab[]).find(
            (t) => d.typeCounts[t] > 0
          );
          if (fallback && fallback !== activeTab) {
            setActiveTab(fallback);
            setStatusFilter("all");
            return;
          }
        }
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [activeTab, statusFilter, API_URL]);

  // 侧边栏空间有限，sentinel 总在视口内会立即触发自动加载，与手动"加载更多"冲突。
  // 已有手动"加载更多"按钮，不需要 IntersectionObserver 无限滚动。

  const switchTab = (tab: Tab) => {
    if (tab === activeTab) return;
    setActiveTab(tab);
    setStatusFilter("all");
  };

  const collapse = () => {
    setLoading(true);
    fetch(`${API_URL}/douban?type=${activeTab}&status=${statusFilter}&page=1&limit=${PAGE_LIMIT}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((d: PaginatedDouban | null) => {
        if (!d) return;
        setTypeCounts(d.typeCounts);
        setStatusCounts(d.statusCounts);
        setSyncedAt(d.syncedAt);
        setHasMore(d.pagination.hasMore);
        setPage(d.pagination.page);
        setItems(d.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  const totalCount = typeCounts ? typeCounts.movie + typeCounts.book + typeCounts.music : 0;
  const isEmpty = !loading && totalCount === 0;
  const visibleTabs = typeCounts ? TABS.filter((tab) => typeCounts[tab.key] > 0) : [];

  // 通知父组件数据状态（有数据/无数据）
  useEffect(() => {
    if (!loading) {
      onDataStatus?.(totalCount > 0);
    }
  }, [loading, totalCount, onDataStatus]);

  const innerContent = isEmpty ? (
    <div className="flex flex-col items-center py-10 text-wechat-time/70">
      <Film className="mb-2 h-5 w-5" strokeWidth={1.5} />
      <p className="text-xs">暂无影单</p>
    </div>
  ) : (
    <>
      {/* 主分类 Tab + 状态筛选 — embedded 模式下 sticky 固定在弹窗滚动区顶部 */}
      <div
        className={
          embedded
            ? "douban-mobile-sticky sticky top-0 z-20 -mx-4 bg-wechat-white px-4 pt-2 pb-2 dark:bg-[#232328]"
            : "mt-4"
        }
      >
        {/* 主分类 Tab：只有一种内容时不显示切换条，避免单栏显得空 */}
        {visibleTabs.length > 1 && (
          <div className="flex items-center gap-5 border-b border-black/[0.045] dark:border-white/[0.07]">
            {visibleTabs.map((tab) => {
              const count = typeCounts ? typeCounts[tab.key] : 0;
              return (
                <button
                  key={tab.key}
                  onClick={() => switchTab(tab.key)}
                  className={`relative -mb-px border-b-2 pb-2.5 pt-0.5 text-xs font-medium transition-colors ${
                    activeTab === tab.key
                      ? "border-wechat-text text-wechat-text"
                      : "border-transparent text-wechat-time hover:text-wechat-text"
                  }`}
                >
                  {tab.label}
                  {typeCounts && (
                    <span className="ml-1 text-[10px] font-normal text-wechat-time/60">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* 状态筛选：轻量文字 + 数量，去掉一排彩色胶囊 */}
        {statusCounts && statusCounts.all > 0 && (
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
            <button
              onClick={() => setStatusFilter("all")}
              className={`transition-colors ${
                statusFilter === "all"
                  ? "font-medium text-wechat-text"
                  : "text-wechat-time hover:text-wechat-text"
              }`}
            >
              全部
              <span className="ml-1 tabular-nums text-wechat-time/60">{statusCounts.all}</span>
            </button>
            {STATUS_FILTERS[activeTab].map((sf) => {
              const count = statusCounts[sf.key] || 0;
              if (count === 0) return null;
              return (
                <button
                  key={sf.key}
                  onClick={() => setStatusFilter(sf.key)}
                  className={`transition-colors ${
                    statusFilter === sf.key
                      ? "font-medium text-wechat-text"
                      : "text-wechat-time hover:text-wechat-text"
                  }`}
                >
                  {sf.label}
                  <span className="ml-1 tabular-nums text-wechat-time/60">{count}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 列表 */}
      {loading && items.length === 0 ? (
        <DoubanSkeleton count={5} />
      ) : items.length === 0 ? (
        <div className="py-8 text-center text-xs text-wechat-time/70">暂无内容</div>
      ) : (
        <ul
          className={`mt-1 divide-y divide-black/[0.04] transition-opacity duration-200 dark:divide-white/[0.06] ${
            loading ? "opacity-40" : "opacity-100"
          }`}
        >
          {items.map((item, i) => (
            <li key={`${item.link}-${i}`}>
              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className={`group flex items-start gap-3 ${embedded ? "py-3.5" : "py-3"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getImageUrl(item.cover)}
                  alt={item.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onLoad={(e) => {
                    (e.currentTarget as HTMLImageElement).style.opacity = "1";
                  }}
                  className={`${embedded ? "h-20 w-14 rounded-xl" : "h-16 w-11 rounded-lg"} shrink-0 bg-wechat-bubble object-cover opacity-0 transition-opacity duration-500 dark:bg-white/5`}
                />
                <div className="min-w-0 flex-1 py-0.5">
                  <p className={`line-clamp-2 font-medium leading-[1.55] text-wechat-text transition-colors group-hover:text-wechat-nickname ${embedded ? "text-[14px]" : "text-[13px]"}`}>
                    {item.title}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-wechat-time">
                    <Rating rating={item.rating} />
                    <span className="inline-flex items-center gap-1">
                      <span className={`h-1 w-1 rounded-full ${STATUS_DOTS[item.status]}`} />
                      {item.statusLabel}
                    </span>
                    {item.date && (
                      <>
                        <span className="h-0.5 w-0.5 rounded-full bg-wechat-time/40" />
                        <span>{formatDate(item.date)}</span>
                      </>
                    )}
                  </div>
                </div>
              </a>
            </li>
          ))}
          {loadingMore && <DoubanSkeleton count={3} />}
        </ul>
      )}

      <div ref={sentinelRef} className="h-1" />

      {loadingMore && (
        <div className="mt-2 flex items-center justify-center gap-2 py-2 text-[11px] text-wechat-time">
          <span className="animate-pulse">正在加载中...</span>
        </div>
      )}

      {!loading && !loadingMore && page > 1 && (
        <div className="mt-2 flex items-center justify-center border-t border-black/[0.04] pt-3 text-[11px] dark:border-white/[0.06]">
          <button
            type="button"
            onClick={collapse}
            className="text-wechat-time/70 transition-colors hover:text-wechat-text"
          >
            收起
          </button>
        </div>
      )}
    </>
  );

  if (embedded) {
    return <div>{innerContent}</div>;
  }

  return (
    <div className="sidebar-card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-semibold tracking-[0.01em] text-wechat-text">影单</h3>
        {syncedAt && (
          <span className="shrink-0 text-[10px] tracking-wide text-wechat-time/60">
            {new Date(syncedAt).toLocaleDateString("zh-CN", {
              month: "numeric",
              day: "numeric",
            })}
          </span>
        )}
      </div>
      {innerContent}
    </div>
  );
}
