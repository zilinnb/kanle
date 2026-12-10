"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, ShieldAlert, Trash2 } from "lucide-react";
import { getApiUrl, getToken } from "@/lib/api-fetch";
import type { Comment } from "@/lib/mock-data";

const API_URL = getApiUrl();

/**
 * 管理员在前台看到的待审核评论。
 * 普通访客 / 未登录用户不会请求，也不会看到这条区域。
 */
export default function PendingCommentsBar({
  postId,
  onApproved,
}: {
  postId: string;
  onApproved?: (commentId: string) => void;
}) {
  const [pending, setPending] = useState<Comment[]>([]);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    let cancelled = false;
    fetch(`${API_URL}/posts/${postId}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.comments) ? data.comments : [];
        setPending(list.filter((c: Comment) => c.status === "pending"));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [postId]);

  const approve = useCallback(
    async (commentId: string) => {
      const token = getToken();
      if (!token) return;
      setApprovingId(commentId);
      try {
        const res = await fetch(
          `${API_URL}/posts/${postId}/comments/${commentId}/approve`,
          {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (!res.ok) return;
        setPending((prev) => prev.filter((c) => c.id !== commentId));
        onApproved?.(commentId);
      } finally {
        setApprovingId(null);
      }
    },
    [postId, onApproved]
  );

  const reject = useCallback(
    async (commentId: string) => {
      if (!confirm("拒绝后会直接删除这条评论，并永久封禁该邮箱和 IP，确定吗？")) return;
      const token = getToken();
      if (!token) return;
      setRejectingId(commentId);
      try {
        const res = await fetch(
          `${API_URL}/posts/${postId}/comments/${commentId}/reject`,
          {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (!res.ok) return;
        setPending((prev) => prev.filter((c) => c.id !== commentId));
      } finally {
        setRejectingId(null);
      }
    },
    [postId]
  );

  if (pending.length === 0) return null;

  return (
    <div className="mb-3 rounded-xl border border-amber-200/80 bg-amber-50/80 p-3 dark:border-amber-800/40 dark:bg-amber-950/20">
      <div className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-amber-700 dark:text-amber-300">
        <ShieldAlert className="h-4 w-4" />
        待审核评论 {pending.length} 条
      </div>
      <div className="space-y-2">
        {pending.map((comment) => (
          <div
            key={comment.id}
            className="flex items-start justify-between gap-3 rounded-lg bg-white/70 px-2.5 py-2 dark:bg-black/10"
          >
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-wechat-nickname">
                {comment.author}
              </p>
              <p className="mt-0.5 line-clamp-3 break-words text-[13px] leading-5 text-wechat-text">
                {comment.content}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => reject(comment.id)}
                disabled={!!rejectingId}
                className="flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-[12px] font-medium text-red-500 transition-colors hover:bg-red-50 disabled:opacity-50 dark:border-red-500/30 dark:bg-transparent dark:hover:bg-red-500/10"
              >
                {rejectingId === comment.id ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Trash2 className="h-3 w-3" />
                )}
                拒绝
              </button>
              <button
                type="button"
                onClick={() => approve(comment.id)}
                disabled={approvingId === comment.id}
                className="flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {approvingId === comment.id ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Check className="h-3 w-3" />
                )}
                通过
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
