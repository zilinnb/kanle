import CoverHeader from "@/components/CoverHeader";
import DesktopDecorations from "@/components/DesktopDecorations";
import PostList from "@/components/PostList";
import TopBar from "@/components/TopBar";
import Sidebar from "@/components/Sidebar";
import LegacySidebar from "@/components/LegacySidebar";
import ArticleListSidebar from "@/components/ArticleListSidebar";
import LegacyArticleListSidebar from "@/components/LegacyArticleListSidebar";
import FloatingActions from "@/components/FloatingActions";
import DesktopWheelBridge from "@/components/DesktopWheelBridge";
import Footer from "@/components/Footer";
import DesktopFooter from "@/components/DesktopFooter";
import AdminNotifications from "@/components/AdminNotifications";
import EditPostModal from "@/components/EditPostModal";
import ProfileScrollRestoration from "@/components/profile/ProfileScrollRestoration";
import { owner as fallbackOwner, User } from "@/lib/mock-data";
import { getApiUrl } from "@/lib/api-fetch";

const API_URL = getApiUrl();
const PAGE_SIZE = 10;

// ISR：10 秒重新验证（后端写操作后会触发按需重验证，10秒仅作安全网）
export const dynamic = "force-dynamic";

async function getOwner(): Promise<User> {
  try {
    const res = await fetch(`${API_URL}/users/owner`, { next: { revalidate: 10 } });
    if (!res.ok) return fallbackOwner;
    return await res.json();
  } catch {
    return fallbackOwner;
  }
}

async function getPosts() {
  try {
    const res = await fetch(`${API_URL}/posts?page=1&limit=${PAGE_SIZE}`, { next: { revalidate: 10 } });
    if (!res.ok) return { data: [], hasMore: false };
    const json = await res.json();
    return { data: json.data || [], hasMore: json.pagination?.hasMore ?? false };
  } catch {
    return { data: [], hasMore: false };
  }
}

async function getSettings() {
  try {
    const res = await fetch(`${API_URL}/settings`, { next: { revalidate: 10 } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** 从网站设置中解析背景图轮播列表；为空则回退到用户封面 */
function getCoverList(settings: any, fallback: string): string[] {
  const parseList = (raw: any): string[] => {
    if (!raw) return [];
    try {
      const value = typeof raw === "string" ? JSON.parse(raw) : raw;
      return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
    } catch {
      return [];
    }
  };

  if (settings?.backgroundMode === "fixed") {
    const fixed = String(settings?.backgroundFixed || "").trim();
    if (fixed) return [fixed];
  }

  const random = parseList(settings?.backgroundRandom);
  if (settings?.backgroundMode === "random" && random.length > 0) return random;

  // 旧数据兼容
  const legacy = parseList(settings?.backgroundImages);
  if (legacy.length > 0) return legacy;
  return [fallback];
}

export default async function Home() {
  const [owner, postsData, settings] = await Promise.all([getOwner(), getPosts(), getSettings()]);
  const coverUrls = getCoverList(settings, owner.cover);
  const minimalMode = settings?.minimalMode !== false;

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-wechat-white md:bg-wechat-bg">
      <DesktopDecorations />
      <DesktopWheelBridge />

      <div className="md:pt-6">
        <div
          id="scroll-root"
          className="center-scroll-mask md:fixed md:inset-x-0 md:top-6 md:z-10 md:h-[calc(100vh-48px)] md:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <main className="relative w-full bg-wechat-white pb-8 md:mx-auto md:w-[600px] md:rounded-2xl md:pb-12">
            <TopBar coverHeight={300} />
            <CoverHeader user={owner} avatarHref="/archives" coverUrls={coverUrls} />

            <div className="md:hidden">
              <AdminNotifications />
            </div>

            <PostList
              initialPosts={postsData.data}
              initialHasMore={postsData.hasMore}
              initialPage={1}
            />
            <Footer />
          </main>
        </div>

        {minimalMode ? (
          <>
            <Sidebar owner={owner} />
            <ArticleListSidebar />
          </>
        ) : (
          <>
            <LegacySidebar owner={owner} />
            <LegacyArticleListSidebar />
          </>
        )}
      </div>

      {/* Floating actions: theme toggle + back to top (bottom-right) */}
      <FloatingActions />

      {/* Desktop footer: copyright + beian (fixed bottom-left) */}
      <DesktopFooter />

      {/* Edit post modal (triggered from PostCard ActionMenu for logged-in admin) */}
      <EditPostModal />
      <ProfileScrollRestoration storageKey="home-scroll-y" waitForFadeIn={false} />
    </div>
  );
}
