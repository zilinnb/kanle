"use client";

import { useEffect } from "react";
import Sidebar from "@/components/Sidebar";
import LegacySidebar from "@/components/LegacySidebar";
import ArticleListSidebar from "@/components/ArticleListSidebar";
import LegacyArticleListSidebar from "@/components/LegacyArticleListSidebar";
import { useSiteSettings } from "@/lib/site-settings-store";
import type { User } from "@/lib/mock-data";

/**
 * 服务端设置可能被 EdgeOne/ISR 缓存，客户端再按最新 settings 切换
 * 简约模式 / 传统侧栏，避免后台关闭简约模式后前台仍然显示小球。
 */
export default function SidebarMode({ owner, withArticleList = true }: { owner: User; withArticleList?: boolean }) {
  const minimalMode = useSiteSettings((s) => s.minimalMode);
  const fetchSettings = useSiteSettings((s) => s.fetchSettings);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  if (minimalMode) {
    return (
      <>
        <Sidebar owner={owner} />
        {withArticleList && <ArticleListSidebar />}
      </>
    );
  }

  return (
    <>
      <LegacySidebar owner={owner} />
      {withArticleList && <LegacyArticleListSidebar />}
    </>
  );
}
