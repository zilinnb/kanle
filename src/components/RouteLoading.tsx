"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * AJAX 跳转等待提示：
 * - 不显示进度条，也不显示小圆点
 * - 只让“即将变化的页面内容区域”整体呼吸闪动
 * - 顶栏、封面、背景装饰完全不动
 * - 80ms 内完成的路由不显示，避免快速跳转闪一下
 */
export default function RouteLoading() {
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousPathRef = useRef(pathname);

  const clearTimers = () => {
    if (showTimerRef.current) {
      clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  const schedule = () => {
    clearTimers();
    showTimerRef.current = setTimeout(() => setPending(true), 80);
    hideTimerRef.current = setTimeout(() => setPending(false), 6000);
  };

  useEffect(() => {
    if (previousPathRef.current === pathname) return;
    previousPathRef.current = pathname;
    clearTimers();
    setPending(false);
  }, [pathname]);

  useEffect(() => {
    // 首页/归档：头像、昵称、签名、正文参与呼吸；
    // 封面背景图、全局下雪背景、顶栏不参与。
    const profileAreas = document.querySelectorAll<HTMLElement>(".route-breathe-profile");
    const contentAreas = document.querySelectorAll<HTMLElement>(".page-content-transition");
    const areas = Array.from(profileAreas).concat(Array.from(contentAreas));
    const list = areas.length > 0 ? areas : Array.from(contentAreas);
    list.forEach((area) => area.classList.toggle("route-area-breathing", pending));
    return () => {
      list.forEach((area) => area.classList.remove("route-area-breathing"));
    };
  }, [pending, pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;
      const anchor = target?.closest?.("a");
      const marked = target?.closest?.("[data-route-loading]");

      if (!anchor && !marked) return;

      // 卡片通过 router.push 跳转，不是 <a>；但卡片里的点赞/菜单等按钮不触发加载
      if (marked && !anchor) {
        const nested = target?.closest?.('button, a, [role="button"]');
        if (nested && nested !== marked) return;
        schedule();
        return;
      }

      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname) return;
      schedule();
    };

    const onPopState = () => schedule();
    const onBackPending = () => {
      // 返回按钮先触发呼吸，再执行 router.back()
      clearTimers();
      setPending(true);
      hideTimerRef.current = setTimeout(() => setPending(false), 6000);
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    window.addEventListener("kanle:route-pending", onBackPending);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("kanle:route-pending", onBackPending);
      clearTimers();
    };
  }, []);

  return null;
}
