"use client";

import { Film, Star } from "lucide-react";
import type { PostDouban } from "@/lib/mock-data";
import { getImageUrl } from "@/lib/site-settings-store";

const STATUS_STYLES: Record<string, string> = {
  collect: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
  do: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400",
  wish: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400",
};

/**
 * 文章正文 / 文章编辑器预览专用影单卡片。
 * 参考文章/链接卡片：固定尺寸小封面 + 标题 + 一行评分/状态 + 一行简介，
 * 使用浅灰背景，保持文章宽度内紧凑、不杂乱。
 */
export default function ArticleDoubanCard({
  item,
  className = "",
}: {
  item: PostDouban;
  className?: string;
}) {
  return (
    <div
      className={`article-douban-card relative flex min-h-20 w-full items-stretch overflow-hidden rounded-xl bg-[#f2f2f2] transition-colors group-hover:bg-[#eaeaea] dark:bg-[#2a2a30] dark:group-hover:bg-[#33333a] ${className}`}
    >
      <svg
        className="absolute right-3 top-3 h-[18px] w-[18px] opacity-80 transition-opacity group-hover:opacity-100"
        viewBox="0 0 1024 1024"
        aria-label="豆瓣"
        role="img"
      >
        <path
          d="M687.8 607.5H339.7c37.4 62.9 71.5 130.3 102.1 202.1h142.1c43.6-68.2 78.2-135.6 103.9-202.1z m41.7-76.7V381.5H302v149.4h427.5z m173.1 356H121.4v-77.1h233.7c-28.6-62.9-58.9-117.3-90.7-163.1l60.1-39H219.2V303h593.6v304.5H702.3l60.1 39.9c-28.4 62.9-57.9 117-88.6 162.2h228.8v77.2z m-17.1-673.3H143.7v-76.2h741.8v76.2z"
          fill="#58CB6A"
        />
      </svg>
      <div className="relative w-[64px] shrink-0 self-stretch overflow-hidden">
        {item.cover ? (
          <img
            src={getImageUrl(item.cover)}
            alt={item.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
            /* 覆盖文章正文全局 img 的 margin / 圆角 / 自动高度，让封面严丝合缝贴住卡片 */
            style={{ margin: 0, height: "100%", width: "100%", borderRadius: 0 }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Film className="h-4 w-4 text-black/30 dark:text-white/30" />
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center overflow-hidden px-3 py-1.5">
        <p className="line-clamp-1 text-[14px] font-medium leading-[18px] text-black/[0.87] dark:text-white/90" style={{ margin: 0 }}>
          {item.title}
        </p>

        <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-1.5">
          {item.rating > 0 && (
            <span className="flex shrink-0 items-center gap-1">
              <span className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`h-3 w-3 ${
                      n <= Math.round(item.rating)
                        ? "fill-amber-400 text-amber-400"
                        : "fill-transparent text-black/15 dark:text-white/20"
                    }`}
                  />
                ))}
              </span>
              <span className="text-[11px] tabular-nums text-black/45 dark:text-white/45">
                {item.rating.toFixed(1)}
              </span>
            </span>
          )}
          {item.statusLabel && (
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium leading-tight ${
                STATUS_STYLES[item.status] ||
                "bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-400"
              }`}
            >
              {item.statusLabel}
            </span>
          )}
        </div>

        {item.intro && (
          <p className="pt-0.5 line-clamp-1 text-[10.5px] leading-[13px] text-black/45 dark:text-white/45" style={{ margin: 0 }}>
            {item.intro}
          </p>
        )}
      </div>
    </div>
  );
}
