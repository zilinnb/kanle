"use client";

import { useEffect } from "react";

/**
 * 滚动期间暂停桌面端季节粒子/树木动画，并临时关闭侧栏毛玻璃。
 * 停止滚动 140ms 后恢复，视觉保持原样，但滚动帧不再被背景动画拖慢。
 */
export default function ScrollPerformance() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let scrolling = false;

    const stop = () => {
      if (!scrolling) return;
      scrolling = false;
      document.documentElement.removeAttribute("data-scrolling");
    };

    const onScroll = () => {
      if (!scrolling) {
        scrolling = true;
        document.documentElement.setAttribute("data-scrolling", "true");
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(stop, 140);
    };

    const root = document.getElementById("scroll-root");
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    root?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("scroll", onScroll, { capture: true });
      root?.removeEventListener("scroll", onScroll);
      if (timer) clearTimeout(timer);
      document.documentElement.removeAttribute("data-scrolling");
    };
  }, []);

  return null;
}
