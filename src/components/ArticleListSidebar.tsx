"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookText, Film } from "lucide-react";
import { usePathname } from "next/navigation";
import { useSiteSettings, getImageUrl } from "@/lib/site-settings-store";
import LazyImage from "./LazyImage";
import DoubanSidebar from "./DoubanSidebar";
import { useDockReveal } from "@/lib/use-dock-reveal";
import { getApiUrl } from "@/lib/api-fetch";

const API_URL = getApiUrl();

interface ArticleListItem {
  id: string;
  shortId?: string;
  title?: string;
  excerpt?: string;
  category?: string;
  cover?: string;
  createdAt: string;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDay = Math.floor(diffMs / 86400000);
  if (diffDay < 1) return "今天";
  if (diffDay < 7) return `${diffDay}天前`;
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export default function ArticleListSidebar() {
  const [articles, setArticles] = useState<ArticleListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasDouban, setHasDouban] = useState(false);
  const [doubanLoaded, setDoubanLoaded] = useState(false);
  const sidebarScrollRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const currentId = pathname?.split("/").pop() || "";
  const defaultCover = useSiteSettings((s) => s.defaultCover);
  const { revealed, setHovered } = useDockReveal();
  const [activeDock, setActiveDock] = useState<"articles" | "douban" | "all" | null>(null);
  const [renderedDock, setRenderedDock] = useState<"articles" | "douban" | "all" | null>(null);
  const [pinned, setPinned] = useState(false);

  const dockRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClose = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openDock = (key: "articles" | "douban") => {
    cancelClose();
    setActiveDock(key);
  };

  const scheduleClose = () => {
    if (pinned || activeDock === "all") return;
    cancelClose();
    closeTimerRef.current = setTimeout(() => setActiveDock(null), 180);
  };

  const toggleDock = (key: "articles" | "douban") => {
    if (activeDock === key && pinned) {
      setPinned(false);
      setActiveDock(null);
      return;
    }
    setActiveDock(key);
    setPinned(true);
  };

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Element;
      if (target.closest("[data-dock-root]")) return;
      if (dockRef.current && !dockRef.current.contains(target)) {
        setActiveDock(null);
        setPinned(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveDock(null);
        setPinned(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      cancelClose();
    };
  }, []);

  // 关闭时保留内容到面板收缩结束，避免内容瞬间消失。
  useEffect(() => {
    if (activeDock) {
      setRenderedDock(activeDock);
      return;
    }
    const timer = setTimeout(() => setRenderedDock(null), 520);
    return () => clearTimeout(timer);
  }, [activeDock]);

