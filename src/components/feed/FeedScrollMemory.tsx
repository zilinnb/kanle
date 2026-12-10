"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const STORAGE_KEY = "kanle-feed-scroll-memory-v1";

function readStore(): Record<string, number> {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeStore(value: Record<string, number>) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // ignore
  }
}

/**
 * 首页 / 归档共享滚动容器时，分别记住两个页面的滚动位置。
 * 切页后先定位到目标位置附近，再平滑下滑一点点；
 * 不改变封面、顶栏和背景装饰。
 */
export default function FeedScrollMemory() {
  const pathname = usePathname();
  const memoryRef = useRef<Record<string, number>>(
    typeof window !== "undefined" ? readStore() : {}
  );
  const pathRef = useRef(pathname || "/");
  const targetRef = useRef<{ path: string; value: number } | null>(null);
  const nextTargetRef = useRef<{ path: string; value: number } | null>(null);

  useEffect(() => {
    memoryRef.current = readStore();
    if (typeof history !== "undefined" && "scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }

    const readCurrent = () => {
      const root = document.getElementById("scroll-root");
      if (root && root.scrollHeight > root.clientHeight) return root.scrollTop;
      return window.scrollY;
    };

    // 滚动时不要每个事件都同步写 sessionStorage：节流到 160ms 一次。
    // sessionStorage 是同步 I/O，原来每帧 JSON.stringify + 写入会明显拖慢滚动。
    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    const touch = () => {
      memoryRef.current[pathRef.current] = readCurrent();
    };
    const persist = () => {
      saveTimer = null;
      writeStore(memoryRef.current);
    };
    const save = () => {
      touch();
      if (saveTimer === null) saveTimer = setTimeout(persist, 160);
    };
    const flush = () => {
      if (saveTimer !== null) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      touch();
      writeStore(memoryRef.current);
    };

    const captureNext = (event: MouseEvent) => {
      if (event.button !== 0) return;
      const anchor = (event.target as Element | null)?.closest?.("a");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname) return;
      flush();
      nextTargetRef.current = {
        path: url.pathname,
        value: memoryRef.current[url.pathname] || 0,
      };
    };

    // 点击前立刻记录当前位置。文章卡片是 router.push，不一定是 <a>，
    // 只靠 unmount 时读取会读到下一页的滚动容器，导致位置变成 0。
    const saveBeforeClick = () => flush();

    const root = document.getElementById("scroll-root");
    root?.addEventListener("scroll", save, { passive: true });
    window.addEventListener("scroll", save, { passive: true });
    window.addEventListener("pagehide", flush);
    document.addEventListener("click", saveBeforeClick, true);
    document.addEventListener("click", captureNext, true);
    return () => {
      root?.removeEventListener("scroll", save);
      window.removeEventListener("scroll", save);
      window.removeEventListener("pagehide", flush);
      flush();
      document.removeEventListener("click", saveBeforeClick, true);
      document.removeEventListener("click", captureNext, true);
    };
  }, []);

  useLayoutEffect(() => {
    const nextPath = pathname || "/";
    const previousPath = pathRef.current;
    const root = document.getElementById("scroll-root");

    const readCurrent = () => {
      if (root && root.scrollHeight > root.clientHeight) return root.scrollTop;
      return window.scrollY;
    };

    if (previousPath !== nextPath) {
      // 上一页的真实位置已由 scroll 监听记录；这里不能重新读取，
      // 因为路由提交时新页面可能已经把滚动容器归零。
      pathRef.current = nextPath;
      const captured = nextTargetRef.current;
      targetRef.current =
        captured && captured.path === nextPath
          ? captured
          : { path: nextPath, value: memoryRef.current[nextPath] || 0 };
      nextTargetRef.current = null;
    }

    // 用切换时锁定的目标，避免路由提交触发的归零 scroll 事件把记忆值改掉。
    const target = Math.max(
      0,
      targetRef.current?.path === nextPath
        ? targetRef.current.value
        : memoryRef.current[nextPath] || 0
    );
    const start = Math.max(0, target - 90);

    const applyStart = () => {
      const el = document.getElementById("scroll-root");
      if (el && el.scrollHeight > el.clientHeight) el.scrollTop = start;
      else window.scrollTo({ top: start, behavior: "auto" });
    };

    const scrollToTarget = (behavior: ScrollBehavior) => {
      const el = document.getElementById("scroll-root");
      if (el && el.scrollHeight > el.clientHeight) el.scrollTo({ top: target, behavior });
      else window.scrollTo({ top: target, behavior });
    };

    const animateToTarget = () => {
      applyStart();
      requestAnimationFrame(() => scrollToTarget("smooth"));
    };

    // Next/浏览器可能在路由提交后再次把页面滚回顶部，延迟 120ms 再定位，
    // 保证先到目标位置附近，再自然下滑到记忆位置。
    applyStart();
    const startTimer = window.setTimeout(animateToTarget, 120);
    const settleTimer = window.setTimeout(() => {
      const el = document.getElementById("scroll-root");
      const current = el && el.scrollHeight > el.clientHeight ? el.scrollTop : window.scrollY;
      if (Math.abs(current - target) > 4) scrollToTarget("auto");
    }, 700);

    // 前进导航时 Next 可能在内容加载后再次归零滚动位置，需要再补一次。
    const retryTimer = window.setTimeout(() => {
      const el = document.getElementById("scroll-root");
      const current = el && el.scrollHeight > el.clientHeight ? el.scrollTop : window.scrollY;
      if (target > 0 && Math.abs(current - target) > 20) {
        applyStart();
        requestAnimationFrame(() => scrollToTarget("smooth"));
      }
    }, 1200);

    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(settleTimer);
      window.clearTimeout(retryTimer);
    };
  }, [pathname]);

  return null;
}
