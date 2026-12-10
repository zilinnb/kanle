"use client";

import { useEffect } from "react";

/**
 * 桌面端：中间首页是独立滚动容器。
 * 鼠标在首页外侧滚轮时，把滚动转发给 #scroll-root。
 * 采用「事件里 preventDefault + 每帧合并一次 scrollTop」的方式，
 * 避免每个 wheel 事件都触发一次平滑滚动，导致卡顿。
 */
export default function DesktopWheelBridge() {
  useEffect(() => {
    let frame = 0;
    let pending = 0;

    const flush = () => {
      frame = 0;
      const root = document.getElementById("scroll-root");
      if (!root || pending === 0) return;

      const max = root.scrollHeight - root.clientHeight;
      const next = Math.max(0, Math.min(max, root.scrollTop + pending));
      pending = 0;

      if (next !== root.scrollTop) {
        root.scrollTop = next;
      }
    };

    const onWheel = (event: WheelEvent) => {
      if (window.innerWidth < 768 || event.ctrlKey) return;

      const root = document.getElementById("scroll-root");
      if (!root) return;

      const target = event.target as Element | null;
      if (!target || root.contains(target)) return;

      // 面板、菜单、弹窗和输入控件保留原生滚动/交互。
      if (
        target.closest(
          "[data-modal], [data-wheel-proxy], .kanle-dock-panel, [data-wheel-native], [role='dialog'], input, textarea, select, [contenteditable='true'], #misc"
        )
      ) {
        return;
      }

      const max = root.scrollHeight - root.clientHeight;
      if (max <= 1) return;

      const delta =
        event.deltaMode === 1
          ? event.deltaY * 16
          : event.deltaMode === 2
            ? event.deltaY * root.clientHeight
            : event.deltaY;

      // 已经到顶/到底时交还给浏览器，不拦截。
      if ((delta > 0 && root.scrollTop >= max - 1) || (delta < 0 && root.scrollTop <= 0)) {
        return;
      }

      event.preventDefault();
      pending += delta;

      if (!frame) {
        frame = requestAnimationFrame(flush);
      }
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("wheel", onWheel);
    };
  }, []);

  return null;
}
