"use client";

import { useEffect, useState } from "react";

/**
 * 桌面端侧栏小球：初始短暂展示；滚动时出现；停止滚动后自动收起。
 * 鼠标在 dock 内或面板打开时保持可见，避免交互到一半消失。
 */
export function useDockReveal() {
  const [scrolling, setScrolling] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [sideHovered, setSideHovered] = useState(false);

  useEffect(() => {
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    let initialTimer: ReturnType<typeof setTimeout> | null = null;

    const reveal = () => {
      if (initialTimer) {
        clearTimeout(initialTimer);
        initialTimer = null;
      }
      setScrolling(true);
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => setScrolling(false), 900);
    };

    const onMove = (event: MouseEvent) => {
      const feed = document.querySelector("#scroll-root main");
      const rect = feed?.getBoundingClientRect();
      const nearSide = rect
        ? event.clientX < rect.left + 56 || event.clientX > rect.right - 56
        : event.clientX <= Math.max(280, window.innerWidth * 0.28) ||
          event.clientX >= window.innerWidth - Math.max(280, window.innerWidth * 0.28);
      setSideHovered(nearSide);
      if (nearSide) reveal();
    };

    const onLeave = () => setSideHovered(false);

    const root = document.getElementById("scroll-root");
    root?.addEventListener("scroll", reveal, { passive: true });
    window.addEventListener("scroll", reveal, { passive: true });
    document.addEventListener("mousemove", onMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", onLeave);

    // 页面完全不动时，短暂展示后收起。
    initialTimer = setTimeout(() => setScrolling(false), 2400);

    return () => {
      root?.removeEventListener("scroll", reveal);
      window.removeEventListener("scroll", reveal);
      document.removeEventListener("mousemove", onMove);
      document.documentElement.removeEventListener("mouseleave", onLeave);
      if (idleTimer) clearTimeout(idleTimer);
      if (initialTimer) clearTimeout(initialTimer);
    };
  }, []);

  return {
    revealed: scrolling || hovered || sideHovered,
    setHovered,
  };
}
