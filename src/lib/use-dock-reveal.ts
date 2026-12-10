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
    let bounceTimer: ReturnType<typeof setTimeout> | null = null;
    let lastScrollY: number | null = null;
    let lastScrollAt = 0;
    const rootEl = document.documentElement;

    const reveal = () => {
      if (initialTimer) {
        clearTimeout(initialTimer);
        initialTimer = null;
      }
      setScrolling(true);
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => setScrolling(false), 900);
    };

    const onScroll = () => {
      reveal();
      const now = performance.now();
      const scrollRoot = document.getElementById("scroll-root");
      const y =
        scrollRoot && scrollRoot.scrollHeight > scrollRoot.clientHeight
          ? scrollRoot.scrollTop
          : window.scrollY;
      if (lastScrollY !== null && now > lastScrollAt) {
        const delta = y - lastScrollY;
        const velocity = Math.max(-2.4, Math.min(2.4, delta / Math.max(16, now - lastScrollAt)));
        // 滚动越快，圆球滞后弹动越明显；反向滚动时弹动方向也反向。
        const bounce = Math.max(-11, Math.min(11, velocity * 7));
        rootEl.style.setProperty("--kanle-dock-bounce", `${bounce}px`);
        if (bounceTimer) clearTimeout(bounceTimer);
        bounceTimer = setTimeout(() => {
          rootEl.style.setProperty("--kanle-dock-bounce", "0px");
        }, 140);
      }
      lastScrollY = y;
      lastScrollAt = now;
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
    root?.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("mousemove", onMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", onLeave);

    // 页面完全不动时，短暂展示后收起。
    initialTimer = setTimeout(() => setScrolling(false), 2400);

    return () => {
      root?.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("mousemove", onMove);
      document.documentElement.removeEventListener("mouseleave", onLeave);
      if (idleTimer) clearTimeout(idleTimer);
      if (initialTimer) clearTimeout(initialTimer);
      if (bounceTimer) clearTimeout(bounceTimer);
      rootEl.style.removeProperty("--kanle-dock-bounce");
    };
  }, []);

  return {
    revealed: scrolling || hovered || sideHovered,
    setHovered,
  };
}
