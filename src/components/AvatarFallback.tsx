"use client";

import { useEffect } from "react";
import { DEFAULT_AVATAR_URL } from "@/lib/avatar";

/**
 * 头像直连 WeAvatar/Cravatar 后的浏览器端兜底：
 * - WeAvatar 失败且有 kanleFallback → 切 Cravatar
 * - Cravatar 也失败 → 切本站默认头像
 *
 * 用全局 error 捕获，兼容普通 <img> 和 next/image 生成的 img。
 */
export default function AvatarFallback() {
  useEffect(() => {
    const resolveOriginalSrc = (src: string): string => {
      try {
        const url = new URL(src, window.location.href);
        if (url.pathname === "/_next/image") {
          const original = url.searchParams.get("url");
          if (original) return decodeURIComponent(original);
        }
        return src;
      } catch {
        return src;
      }
    };

    const onError = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLImageElement)) return;
      if (target.dataset.avatarFallbackApplied === "default") return;

      // 必须优先读 src：切换失败后会更新 src，而 currentSrc 可能仍停留在上一张
      const original = resolveOriginalSrc(target.src || target.currentSrc || "");
      if (!/^https?:\/\/(?:[^/]+\.)?(?:weavatar|cravatar)\.com\//i.test(original)) return;

      // 已经切到 Cravatar 后再次失败，进入默认头像
      if (target.dataset.avatarFallbackApplied === "provider") {
        target.dataset.avatarFallbackApplied = "default";
        target.src = DEFAULT_AVATAR_URL;
        return;
      }

      const hashIndex = original.indexOf("#");
      if (hashIndex >= 0) {
        const params = new URLSearchParams(original.slice(hashIndex + 1));
        const fallback = params.get("kanleFallback");
        if (fallback) {
          target.dataset.avatarFallbackApplied = "provider";
          target.src = decodeURIComponent(fallback);
          return;
        }
      }

      target.dataset.avatarFallbackApplied = "default";
      target.src = DEFAULT_AVATAR_URL;
    };

    document.addEventListener("error", onError, true);
    return () => document.removeEventListener("error", onError, true);
  }, []);

  return null;
}
