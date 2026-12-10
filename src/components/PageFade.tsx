"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * AJAX 页面切换时只让内容层轻微淡入。
 * 背景装饰在 layout 中常驻，所以不会被重挂载，也不会重新下雪。
 */
export default function PageFade({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="page-fade-in">
      {children}
    </div>
  );
}
