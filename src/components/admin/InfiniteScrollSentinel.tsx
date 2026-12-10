"use client";

import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";

interface InfiniteScrollSentinelProps {
  hasMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
  endText?: string;
  className?: string;
}

/**
 * 列表底部探测器：距离底部约 400px 时自动触发下一页/下一批渲染。
 */
export default function InfiniteScrollSentinel({
  hasMore,
  loading,
  onLoadMore,
  endText = "已经到底了",
  className = "",
}: InfiniteScrollSentinelProps) {
  const ref = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef(onLoadMore);
  loadMoreRef.current = onLoadMore;

  useEffect(() => {
    const el = ref.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMoreRef.current();
        }
      },
      { rootMargin: "400px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, onLoadMore]);

  if (!hasMore && !loading) {
    return (
      <div className={`py-5 text-center text-[11px] text-adm-text-tertiary ${className}`}>
        {endText}
      </div>
    );
  }

  return (
    <div ref={ref} className={`flex items-center justify-center py-5 ${className}`}>
      {loading ? (
        <span className="flex items-center gap-2 text-[11px] text-adm-text-tertiary">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          加载中...
        </span>
      ) : (
        <span className="text-[11px] text-adm-text-tertiary">继续下滑加载</span>
      )}
    </div>
  );
}
