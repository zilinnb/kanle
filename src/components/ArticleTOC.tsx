"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { List, Sparkles, ChevronDown } from "lucide-react";
import { useDockReveal } from "@/lib/use-dock-reveal";
import { useSiteSettings } from "@/lib/site-settings-store";

interface Heading {
  id: string;
  text: string;
  level: number;
  element: HTMLElement;
}

/** 找到真正会滚动的祖先容器；文章页桌面端是 #scroll-root，其他情况是 window */
function findScrollParent(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const canScrollY =
      (style.overflowY === "auto" || style.overflowY === "scroll" || style.overflowY === "overlay") &&
      node.scrollHeight > node.clientHeight + 1;
    if (canScrollY) return node;
    node = node.parentElement;
  }
  return null;
}

export default function ArticleTOC({ summary = "" }: { minimal?: boolean; summary?: string }) {
  const minimal = useSiteSettings((s) => s.minimalMode);
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [open, setOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [allExpanded, setAllExpanded] = useState(false);
  const [tocPanelHeight, setTocPanelHeight] = useState(0);
  const [expandedParents, setExpandedParents] = useState<Set<string>>(new Set());
  const [showAllChapters, setShowAllChapters] = useState(false);
  // 点击章节后平滑滚动期间锁定 scroll spy，避免左侧指示线来回跳两次
  const spyLockRef = useRef(0);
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

    type Candidate = { el: HTMLElement; text: string; level: 2 | 3 };

    const candidates: Candidate[] = [];

    // 1) 自己编辑器写的标准标题
    articleContent.querySelectorAll<HTMLElement>("h1, h2, h3").forEach((el) => {
      const text = el.textContent?.trim() || "";
      if (!text) return;
      candidates.push({
        el,
        text,
        level: el.tagName === "H1" || el.tagName === "H2" ? 2 : 3,
      });
    });

    // 2) 外部编辑器（秀米/公众号）常用带背景/边框/大字的 section/p 模拟标题，
    //    这类内容没有 h1~h3，需要按视觉样式识别出来。
    const richBlocks = articleContent.querySelectorAll<HTMLElement>(".article-rich-html");
    richBlocks.forEach((rich) => {
      const richRect = rich.getBoundingClientRect();
      const nodes = rich.querySelectorAll<HTMLElement>(
        "p, section, div, strong, b, span"
      );

      nodes.forEach((el) => {
        const text = (el.textContent || "").trim();
        if (text.length < 2 || text.length > 50) return;
        if (el.querySelector("img, video, iframe, audio")) return;

        const style = window.getComputedStyle(el);
        const fontSize = parseFloat(style.fontSize) || 16;
        const fontWeight = parseInt(style.fontWeight, 10) || 400;

        // 向上找几层，识别“深色/彩色底块 + 白字”这类标题容器
        let bgEl: HTMLElement | null = el;
        let hasBackground = false;
        let hasBorder = false;
        for (let depth = 0; depth < 5 && bgEl && bgEl !== rich.parentElement; depth += 1) {
          const s = window.getComputedStyle(bgEl);
          const bg = s.backgroundColor;
          if (bg && bg !== "transparent" && !/rgba?\([^)]*,\s*0\)$/.test(bg)) {
            // 忽略整篇文章的纯白/纯浅色底，只把有颜色或有对比的底块当标题
            const rgb = bg.match(/\d+/g)?.map(Number) || [];
            const nearWhite =
              rgb.length >= 3 && rgb[0] >= 240 && rgb[1] >= 240 && rgb[2] >= 240;
            if (!nearWhite) hasBackground = true;
          }
          if (
            (parseFloat(s.borderLeftWidth) || 0) >= 2 ||
            (parseFloat(s.borderBottomWidth) || 0) >= 2
          ) {
            hasBorder = true;
          }
          bgEl = bgEl.parentElement;
        }

        const largeText = fontSize >= 18;
        const strongText = fontWeight >= 700 && fontSize >= 16;
        const headingLike = hasBackground || hasBorder || largeText || strongText;
        if (!headingLike) return;

        // 背景块标题通常内部还有一个同文本的 p，取最外层可点击区域
        const rect = el.getBoundingClientRect();
        if (rect.height <= 0 || rect.width <= 0) return;
        // 跳过占据整页的大容器，避免把正文段落误判成标题
        if (richRect.height > 0 && rect.height > richRect.height * 0.6) return;

        candidates.push({
          el,
          text,
          level: largeText || hasBackground ? 2 : 3,
        });
      });
    });

    // 按 DOM 顺序排列，并按文本去重（嵌套容器只保留最外层标题）
    const unique: Candidate[] = [];
    const seen = new Set<string>();
    candidates
      .filter((c) => c.el.isConnected)
      .sort((a, b) => {
        const position = a.el.compareDocumentPosition(b.el);
        return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
      })
      .forEach((c) => {
        const key = c.text;
        if (seen.has(key)) return;
        seen.add(key);
        unique.push(c);
      });

    const items: Heading[] = unique.map((c, i) => {
      if (!c.el.id) c.el.id = `article-heading-${i}`;
      return { id: c.el.id, text: c.text, level: c.level, element: c.el };
    });

    setHeadings(items.filter((h) => h.text.length > 0));
  }, []);

  useEffect(() => {
    // 富文本/视频等内容可能分多次 hydration，多扫描几次，
    // 避免外部粘贴文章的标题在首次 300ms 时还没挂载出来。
    const timers = [300, 900, 1800, 3000].map((delay) =>
      setTimeout(extractHeadings, delay)
    );
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, [extractHeadings]);

  // 按层级整理：二级标题作为父项，三级标题收进父项
  const tocGroups = useMemo(() => {
    const groups: { parent: Heading; children: Heading[] }[] = [];
    headings.forEach((heading) => {
      if (heading.level === 2 || groups.length === 0) {
        groups.push({ parent: heading, children: [] });
      } else {
        groups[groups.length - 1].children.push(heading);
      }
    });
    return groups;
  }, [headings]);

  const hasNestedChapters = tocGroups.some((group) => group.children.length > 0);
  const allNestedExpanded =
    hasNestedChapters &&
    tocGroups
      .filter((group) => group.children.length > 0)
      .every((group) => expandedParents.has(group.parent.id));
  const visibleGroups =
    showAllChapters || tocGroups.length <= 8 ? tocGroups : tocGroups.slice(0, 8);
  const hiddenGroupCount = Math.max(0, tocGroups.length - 8);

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
      // 外部粘贴的标题可能不是 h2/h3，按文本在正文里兜底查找
      const fallback = document.querySelectorAll(
        ".article-content h1, .article-content h2, .article-content h3, .article-content h4, .article-content p, .article-content strong, .article-content span"
      );
      for (const el of fallback) {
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
      if (Date.now() < spyLockRef.current) return;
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
        setAllExpanded(true);
        if (detail === "open-pin") {
          pinnedRef.current = true;
          summaryPinnedRef.current = true;
        }
      } else if (detail === "close") {
        pinnedRef.current = false;
        summaryPinnedRef.current = false;
        setOpen(false);
        setSummaryOpen(false);
        setAllExpanded(false);
      }
    };
    window.addEventListener("kanle:dock-all", onDockAll);
    return () => window.removeEventListener("kanle:dock-all", onDockAll);
  }, [minimal]);

  const handleClick = (e: React.MouseEvent, heading: Heading) => {
    e.preventDefault();
    const targetEl = resolveHeadingElement(heading);
    if (!targetEl) return;
    // 平滑滚动完成前不要让 scroll spy 反复改 activeId（否则指示线会上下跳）
    spyLockRef.current = Date.now() + 900;

    // 自动找真正滚动的祖先，不再硬编码 #scroll-root
    const scroller = findScrollParent(targetEl);
    if (scroller) {
      const scrollRect = scroller.getBoundingClientRect();
      const headingRect = targetEl.getBoundingClientRect();
      const top = scroller.scrollTop + (headingRect.top - scrollRect.top) - SCROLL_OFFSET;
      scroller.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    } else {
      const headingRect = targetEl.getBoundingClientRect();
      const top = window.scrollY + headingRect.top - SCROLL_OFFSET;
      window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    }
    setActiveId(heading.id);

    // 极端情况下（自定义滚动容器判断失败 / 浏览器拦截 smooth），兜底原生滚动
    window.setTimeout(() => {
      const rect = targetEl.getBoundingClientRect();
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
      const visible = rect.top >= 0 && rect.top < viewportHeight - 40;
      if (!visible) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 800);
  };

  const tocBody = (
    <>
      <h3 className="mb-4 text-[13px] font-medium tracking-wide text-wechat-text">章节目录</h3>
      {headings.length === 0 ? (
        <p className="py-5 text-center text-xs text-wechat-time">暂无标题</p>
      ) : (
        <nav className="space-y-0.5">
          {hasNestedChapters && (
            <div className="mb-1 flex justify-end">
              <button
                type="button"
                onClick={() =>
                  setExpandedParents(
                    allNestedExpanded
                      ? new Set()
                      : new Set(
                          tocGroups
                            .filter((group) => group.children.length > 0)
                            .map((group) => group.parent.id)
                        )
                  )
                }
                className="rounded-md px-1.5 py-0.5 text-[11px] text-wechat-time transition-colors hover:text-wechat-text"
              >
                {allNestedExpanded ? "收起子目录" : "展开子目录"}
              </button>
            </div>
          )}

          {visibleGroups.map(({ parent, children }) => {
            const expanded = expandedParents.has(parent.id);
            const active = activeId === parent.id;
            return (
              <div key={parent.id}>
                <div className="flex items-center gap-0.5">
                  <a
                    href={`#${parent.id}`}
                    onClick={(e) => handleClick(e, parent)}
                    className={`relative block min-w-0 flex-1 rounded-lg py-1.5 pl-3 pr-2 text-[12.5px] leading-[1.7] transition-colors ${
                      active
                        ? "font-medium text-wechat-text"
                        : "text-wechat-time hover:text-wechat-text"
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-2 h-3.5 w-[2px] rounded-full bg-wechat-text" />
                    )}
                    <span className="line-clamp-2">{parent.text}</span>
                  </a>
                  {children.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedParents((prev) => {
                          const next = new Set(prev);
                          if (next.has(parent.id)) next.delete(parent.id);
                          else next.add(parent.id);
                          return next;
                        })
                      }
                      aria-label={expanded ? "收起子章节" : "展开子章节"}
                      aria-expanded={expanded}
                      className="flex h-7 w-6 shrink-0 items-center justify-center rounded text-wechat-time transition-colors hover:bg-black/5 hover:text-wechat-text dark:hover:bg-white/10"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          expanded ? "" : "-rotate-90"
                        }`}
                      />
                    </button>
                  )}
                </div>

                {children.length > 0 && expanded && (
                  <div className="space-y-0.5">
                    {children.map((child) => {
                      const childActive = activeId === child.id;
                      return (
                        <a
                          key={child.id}
                          href={`#${child.id}`}
                          onClick={(e) => handleClick(e, child)}
                          className={`relative block rounded-lg py-1.5 pl-6 pr-2 text-[12px] leading-[1.7] transition-colors ${
                            childActive
                              ? "font-medium text-wechat-text"
                              : "text-wechat-time hover:text-wechat-text"
                          }`}
                        >
                          {childActive && (
                            <span className="absolute left-3 top-2 h-3.5 w-[2px] rounded-full bg-wechat-text" />
                          )}
                          <span className="line-clamp-2">{child.text}</span>
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {tocGroups.length > 8 && (
            <button
              type="button"
              onClick={() => setShowAllChapters((prev) => !prev)}
              className="mt-1 w-full rounded-lg px-2 py-1.5 text-left text-[11px] text-wechat-time transition-colors hover:bg-black/5 hover:text-wechat-text dark:hover:bg-white/10"
            >
              {showAllChapters
                ? "收起部分章节"
                : `展开剩余 ${hiddenGroupCount} 个章节`}
            </button>
          )}
        </nav>
      )}
    </>
  );

  if (!minimal) {
    return (
      <aside className="hidden lg:z-30 lg:block lg:fixed lg:top-6 lg:right-[calc(50%+324px)] lg:w-[220px] xl:w-[260px]">
        <div
          ref={containerRef}
          className="no-scrollbar space-y-3 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto lg:overscroll-contain"
        >
          <div className="sidebar-card p-5">
            {tocBody}
          </div>
          {summary && (
            <div className="sidebar-card p-5">
              <h4 className="mb-3 text-[11px] font-medium tracking-[0.12em] text-wechat-time">AI 概括</h4>
              <div className="space-y-2 text-[12.5px] leading-[1.8] text-wechat-text-secondary">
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
      className={`dock-beads hidden xl:fixed ${allExpanded ? "xl:right-[calc(50%+267px)]" : "xl:right-[calc(50%+314px)]"} xl:top-24 xl:z-30 xl:flex xl:flex-col xl:items-start xl:gap-2 ${revealed ? "dock-beads--shown dock-revealed" : "dock-beads--hidden pointer-events-none"}`}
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
        className={`dock-bead ${open ? "is-active" : ""} ${allExpanded ? "invisible" : ""}`}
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
          className={`dock-bead ${summaryOpen ? "is-active" : ""} ${allExpanded ? "invisible" : ""}`}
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
          className="article-side-card w-[280px] overflow-hidden rounded-2xl transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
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
            className="article-side-card w-[280px] p-4 transition-[opacity,transform] duration-300"
            style={{
              opacity: summaryOpen ? 1 : 0,
              pointerEvents: summaryOpen ? "auto" : "none",
              transform: summaryOpen ? "scale(1)" : "scale(0.98)",
            }}
          >
            <h4 className="mb-3 text-[11px] font-medium tracking-[0.12em] text-wechat-time">AI 概括</h4>
            <div className="max-h-[60vh] space-y-2 overflow-y-auto text-[12.5px] leading-[1.8] text-wechat-text-secondary">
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
