"use client";

import { useEffect, useRef } from "react";

/**
 * 桌面端原生滚轮代理层。
 *
 * 侧边空白区域没有可滚动内容，直接 wheel -> scrollTop 只能靠主线程逐步模拟，
 * 手感会和中间的原生滚动差别很大。这里用一块透明、不可见的原生滚动容器承接
 * 侧边空白区域的滚轮，再把 scrollTop 同步给 #scroll-root。
 * 这样侧边滑动也能获得浏览器原生的滚轮惯性和合成器滚动。
 */
export default function DesktopScrollProxy() {
  const proxyRef = useRef<HTMLDivElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.innerWidth < 768) return;

    const root = document.getElementById("scroll-root");
    const proxy = proxyRef.current;
    const spacer = spacerRef.current;
    if (!root || !proxy || !spacer) return;

    let smoothRoot = false;
    let sideActive = false;

    const syncSpacer = () => {
      const extra = proxy.clientHeight - root.clientHeight;
      spacer.style.height = `${root.scrollHeight + Math.max(0, extra)}px`;
    };

    const onProxyScroll = () => {
      // 返回顶部的 smooth 动画由 root 驱动，期间不要让 proxy 反向取消动画。
      if (smoothRoot) return;
      if (root.scrollTop !== proxy.scrollTop) {
        root.scrollTop = proxy.scrollTop;
      }
    };

    const onRootScroll = () => {
      // 只在鼠标位于左右侧时同步 proxy。
      // 鼠标在中间滚动时不要每帧写 proxy，否则中间原生滚动会被无谓拖慢。
      if (sideActive && proxy.scrollTop !== root.scrollTop) {
        proxy.scrollTop = root.scrollTop;
      }
    };

    const onMouseMove = (event: MouseEvent) => {
      const rect = root.getBoundingClientRect();
      const nextSide =
        event.clientX < rect.left - 4 || event.clientX > rect.right + 4;
      if (nextSide && !sideActive) {
        // 进入侧边时对齐一次，之后由原生 proxy 滚动驱动 root。
        proxy.scrollTop = root.scrollTop;
      }
      sideActive = nextSide;
    };

    const onSmoothStart = () => {
      smoothRoot = true;
    };
    const onSmoothEnd = () => {
      smoothRoot = false;
    };

    proxy.addEventListener("scroll", onProxyScroll, { passive: true });
    root.addEventListener("scroll", onRootScroll, { passive: true });
    document.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("kanle:root-smooth-start", onSmoothStart);
    window.addEventListener("kanle:root-smooth-end", onSmoothEnd);

    const resizeObserver = new ResizeObserver(syncSpacer);
    resizeObserver.observe(root);
    if (root.firstElementChild) resizeObserver.observe(root.firstElementChild);

    const onWindowResize = () => {
      syncSpacer();
      proxy.scrollTop = root.scrollTop;
    };
    window.addEventListener("resize", onWindowResize);

    syncSpacer();
    proxy.scrollTop = root.scrollTop;

    return () => {
      proxy.removeEventListener("scroll", onProxyScroll);
      root.removeEventListener("scroll", onRootScroll);
      document.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("kanle:root-smooth-start", onSmoothStart);
      window.removeEventListener("kanle:root-smooth-end", onSmoothEnd);
      resizeObserver.disconnect();
      window.removeEventListener("resize", onWindowResize);
    };
  }, []);

  return (
    <div
      ref={proxyRef}
      data-wheel-proxy
      aria-hidden
      className="fixed inset-0 z-[1] hidden overflow-y-auto overscroll-contain md:block [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <div ref={spacerRef} className="w-px" />
    </div>
  );
}
