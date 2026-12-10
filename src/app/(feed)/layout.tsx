import type { ReactNode } from "react";
import FeedTopBar from "@/components/feed/FeedTopBar";
import FeedCover from "@/components/feed/FeedCover";
import FeedSidebar from "@/components/feed/FeedSidebar";
import FeedPageTransition from "@/components/feed/FeedPageTransition";
import FeedScrollMemory from "@/components/feed/FeedScrollMemory";
import Footer from "@/components/Footer";
import FloatingActions from "@/components/FloatingActions";
import DesktopFooter from "@/components/DesktopFooter";
import EditPostModal from "@/components/EditPostModal";
import { owner as fallbackOwner, type User } from "@/lib/mock-data";
import { getApiUrl } from "@/lib/api-fetch";

export const revalidate = 30;

const API_URL = getApiUrl();

async function getOwner(): Promise<User> {
  try {
    const res = await fetch(`${API_URL}/users/owner`, { next: { revalidate: 30 } });
    if (!res.ok) return fallbackOwner;
    return await res.json();
  } catch {
    return fallbackOwner;
  }
}

async function getSettings() {
  try {
    const res = await fetch(`${API_URL}/settings`, { next: { revalidate: 30 } });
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
      return Array.isArray(value)
        ? value.filter((item): item is string => typeof item === "string")
        : [];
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

  const legacy = parseList(settings?.backgroundImages);
  if (legacy.length > 0) return legacy;
  return [fallback];
}

/**
 * 首页和归档共用同一份封面 DOM。
 * 在这个 layout 内切换页面时，封面、滚动容器、背景装饰都不会卸载。
 */
export default async function FeedLayout({ children }: { children: ReactNode }) {
  const [owner, settings] = await Promise.all([getOwner(), getSettings()]);
  const coverUrls = getCoverList(settings, owner.cover);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-wechat-white md:bg-transparent">
      <FeedScrollMemory />
      <div className="md:pt-6">
        <div
          id="scroll-root"
          className="center-scroll-mask md:fixed md:left-[calc(50%-300px)] md:top-6 md:z-10 md:h-[calc(100vh-48px)] md:w-[600px] md:overflow-y-auto md:rounded-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="md:mx-auto md:w-[600px] md:rounded-2xl md:bg-wechat-white">
            <FeedTopBar coverHeight={300} />
            <div>
              <FeedCover user={owner} coverUrls={coverUrls} />
              <main className="relative w-full bg-wechat-white pb-8 md:pb-12">
                <FeedPageTransition>{children}</FeedPageTransition>
                <Footer />
              </main>
            </div>
          </div>
        </div>

        <FeedSidebar owner={owner} />
      </div>

      <FloatingActions />
      <DesktopFooter />
      <EditPostModal />
    </div>
  );
}
