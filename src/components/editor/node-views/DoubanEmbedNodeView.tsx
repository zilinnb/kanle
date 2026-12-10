"use client";

import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import type { PostDouban } from "@/lib/mock-data";
import { decodePayload } from "../embed-utils";
import ArticleDoubanCard from "@/components/article/ArticleDoubanCard";

export default function DoubanEmbedNodeView({
  node,
  deleteNode,
  selected,
}: NodeViewProps) {
  const item = decodePayload<PostDouban>(node.attrs.payload);
  if (!item) return null;

  const stopInteraction = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <NodeViewWrapper
      as="div"
      className={`embed-node-wrapper article-douban-wrapper ${selected ? "is-selected" : ""}`}
    >
      <a
        className="group relative block w-full no-underline"
        contentEditable={false}
        data-drag-handle
        onClick={(e) => e.preventDefault()}
      >
        <ArticleDoubanCard item={item} />
        <span
          className="embed-delete-btn"
          contentEditable={false}
          title="删除"
          onMouseDown={stopInteraction}
          onClick={(e) => {
            stopInteraction(e);
            deleteNode();
          }}
        >
          ×
        </span>
      </a>
    </NodeViewWrapper>
  );
}
