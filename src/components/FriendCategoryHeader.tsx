"use client";

import { Plus } from "lucide-react";

interface FriendCategoryHeaderProps {
  category: string;
  count: number;
  expanded: boolean;
  onToggle: () => void;
  className?: string;
}

/** 友链分类标题：可折叠，移动端/桌面端共用 */
export default function FriendCategoryHeader({
  category,
  count,
  expanded,
  onToggle,
  className = "",
}: FriendCategoryHeaderProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      className={`group flex w-full min-w-0 items-center gap-1.5 px-1.5 pb-1.5 pt-2.5 text-left ${className}`}
    >
      <Plus
        className={`h-3 w-3 shrink-0 text-wechat-text/80 transition-transform duration-200 ease-out ${
          expanded ? "rotate-0" : "-rotate-45"
        }`}
        strokeWidth={2}
      />
      <span className="truncate text-[11px] font-medium tracking-[0.01em] text-wechat-text/80">
        {category}
      </span>
      <span className="shrink-0 text-[10px] tabular-nums text-wechat-time/60">{count}</span>
      <span className="ml-0.5 h-px min-w-3 flex-1 bg-black/[0.045] dark:bg-white/[0.08]" />
    </button>
  );
}
