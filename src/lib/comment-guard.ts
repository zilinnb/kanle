"use client";

import { useCallback, useEffect, useRef } from "react";
import { getApiUrl } from "./api-fetch";

interface CommentChallenge {
  nonce: string;
  ts: number;
  sig: string;
}

/**
 * 评论行为守卫：
 * 页面停留时间、视口尺寸、键盘/点击/滚动次数一起提交。
 * 服务端不通过错误码暴露检测结果，失败时静默丢弃。
 */
export function useCommentGuard() {
  const challengeRef = useRef<CommentChallenge | null>(null);
  const issuedAtRef = useRef(0);
  const startAtRef = useRef(Date.now());
  const statsRef = useRef({ keys: 0, clicks: 0, scrolls: 0 });

  const refreshChallenge = useCallback(async () => {
    try {
      const res = await fetch(`${getApiUrl()}/posts/comments/challenge`, {
        cache: "no-store",
        credentials: "include",
      });
      if (!res.ok) return;
      const data = (await res.json()) as CommentChallenge;
      if (data?.nonce && data?.sig) {
        challengeRef.current = data;
        issuedAtRef.current = Date.now();
      }
    } catch {
      // 网络失败时仍提交行为指标，服务端会按可疑处理
    }
  }, []);

  useEffect(() => {
    startAtRef.current = Date.now();
    void refreshChallenge();

    const onKey = () => {
      statsRef.current.keys += 1;
    };
    const onClick = () => {
      statsRef.current.clicks += 1;
    };
    const onScroll = () => {
      statsRef.current.scrolls += 1;
    };

    window.addEventListener("keydown", onKey, { passive: true });
    window.addEventListener("pointerdown", onClick, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onClick);
      window.removeEventListener("scroll", onScroll);
    };
  }, [refreshChallenge]);

  const getPayload = useCallback(async () => {
    // challenge 15 分钟过期；提交前刷新，避免用户长时间停留后失效
    if (!challengeRef.current || Date.now() - issuedAtRef.current > 5 * 60 * 1000) {
      await refreshChallenge();
    }
    const challenge = challengeRef.current;
    return {
      commentGuard: {
        nonce: challenge?.nonce,
        ts: challenge?.ts,
        sig: challenge?.sig,
        elapsedMs: Date.now() - startAtRef.current,
        width: typeof window !== "undefined" ? window.innerWidth : 0,
        height: typeof window !== "undefined" ? window.innerHeight : 0,
        keys: statsRef.current.keys,
        clicks: statsRef.current.clicks,
        scrolls: statsRef.current.scrolls,
        webdriver: typeof navigator !== "undefined" && navigator.webdriver === true,
      },
    };
  }, [refreshChallenge]);

  return { getPayload, refreshChallenge };
}
