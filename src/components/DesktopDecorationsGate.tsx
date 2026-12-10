"use client";

import { usePathname } from "next/navigation";
import DesktopDecorations from "@/components/DesktopDecorations";

/** 后台不需要站点季节背景，前台继续保留。 */
export default function DesktopDecorationsGate() {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return null;
  return <DesktopDecorations />;
}
