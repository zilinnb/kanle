"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSiteSettings } from "@/lib/site-settings-store";

/** EdgeOne 边缘缓存可能保留旧 metadata，客户端再同步一次站点标题/描述。 */
export default function SiteSettingsSync() {
  const pathname = usePathname();
  const siteName = useSiteSettings((s) => s.siteName);
  const loaded = useSiteSettings((s) => s.loaded);
  const fetchSettings = useSiteSettings((s) => s.fetchSettings);
  const applyCachedDisplay = useSiteSettings((s) => s.applyCachedDisplay);

  useEffect(() => {
    // 先应用 localStorage 缓存的展示型字段（siteName/faviconUrl/cdnProxyUrl），
    // 再发起网络请求拉取最新设置。缓存应用发生在 hydration 之后，属于合法状态
    // 更新，不会触发 React #418 水合不一致；同时避免网络完成前的标题闪烁。
    applyCachedDisplay();
    fetchSettings();
  }, [applyCachedDisplay, fetchSettings]);

  useEffect(() => {
    if (!loaded || !siteName) return;
    if (pathname === "/" || pathname === "/archives") {
      document.title = siteName;
    }
  }, [loaded, siteName, pathname]);

  return null;
}
