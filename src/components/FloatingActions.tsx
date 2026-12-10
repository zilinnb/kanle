"use client";

import { useState, useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { markManualOverride } from "@/lib/dark-mode-override";
import { useSiteSettings } from "@/lib/site-settings-store";
import { useScrollActionsVisible } from "@/lib/use-scroll-actions-visible";

export default function FloatingActions({ liftAboveBottomBar = false }: { liftAboveBottomBar?: boolean }) {
  const [mounted, setMounted] = useState(false);
  const [dockToFeed, setDockToFeed] = useState(false);
  const [forcedVisible, setForcedVisible] = useState(false);
  const forceHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { theme, setTheme } = useTheme();
  const minimalMode = useSiteSettings((s) => s.minimalMode);
  const fetchSettings = useSiteSettings((s) => s.fetchSettings);
  const visible = useScrollActionsVisible();
  const actionsVisible = visible || forcedVisible;
  // 记录上次滚动位置，用于判断滚动方向

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    return () => {
      if (forceHideTimer.current) clearTimeout(forceHideTimer.current);
    };
  }, []);
  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    const sync = () => {
      setDockToFeed(window.innerWidth >= 768 && !!document.getElementById("scroll-root"));
    };
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  const keepActionsVisible = () => {
    setForcedVisible(true);
    if (forceHideTimer.current) clearTimeout(forceHideTimer.current);
    forceHideTimer.current = setTimeout(() => setForcedVisible(false), 3200);
  };

  const isDark = mounted && theme === "dark";
  const dockToCenter = dockToFeed && minimalMode;

  const btnClass = "misc-btn dock-bead";

  return (
    <div
      id="misc"
      className={`fixed right-3 z-40 flex flex-col items-center gap-2 transition-[opacity,transform] duration-[420ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] will-change-transform md:right-6 ${
        dockToCenter ? "md:right-auto md:left-[calc(50%+314px)]" : ""
      } ${
        liftAboveBottomBar
          ? "bottom-[calc(env(safe-area-inset-bottom,0px)+5rem)] md:bottom-[calc(env(safe-area-inset-bottom,0px)+1.5rem)]"
          : "bottom-[calc(env(safe-area-inset-bottom,0px)+1.5rem)]"
      } ${
        actionsVisible
          ? "translate-y-0 scale-100 opacity-100 pointer-events-auto dock-revealed"
          : "translate-y-3 scale-90 opacity-0 pointer-events-none"
      }`}
    >
      {/* 主题切换：白天/夜间 */}
      <button
        type="button"
        id="btn-appearance"
        onClick={() => {
          keepActionsVisible();
          markManualOverride();
          setTheme(isDark ? "light" : "dark");
        }}
        className={btnClass}
        aria-label={isDark ? "切换到白天模式" : "切换到夜间模式"}
        title={isDark ? "白天模式" : "夜间模式"}
      >
        {/* 月亮图标：白天模式时显示，点击切到夜间 */}
        <svg
          className={`ico-moon ${isDark ? "hidden" : "block"}`}
          viewBox="0 0 24 24"
          width="20"
          height="20"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3c.132 0 .263 0 .393 0a7.5 7.5 0 0 0 7.92 12.446a9 9 0 1 1 -8.313 -12.454l0 .008"></path>
        </svg>
        {/* 太阳图标：夜间模式时显示，点击切到白天 */}
        <svg
          className={`ico-sun ${isDark ? "block" : "hidden"}`}
          viewBox="0 0 24 24"
          width="20"
          height="20"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0"></path>
          <path d="M3 12h1m8 -9v1m8 8h1m-9 8v1m-6.4 -15.4l.7 .7m12.1 -.7l-.7 .7m0 11.4l.7 .7m-12.1 -.7l.7 .7"></path>
        </svg>
      </button>

      {/* 返回顶部 — 仅桌面版显示，手机版双击顶栏返回顶部 */}
      <button
        type="button"
        id="btn-totop"
        onClick={() => {
          const root = document.getElementById("scroll-root");
          window.dispatchEvent(new CustomEvent("kanle:root-smooth-start"));
          if (root && root.scrollTop > 0) {
            root.scrollTo({ top: 0, behavior: "smooth" });
          } else {
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
          window.setTimeout(() => {
            window.dispatchEvent(new CustomEvent("kanle:root-smooth-end"));
          }, 800);
        }}
        className={`${btnClass} misc-totop`}
        aria-label="回到顶部"
        title="回到顶部"
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 5l0 14"></path>
          <path d="M18 11l-6 -6"></path>
          <path d="M6 11l6 -6"></path>
        </svg>
      </button>
    </div>
  );
}
