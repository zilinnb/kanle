"use client";

import { usePathname } from "next/navigation";
import TopBar from "@/components/TopBar";
import ProfileTopBar from "@/components/profile/ProfileTopBar";

export default function FeedTopBar({ coverHeight = 300 }: { coverHeight?: number }) {
  const pathname = usePathname();
  if (pathname?.startsWith("/archives")) {
    return <ProfileTopBar coverHeight={coverHeight} />;
  }
  return <TopBar coverHeight={coverHeight} />;
}
