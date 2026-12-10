"use client";

import Link from "next/link";
import { FileText } from "lucide-react";
import { getImageUrl, useSiteSettings } from "@/lib/site-settings-store";
import LazyImage from "@/components/LazyImage";
import type { ArticleEmbedData } from "../editor/embed-utils";

interface ArticleEmbedCardProps {
  article: ArticleEmbedData;
  className?: string;
}

/**
 * 详情页内嵌文章卡片。
 *
 * 直接复用文章正文链接卡片的 .link-card 结构/样式，
 * 保证与「小予/kanle」这类链接卡片完全一致。
 */
export default function ArticleEmbedCard({ article, className }: ArticleEmbedCardProps) {
  const defaultCover = useSiteSettings((s) => s.defaultCover);
  const url = `/articles/${article.shortId || article.id}`;
  const cover = article.cover || defaultCover;

  return (
    <Link href={url} className={`link-card ${className || ""}`}>
      <span className="link-card-image">
        {cover ? (
          <LazyImage
            src={getImageUrl(cover)}
            alt=""
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />
        ) : (
          <span className="link-card-image-placeholder">
            <FileText className="h-5 w-5" />
          </span>
        )}
      </span>
      <span className="link-card-body">
        <span className="link-card-title">{article.title || "文章"}</span>
        {article.excerpt && <span className="link-card-desc">{article.excerpt}</span>}
      </span>
    </Link>
  );
}
