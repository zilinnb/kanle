"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface InfinitePage<T> {
  data: T[];
  hasMore: boolean;
  total?: number;
}

/**
 * 服务端分页列表：滚到底部自动加载下一页。
 * 用于文章列表、动态列表这类后端已经支持 page/limit 的接口。
 */
export function useInfiniteFetch<T>(
  loadPage: (page: number) => Promise<InfinitePage<T>>,
  deps: unknown[] = []
) {
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState("");
  const [total, setTotal] = useState(0);

  const loadingRef = useRef(false);
  const hasMoreRef = useRef(true);
  const requestRef = useRef(0);
  const loadPageRef = useRef(loadPage);
  loadPageRef.current = loadPage;

  const load = useCallback(async (nextPage: number, replace: boolean) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    const requestId = ++requestRef.current;
    try {
      const result = await loadPageRef.current(nextPage);
      if (requestId !== requestRef.current) return;
      setItems((prev) => (replace ? result.data : [...prev, ...result.data]));
      setPage(nextPage);
      setHasMore(result.hasMore);
      hasMoreRef.current = result.hasMore;
      if (typeof result.total === "number") setTotal(result.total);
      setError("");
    } catch (err) {
      if (requestId === requestRef.current) {
        setError(err instanceof Error ? err.message : "加载失败");
      }
    } finally {
      if (requestId === requestRef.current) {
        loadingRef.current = false;
        setLoading(false);
        setInitialLoading(false);
      }
    }
  }, []);

  const reload = useCallback(async () => {
    requestRef.current += 1;
    loadingRef.current = false;
    setInitialLoading(true);
    setItems([]);
    setHasMore(true);
    hasMoreRef.current = true;
    await load(1, true);
  }, [load]);

  const loadMore = useCallback(() => {
    if (loadingRef.current || !hasMoreRef.current) return;
    void load(page + 1, false);
  }, [load, page]);

  const removeItem = useCallback((predicate: (item: T) => boolean) => {
    setItems((prev) => prev.filter((item) => !predicate(item)));
  }, []);

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return {
    items,
    setItems,
    page,
    hasMore,
    loading,
    initialLoading,
    error,
    total,
    loadMore,
    reload,
    removeItem,
  };
}

/**
 * 已一次性拿到全部数据的列表：只渲染前 N 条，滚到底部再追加渲染。
 * 用于评论、广告、黑名单、友链、订阅源等目前一次返回全量的接口。
 */
export function useProgressiveList<T>(
  items: T[],
  step = 20,
  resetKey: string | number = ""
) {
  const [visibleCount, setVisibleCount] = useState(step);

  useEffect(() => {
    setVisibleCount(step);
  }, [resetKey, step]);

  const visibleItems = items.slice(0, visibleCount);
  const hasMore = visibleCount < items.length;

  const loadMore = useCallback(() => {
    setVisibleCount((count) => Math.min(count + step, items.length));
  }, [items.length, step, visibleCount]);

  return { visibleItems, hasMore, loadMore };
}
