"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** 只给封面以下的页面内容做切换动画。封面、顶栏在 layout 中不会重建。 */
export default function FeedPageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="page-content-transition">
      {children}
    </div>
  );
}
