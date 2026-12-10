"use client";

import type { ReactNode } from "react";

/**
 * 页面内容容器。
 * 页面切换的动效统一由 PageFade 的内容平移负责，
 * 这里不再做透明度渐显，避免整块内容先白一下再出现。
 */
export default function ProfileFadeIn({ children }: { children: ReactNode }) {
  return (
    <div id="profile-content" className="flex flex-1 flex-col">
      {children}
    </div>
  );
}
