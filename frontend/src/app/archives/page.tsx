import type { Metadata } from "next";
import CoverHeader from "@/components/CoverHeader";
import DesktopDecorations from "@/components/DesktopDecorations";
import ProfileTopBar from "@/components/profile/ProfileTopBar";
import SidebarMode from "@/components/SidebarMode";
import LegacySidebar from "@/components/LegacySidebar";
import FloatingActions from "@/components/FloatingActions";
import Footer from "@/components/Footer";
import DesktopFooter from "@/components/DesktopFooter";
import EditPostModal from "@/components/EditPostModal";
import ProfileTimeline from "@/components/profile/ProfileTimeline";
import ProfileFadeIn from "@/components/profile/ProfileFadeIn";
import ProfileScrollRestoration from "@/components/profile/ProfileScrollRestoration";
import { owner as fallbackOwner, User } from "@/lib/mock-data";
import { getApiUrl } from "@/lib/api-fetch";
import { getMinimalMode } from "@/lib/get-minimal-mode";

const API_URL = getApiUrl();
const PAGE_SIZE = 10;

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  try {
    const res = await fetch(`${API_URL}/users/owner?_=${Date.now()}`, { cache: "no-store" });
    const owner: User = res.ok ? await res.json() : fallbackOwner;
    return {
      title: `${owner.nickname} 的归档`,
    };
  } catch {
    return {
      title: "归档",
    };
  }
}

async function getOwner(): Promise<User> {
  try {
    const res = await fetch(`${API_URL}/users/owner?_=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return fallbackOwner;
    return await res.json();
  } catch {
    return fallbackOwner;
  }
}

async function getOwnerPosts(ownerId: string) {
  try {
    const res = await fetch(
      `${API_URL}/posts?userId=${ownerId}&page=1&limit=${PAGE_SIZE}&_=${Date.now()}`,
      { cache: "no-store" }
    );
    if (!res.ok) return { data: [], hasMore: false };
    const json = await res.json();
    return { data: json.data || [], hasMore: json.pagination?.hasMore ?? false };
  } catch {
    return { data: [], hasMore: false };
  }
}

async function getSettings() {
  try {
    const res = await fetch(`${API_URL}/settings?_=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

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

export default async function ProfilePage() {
  const owner = await getOwner();
  const [postsData, settings] = await Promise.all([
    getOwnerPosts(owner.id),
    getSettings(),
    getMinimalMode(),
  ]);
  const coverUrls = getCoverList(settings, owner.cover);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-wechat-white md:bg-wechat-bg">
      <DesktopDecorations />

      <div className="md:pt-6">
        <div
          id="scroll-root"
          className="center-scroll-mask md:fixed md:inset-x-0 md:top-6 md:z-10 md:h-[calc(100vh-48px)] md:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="md:mx-auto md:w-[600px] md:rounded-2xl md:bg-wechat-white">
            <ProfileTopBar coverHeight={300} />
            <main className="relative w-full bg-wechat-white pb-8 md:pb-12">
              <ProfileFadeIn>
                <CoverHeader user={owner} coverUrls={coverUrls} />

                <ProfileTimeline
                  initialPosts={postsData.data}
                  initialHasMore={postsData.hasMore}
                  initialPage={1}
                  ownerId={owner.id}
                />
                <Footer />
              </ProfileFadeIn>
            </main>
          </div>
        </div>

        <SidebarMode owner={owner} withArticleList={false} />
      </div>

      <FloatingActions />
      <DesktopFooter />
      <EditPostModal />
      <ProfileScrollRestoration storageKey="archives-scroll-y" waitForFadeIn={false} />
    </div>
  );
}
