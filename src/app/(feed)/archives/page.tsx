import type { Metadata } from "next";
import ProfileTimeline from "@/components/profile/ProfileTimeline";
import { owner as fallbackOwner, type User } from "@/lib/mock-data";
import { getApiUrl } from "@/lib/api-fetch";

export const revalidate = 30;

const API_URL = getApiUrl();
const PAGE_SIZE = 10;

export async function generateMetadata(): Promise<Metadata> {
  try {
    const res = await fetch(`${API_URL}/users/owner`, { next: { revalidate: 30 } });
    const owner: User = res.ok ? await res.json() : fallbackOwner;
    return { title: `${owner.nickname} 的归档` };
  } catch {
    return { title: "归档" };
  }
}

async function getOwner(): Promise<User> {
  try {
    const res = await fetch(`${API_URL}/users/owner`, { next: { revalidate: 30 } });
    if (!res.ok) return fallbackOwner;
    return await res.json();
  } catch {
    return fallbackOwner;
  }
}

async function getOwnerPosts(ownerId: string) {
  try {
    const res = await fetch(
      `${API_URL}/posts?userId=${ownerId}&page=1&limit=${PAGE_SIZE}`,
      { next: { revalidate: 30 } }
    );
    if (!res.ok) return { data: [], hasMore: false };
    const json = await res.json();
    return { data: json.data || [], hasMore: json.pagination?.hasMore ?? false };
  } catch {
    return { data: [], hasMore: false };
  }
}

export default async function ArchivePage() {
  const owner = await getOwner();
  const postsData = await getOwnerPosts(owner.id);

  return (
    <>
      <ProfileTimeline
        initialPosts={postsData.data}
        initialHasMore={postsData.hasMore}
        initialPage={1}
        ownerId={owner.id}
      />
    </>
  );
}