  // 全局“全部打开 / 全部关闭”控制左右两侧 dock。
  useEffect(() => {
    const onAllDocks = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail === "open" || detail === "open-pin") {
        cancelClose();
        setActiveDock("all");
        setRenderedDock("all");
        setPinned(detail === "open-pin");
      } else {
        setActiveDock(null);
        setPinned(false);
      }
    };
    window.addEventListener("kanle:dock-all", onAllDocks);
    return () => window.removeEventListener("kanle:dock-all", onAllDocks);
  }, []);

  const PAGE_SIZE = 5;

  useEffect(() => {
    fetch(`${API_URL}/posts?type=article&page=1&limit=${PAGE_SIZE}`)
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((data) => {
        setArticles(data.data || []);
        setHasMore((data.data || []).length >= PAGE_SIZE);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const loadMore = () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = page + 1;
    fetch(`${API_URL}/posts?type=article&page=${nextPage}&limit=${PAGE_SIZE}`)
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((data) => {
        const newItems = data.data || [];
        setArticles((prev) => [...prev, ...newItems]);
        setPage(nextPage);
        setHasMore(newItems.length >= PAGE_SIZE);
      })
      .catch(() => {})
      .finally(() => setLoadingMore(false));
  };

  const collapse = () => {
    setPage(1);
    fetch(`${API_URL}/posts?type=article&page=1&limit=${PAGE_SIZE}`)
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((data) => {
        setArticles(data.data || []);
        setHasMore((data.data || []).length >= PAGE_SIZE);
      })
      .catch(() => {});
  };

  const showArticles = loading || articles.length > 0;
  const showDouban = !doubanLoaded || hasDouban;
  const showSidebar = showArticles || showDouban;
  const dockRevealed = revealed || activeDock !== null;

  if (!showSidebar) return null;

  return (
    <div
      ref={dockRef}
      data-dock-root
      className={`dock-beads hidden xl:flex xl:fixed xl:z-30 xl:flex-row-reverse xl:items-center xl:gap-3 ${activeDock === "all" ? "xl:right-[calc(50%+308px)] xl:top-6 xl:translate-y-0" : "xl:right-[calc(50%+314px)] xl:top-[35%] xl:-translate-y-1/2"} ${dockRevealed ? "dock-beads--shown dock-revealed" : "dock-beads--hidden pointer-events-none"}`}
      onMouseEnter={() => {
        setHovered(true);
        cancelClose();
      }}
      onMouseLeave={() => {
        setHovered(false);
        scheduleClose();
      }}
    >
      {/* 两枚左侧小圆球：文章 / 影单 */}
      <div className={`flex flex-col items-center gap-3 ${activeDock === "all" ? "hidden" : ""}`}>
        <button
          type="button"
          onClick={() => toggleDock("articles")}
          onMouseEnter={() => openDock("articles")}
          aria-label="展开文章列表"
          title="文章列表"
          className={`dock-bead ${activeDock === "articles" ? "is-active" : ""}`}
        >
          <BookText className="relative h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          onClick={() => toggleDock("douban")}
          onMouseEnter={() => openDock("douban")}
          aria-label="展开影单"
          title="影单"
          className={`dock-bead ${activeDock === "douban" ? "is-active" : ""}`}
        >
          <Film className="relative h-[18px] w-[18px]" />
        </button>
      </div>

      {/* 展开面板：从圆球右侧缓慢展开 */}
      <div className={activeDock === "all" ? "relative" : "absolute right-full top-1/2 mr-3 -translate-y-1/2"}>
      <div
        className={`kanle-dock-panel ${activeDock === "all" ? "is-all bg-transparent" : "bg-white/70 backdrop-blur-2xl backdrop-saturate-150 dark:bg-[#2b2b30]/65"} relative overflow-hidden rounded-[24px] transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          activeDock === "all" ? "w-[clamp(260px,calc(50vw-390px),320px)]" : "w-[240px] xl:w-[260px]"
        } origin-right ${
          activeDock ? "translate-x-0 scale-100 opacity-100" : "pointer-events-none -translate-x-2 scale-[0.98] opacity-0"
        }`}
        onPointerDown={() => {
          if (activeDock === "all") {
            if (!pinned) window.dispatchEvent(new CustomEvent("kanle:dock-all", { detail: "open-pin" }));
          } else {
            setPinned(true);
          }
        }}
        onFocusCapture={() => {
          if (activeDock === "all") {
            if (!pinned) window.dispatchEvent(new CustomEvent("kanle:dock-all", { detail: "open-pin" }));
          } else {
            setPinned(true);
          }
        }}
      >
        <div
          ref={sidebarScrollRef}
          className={`no-scrollbar ${activeDock === "all" ? "max-h-[calc(100vh-1.5rem)] px-3 pb-3 pt-0" : "max-h-[min(72vh,680px)] p-3"} space-y-3 overflow-y-auto`}
        >
          {showArticles && (
            <div className={`sidebar-card p-4 ${renderedDock === "articles" || renderedDock === "all" ? "" : "hidden"}`}>
              <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-wechat-text">
                <BookText className="h-4 w-4 text-wechat-nickname" />
                文章列表
              </h3>
              {loading ? (
                <div className="space-y-1">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="px-2 py-2">
                      <div className="h-3 w-3/4 animate-pulse rounded bg-wechat-bubble dark:bg-white/5" />
                      <div className="mt-1.5 h-2.5 w-full animate-pulse rounded bg-wechat-bubble dark:bg-white/5" />
                    </div>
                  ))}
                </div>
              ) : (
                <ul className="space-y-1">
                  {articles.map((article) => {
                    const href = `/articles/${article.shortId || article.id}`;
                    const isActive = article.id === currentId || article.shortId === currentId;
                    return (
                      <li key={article.id}>
                        <Link
                          href={href}
                          className={`group flex gap-2 rounded-lg p-1.5 transition-colors ${
                            isActive
                              ? "bg-wechat-nickname/10"
                              : "hover:bg-wechat-hover dark:hover:bg-white/5"
                          }`}
                        >
                          {(article.cover || defaultCover) && (
                            <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md bg-wechat-bubble dark:bg-white/5">
                              <LazyImage
                                src={getImageUrl(article.cover || defaultCover)}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p
                              className={`line-clamp-2 text-[13px] font-medium leading-snug ${
                                isActive
                                  ? "text-wechat-nickname"
                                  : "text-wechat-text group-hover:text-wechat-nickname"
                              }`}
                            >
                              {article.title || "(无标题)"}
                            </p>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <span className="text-[11px] text-wechat-time/70">
                                {formatDate(article.createdAt)}
                              </span>
                              {article.category && (
                                <span className="rounded bg-wechat-bubble px-1 py-0.5 text-[10px] text-wechat-time dark:bg-white/5">
                                  {article.category}
                                </span>
                              )}
                            </div>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
              {!loading && (hasMore || page > 1) && (
                <div className="mt-2 flex items-center gap-2">
                  {hasMore && (
                    <button
                      type="button"
                      onClick={loadMore}
                      disabled={loadingMore}
                      className="flex-1 rounded-lg py-2 text-center text-xs text-wechat-nickname transition-colors hover:bg-wechat-hover disabled:opacity-50 dark:hover:bg-white/5"
                    >
                      {loadingMore ? "加载中..." : "加载更多"}
                    </button>
                  )}
                  {page > 1 && (
                    <button
                      type="button"
                      onClick={collapse}
                      className={`rounded-lg py-2 text-center text-xs text-wechat-time transition-colors hover:bg-wechat-hover dark:hover:bg-white/5 ${hasMore ? "flex-1" : "w-full"}`}
                    >
                      收起
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {showDouban && (
            <div className={renderedDock === "douban" || renderedDock === "all" ? "" : "hidden"}>
              <DoubanSidebar
                onDataStatus={(hasData) => {
                  setHasDouban(hasData);
                  setDoubanLoaded(true);
                }}
              />
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
