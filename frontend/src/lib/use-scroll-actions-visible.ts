"use client";

import { useEffect, useState } from "react";

/**
 * 手机端右下工具按钮的显隐逻辑：
 * - 进入页面短暂显示
 * - 滚动时显示
 * - 停止滚动 1.4 秒后隐藏
 *
 * 夜间模式、返回顶部、AI 概括共用，保证出现/隐藏完全同步。
 */
export function useScrollActionsVisible() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let rafId: number | null = null;
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    let initialTimer: ReturnType<typeof setTimeout> | null = null;
    const root = document.getElementById("scroll-root");

    initialTimer = setTimeout(() => {
      setVisible(false);
      initialTimer = null;
    }, 2400);

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (initialTimer) {
          clearTimeout(initialTimer);
          initialTimer = null;
        }
        setVisible(true);
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
          setVisible(false);
          hideTimer = null;
        }, 1400);
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    root?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (hideTimer) clearTimeout(hideTimer);
      if (initialTimer) clearTimeout(initialTimer);
      window.removeEventListener("scroll", onScroll);
      root?.removeEventListener("scroll", onScroll);
    };
  }, []);

  return visible;
}
