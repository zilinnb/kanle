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

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (!loaded || !siteName) return;
    if (pathname === "/" || pathname === "/archives") {
      document.title = siteName;
    }
  }, [loaded, siteName, pathname]);

  return null;
}
