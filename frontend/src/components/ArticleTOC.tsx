"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { List, Sparkles } from "lucide-react";
import { useDockReveal } from "@/lib/use-dock-reveal";
import { useSiteSettings } from "@/lib/site-settings-store";

interface Heading {
  id: string;
  text: string;
  level: number;
  element: HTMLElement;
}

export default function ArticleTOC({ summary = "" }: { minimal?: boolean; summary?: string }) {
  const minimal = useSiteSettings((s) => s.minimalMode);
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [open, setOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [tocPanelHeight, setTocPanelHeight] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const tocPanelRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const summaryCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinnedRef = useRef(false);
  const summaryPinnedRef = useRef(false);
  const { revealed } = useDockReveal();

  useEffect(() => {
    if (!tocPanelRef.current) return;
    const observer = new ResizeObserver((entries) => {
      setTocPanelHeight(entries[0]?.contentRect?.height || 0);
    });
    observer.observe(tocPanelRef.current);
    return () => observer.disconnect();
  }, []);

  const extractHeadings = useCallback(() => {
    const articleContent = document.querySelector(".article-content");
    if (!articleContent) return;

    const els = Array.from(
      articleContent.querySelectorAll("h2, h3")
    ) as HTMLElement[];

    const items: Heading[] = els.map((el, i) => {
      const text = el.textContent?.trim() || "";
      if (!el.id) {
        el.id = `article-heading-${i}`;
      }
      return { id: el.id, text, level: el.tagName === "H2" ? 2 : 3, element: el };
    });

    setHeadings(items.filter((h) => h.text.length > 0));
  }, []);

  useEffect(() => {
    const timer = setTimeout(extractHeadings, 300);
    return () => clearTimeout(timer);
  }, [extractHeadings]);

  // TopBar: top-6(24px) + h-12(48px) = 72px；scroll-root 从 top-6(24px) 开始
  // 需要偏移 72-24=48px 才不被遮挡，再加 ~12px 视觉缓冲
  const SCROLL_OFFSET = 84;
  const SPY_THRESHOLD = 100;

  const resolveHeadingElement = useCallback(
    (heading: Heading): HTMLElement | null => {
      if (heading.element && heading.element.isConnected) {
        return heading.element;
      }
      const byId = document.getElementById(heading.id);
      if (byId) return byId;
      const tag = heading.level === 2 ? "h2" : "h3";
      const candidates = document.querySelectorAll(`.article-content ${tag}`);
      for (const el of candidates) {
        if (el.textContent?.trim() === heading.text) {
          return el as HTMLElement;
        }
      }
      return null;
    },
    []
  );

  useEffect(() => {
    if (headings.length === 0) return;

    const scrollRoot = document.getElementById("scroll-root");
    if (!scrollRoot) return;

    const onScroll = () => {
      const scrollRect = scrollRoot.getBoundingClientRect();
      let current = "";
      for (const h of headings) {
        const el = resolveHeadingElement(h);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const relativeTop = rect.top - scrollRect.top;
        if (relativeTop <= SPY_THRESHOLD) {
          current = h.id;
        }
      }
      setActiveId(current);
    };

    scrollRoot.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => scrollRoot.removeEventListener("scroll", onScroll);
  }, [headings, resolveHeadingElement]);

  useEffect(() => {
    if (!minimal || !open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(event.target as Node)) {
        setOpen(false);
        pinnedRef.current = false;
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        pinnedRef.current = false;
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, [minimal, open]);

  // 与右侧 Sidebar 的“全部展开”联动：右边展开时，左边章节目录也展开。
  useEffect(() => {
    if (!minimal) return;
    const onDockAll = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail === "open" || detail === "open-pin") {
        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        if (summaryCloseTimerRef.current) clearTimeout(summaryCloseTimerRef.current);
        setOpen(true);
        setSummaryOpen(true);
        if (detail === "open-pin") {
          pinnedRef.current = true;
          summaryPinnedRef.current = true;
        }
      } else if (detail === "close") {
        pinnedRef.current = false;
        summaryPinnedRef.current = false;
        setOpen(false);
        setSummaryOpen(false);
      }
    };
    window.addEventListener("kanle:dock-all", onDockAll);
    return () => window.removeEventListener("kanle:dock-all", onDockAll);
  }, [minimal]);

  const handleClick = (e: React.MouseEvent, heading: Heading) => {
    e.preventDefault();
    const scrollRoot = document.getElementById("scroll-root");
    if (!scrollRoot) return;

    const targetEl = resolveHeadingElement(heading);
    if (!targetEl) return;

    const scrollRect = scrollRoot.getBoundingClientRect();
    const headingRect = targetEl.getBoundingClientRect();
    const top = scrollRoot.scrollTop + (headingRect.top - scrollRect.top) - SCROLL_OFFSET;
    scrollRoot.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    setActiveId(heading.id);
  };

  const tocBody = (
    <>
      <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-wechat-text">
        <List className="h-4 w-4 text-wechat-nickname" />
        章节目录
      </h3>
      {headings.length === 0 ? (
        <p className="py-4 text-center text-xs text-wechat-time">暂无标题</p>
      ) : (
        <nav className="space-y-0.5">
          {headings.map((h) => (
            <a
              key={h.id}
              href={`#${h.id}`}
              onClick={(e) => handleClick(e, h)}
              className={`block rounded-md px-2 py-1.5 text-[13px] leading-snug transition-colors ${
                h.level === 3 ? "ml-3" : ""
              } ${
                activeId === h.id
                  ? "bg-wechat-nickname/10 font-medium text-wechat-nickname"
                  : "text-wechat-time hover:bg-wechat-hover hover:text-wechat-text dark:hover:bg-white/5"
              }`}
              style={{
                paddingLeft: h.level === 3 ? "1.5rem" : "0.5rem",
              }}
            >
              <span className="line-clamp-2">{h.text}</span>
            </a>
          ))}
        </nav>
      )}
    </>
  );

  if (!minimal) {
    return (
      <aside className="hidden lg:z-30 lg:block lg:fixed lg:top-6 lg:right-[calc(50%+324px)] lg:w-[220px] xl:w-[260px]">
        <div
          ref={containerRef}
          className="no-scrollbar lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto lg:overscroll-contain"
        >
          <div className={`sidebar-card p-4 transition-opacity duration-300 ${revealed ? "opacity-100" : "pointer-events-none opacity-0"}`}>
            {tocBody}
          </div>
          {summary && (
            <div className={`sidebar-card mt-3 p-4 transition-opacity duration-300 ${revealed ? "opacity-100" : "pointer-events-none opacity-0"}`}>
              <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-wechat-text">
                <Sparkles className="h-4 w-4 text-wechat-nickname" />
                AI 概括
              </h4>
              <div className="space-y-1.5 text-[12px] leading-5 text-wechat-text-secondary">
                {summary.split(/\n+/).filter(Boolean).map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    );
  }

  const scheduleClose = () => {
    if (pinnedRef.current) return;
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setOpen(false), 220);
  };

  const pinDock = () => {
    pinnedRef.current = true;
    setOpen(true);
  };

  const cancelClose = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);

    closeTimerRef.current = null;
  };
  const scheduleSummaryClose = () => {
    if (summaryPinnedRef.current) return;
    if (summaryCloseTimerRef.current) clearTimeout(summaryCloseTimerRef.current);
    summaryCloseTimerRef.current = setTimeout(() => setSummaryOpen(false), 220);
  };

  const cancelSummaryClose = () => {
    if (summaryCloseTimerRef.current) clearTimeout(summaryCloseTimerRef.current);
    summaryCloseTimerRef.current = null;
  };

  const pinSummary = () => {
    summaryPinnedRef.current = true;
    setSummaryOpen(true);
  };

  return (
    <div
      ref={dockRef}
      className={`hidden xl:fixed xl:right-[calc(50%+314px)] xl:top-24 xl:z-30 xl:flex xl:flex-col xl:items-start xl:gap-2 transition-opacity duration-300 ${revealed ? "opacity-100" : "pointer-events-none opacity-0"}`}
      onMouseEnter={() => {
        cancelClose();
        cancelSummaryClose();
      }}
      onMouseLeave={() => {
        scheduleClose();
        scheduleSummaryClose();
      }}
    >
      <button
        type="button"
        onPointerDown={pinDock}
        onClick={pinDock}
        onMouseEnter={() => {
          cancelClose();
          setOpen(true);
        }}
        aria-label="展开章节目录"
        aria-expanded={open}
        title="章节目录"
        className={`dock-bead ${open ? "is-active" : ""}`}
      >
        <List className="relative h-[18px] w-[18px]" />
      </button>

      {summary && (
        <button
          type="button"
          onPointerDown={pinSummary}
          onClick={pinSummary}
          onMouseEnter={() => {
            cancelSummaryClose();
            setSummaryOpen(true);
          }}
          aria-label="展开 AI 文章概括"
          aria-expanded={summaryOpen}
          title="AI 概括"
          className={`dock-bead ${summaryOpen ? "is-active" : ""}`}
        >
          <Sparkles className="relative h-[18px] w-[18px]" />
        </button>
      )}

      <div
        className="absolute right-full top-0 pr-3"
        onMouseEnter={cancelClose}
        onMouseLeave={scheduleClose}
        onPointerDown={pinDock}
      >
        <div
          ref={tocPanelRef}
          className="w-[280px] rounded-2xl border border-black/[0.06] bg-wechat-white transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:border-white/[0.08]"
          style={{
            opacity: open ? 1 : 0,
            pointerEvents: open ? "auto" : "none",
            transform: open ? "scale(1)" : "scale(0.98)",
          }}
        >
          <div className="max-h-[70vh] overflow-y-auto p-4">{tocBody}</div>
        </div>
      </div>

      {summary && (
        <div
          className="absolute right-full pr-3"
          style={{ top: open ? tocPanelHeight + 12 : 52 }}
          onMouseEnter={cancelSummaryClose}
          onMouseLeave={scheduleSummaryClose}
          onPointerDown={pinSummary}
        >
          <div
            className="w-[280px] rounded-2xl border border-black/[0.06] bg-wechat-white p-4 transition-[opacity,transform] duration-300 dark:border-white/[0.08]"
            style={{
              opacity: summaryOpen ? 1 : 0,
              pointerEvents: summaryOpen ? "auto" : "none",
              transform: summaryOpen ? "scale(1)" : "scale(0.98)",
            }}
          >
            <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-wechat-text">
              <Sparkles className="h-4 w-4 text-wechat-nickname" />
              AI 概括
            </h4>
            <div className="max-h-[60vh] space-y-1.5 overflow-y-auto text-[12px] leading-5 text-wechat-text-secondary">
              {summary.split(/\n+/).filter(Boolean).map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
