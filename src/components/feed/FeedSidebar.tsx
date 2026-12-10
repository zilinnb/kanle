"use client";

import { usePathname } from "next/navigation";
import SidebarMode from "@/components/SidebarMode";
import type { User } from "@/lib/mock-data";

export default function FeedSidebar({ owner }: { owner: User }) {
  const pathname = usePathname();
  return (
    <SidebarMode
      owner={owner}
      withArticleList={!pathname?.startsWith("/archives")}
    />
  );
}
