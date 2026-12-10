import AdminNotifications from "@/components/AdminNotifications";
import PostList from "@/components/PostList";
import { getApiUrl } from "@/lib/api-fetch";

export const revalidate = 30;

const API_URL = getApiUrl();
const PAGE_SIZE = 10;

async function getPosts() {
  try {
    const res = await fetch(
      `${API_URL}/posts?page=1&limit=${PAGE_SIZE}&feed=1`,
      { next: { revalidate: 30 } }
    );
    if (!res.ok) return { data: [], hasMore: false };
    const json = await res.json();
    return { data: json.data || [], hasMore: json.pagination?.hasMore ?? false };
  } catch {
    return { data: [], hasMore: false };
  }
}

export default async function Home() {
  const postsData = await getPosts();

  return (
    <>
      <div className="md:hidden">
        <AdminNotifications />
      </div>

      <PostList
        initialPosts={postsData.data}
        initialHasMore={postsData.hasMore}
        initialPage={1}
      />

    </>
  );
}
