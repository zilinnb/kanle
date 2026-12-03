"use client";

import { useCallback, useEffect, useState } from "react";
import { getCurrentUser } from "@/lib/auth";
import { getApiUrl } from "@/lib/api-fetch";

const API_URL = getApiUrl();

/**
 * 右侧通知按钮的小红点：按后端通知列表 + 本地已读时间计算。
 * AdminNotifications 标记已读时会派发 kanle:notifications-read。
 */
export default function NotificationBadge() {
  const [count, setCount] = useState(0);

  const load = useCallback(async () => {
    const user = getCurrentUser();
    if (!user?.isLoggedIn || !user.token) {
      setCount(0);
      return;
    }
    try {
      const res = await fetch(`${API_URL}/notifications?page=1&limit=20`, {
        headers: { Authorization: `Bearer ${user.token}` },
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const items = Array.isArray(data.data) ? data.data : [];
      const lastRead = Number(localStorage.getItem("notifications_last_read") || 0);
      let readIds: Set<string> = new Set();
      try {
        const raw = localStorage.getItem("notifications_read_ids");
        if (raw) readIds = new Set(JSON.parse(raw) as string[]);
      } catch {
        // ignore
      }
      setCount(
        items.filter(
          (item: { id: string; createdAt: string }) =>
            new Date(item.createdAt).getTime() > lastRead && !readIds.has(item.id)
        ).length
      );
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    load();
    const onRead = () => load();
    const onFocus = () => load();
    window.addEventListener("kanle:notifications-read", onRead);
    window.addEventListener("focus", onFocus);
    const timer = setInterval(load, 60000);
    return () => {
      window.removeEventListener("kanle:notifications-read", onRead);
      window.removeEventListener("focus", onFocus);
      clearInterval(timer);
    };
  }, [load]);

  if (count <= 0) return null;

  return (
    <span
      className="absolute right-[5px] top-[5px] z-10 h-2 w-2 rounded-full bg-red-500 shadow-[0_0_0_2px_var(--wechat-white)]"
      aria-label={`${count} 条未读通知`}
    />
  );
}
