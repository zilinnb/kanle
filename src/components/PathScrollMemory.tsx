"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const STORAGE_KEY = "kanle-path-scroll-memory-v1";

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
 * 文章/动态详情页的滚动位置记忆。
 * 返回后再次进入同一篇内容时，先定位到目标附近，再平滑下滑。
 * 带评论锚点时不恢复，交给评论定位逻辑。
 */
export default function PathScrollMemory() {
  const pathname = usePathname();
  const memoryRef = useRef<Record<string, number>>({});

  useEffect(() => {
    memoryRef.current = readStore();
    if (typeof history !== "undefined" && "scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }

    const getTarget = () => {
      const root = document.getElementById("scroll-root");
      if (root && root.scrollHeight > root.clientHeight) return root;
      return window;
    };

    const readCurrent = () => {
      const target = getTarget();
      return target === window ? window.scrollY : (target as HTMLElement).scrollTop;
    };

    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    const touch = () => {
      memoryRef.current[window.location.pathname] = readCurrent();
    };
    const save = () => {
      touch();
      if (saveTimer === null) {
        saveTimer = setTimeout(() => {
          saveTimer = null;
          writeStore(memoryRef.current);
        }, 160);
      }
    };
    const flush = () => {
      if (saveTimer !== null) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      touch();
      writeStore(memoryRef.current);
    };

    const saveBeforeClick = () => flush();

    const root = document.getElementById("scroll-root");
    root?.addEventListener("scroll", save, { passive: true });
    window.addEventListener("scroll", save, { passive: true });
    window.addEventListener("pagehide", flush);
    document.addEventListener("click", saveBeforeClick, true);
    return () => {
      root?.removeEventListener("scroll", save);
      window.removeEventListener("scroll", save);
      window.removeEventListener("pagehide", flush);
      flush();
      document.removeEventListener("click", saveBeforeClick, true);
    };
  }, []);

  useLayoutEffect(() => {
    if (window.location.hash) return;
    const target = Math.max(0, readStore()[pathname || window.location.pathname] || 0);
    if (target === 0) return;

    const start = Math.max(0, target - 90);
    const applyStart = () => {
      const root = document.getElementById("scroll-root");
      if (root && root.scrollHeight > root.clientHeight) root.scrollTop = start;
      else window.scrollTo({ top: start, behavior: "auto" });
    };
    const scrollToTarget = (behavior: ScrollBehavior) => {
      const root = document.getElementById("scroll-root");
      if (root && root.scrollHeight > root.clientHeight) root.scrollTo({ top: target, behavior });
      else window.scrollTo({ top: target, behavior });
    };

    applyStart();
    const smoothTimer = window.setTimeout(() => {
      applyStart();
      requestAnimationFrame(() => scrollToTarget("smooth"));
    }, 120);
    const settleTimer = window.setTimeout(() => {
      const root = document.getElementById("scroll-root");
      const current = root && root.scrollHeight > root.clientHeight ? root.scrollTop : window.scrollY;
      if (Math.abs(current - target) > 4) scrollToTarget("auto");
    }, 700);
    const retryTimer = window.setTimeout(() => {
      const root = document.getElementById("scroll-root");
      const current = root && root.scrollHeight > root.clientHeight ? root.scrollTop : window.scrollY;
      if (Math.abs(current - target) > 20) {
        applyStart();
        requestAnimationFrame(() => scrollToTarget("smooth"));
      }
    }, 1200);

    return () => {
      window.clearTimeout(smoothTimer);
      window.clearTimeout(settleTimer);
      window.clearTimeout(retryTimer);
    };
  }, [pathname]);

  return null;
}
