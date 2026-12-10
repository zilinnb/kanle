"use client";

import { usePathname } from "next/navigation";
import CoverHeader from "@/components/CoverHeader";
import type { User } from "@/lib/mock-data";

export default function FeedCover({
  user,
  coverUrls,
}: {
  user: User;
  coverUrls: string[];
}) {
  const pathname = usePathname();
  const isArchive = pathname?.startsWith("/archives") ?? false;
  return (
    <CoverHeader
      user={user}
      coverUrls={coverUrls}
      avatarHref={isArchive ? undefined : "/archives"}
    />
  );
}
