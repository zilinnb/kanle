import { notFound } from "next/navigation";
import { Metadata } from "next";
import ProfileTopBar from "@/components/profile/ProfileTopBar";
import SidebarMode from "@/components/SidebarMode";
import ArticleTOC from "@/components/ArticleTOC";
import ArticleAISummary from "@/components/ArticleAISummary";
import FloatingActions from "@/components/FloatingActions";
import Footer from "@/components/Footer";
import DesktopFooter from "@/components/DesktopFooter";
import EditPostModal from "@/components/EditPostModal";
import PathScrollMemory from "@/components/PathScrollMemory";
import ArticleReader from "@/components/article/ArticleReader";
import ProfileFadeIn from "@/components/profile/ProfileFadeIn";
import { owner as fallbackOwner, User, Post } from "@/lib/mock-data";
import { getApiUrl } from "@/lib/api-fetch";
import { getMinimalMode } from "@/lib/get-minimal-mode";

const API_URL = getApiUrl();

export const revalidate = 60;

async function getPost(id: string): Promise<Post | null> {
  try {
    const res = await fetch(`${API_URL}/posts/${id}`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

async function getOwner(): Promise<User> {
  try {
    const res = await fetch(`${API_URL}/users/owner`, { next: { revalidate: 60 } });
    if (!res.ok) return fallbackOwner;
    return await res.json();
  } catch {
    return fallbackOwner;
  }
}

export function generateStaticParams() {
  // 详情页按需 ISR：首次访问生成并缓存，后续命中边缘缓存
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const post = await getPost(id);
  if (!post) return { title: "文章详情" };
  return { title: post.title || "文章详情" };
}

export default async function ArticleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [post, owner] = await Promise.all([getPost(id), getOwner()]);
  if (!post) notFound();

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-wechat-white md:bg-transparent">

      <div className="md:pt-6">
        <div
          id="scroll-root"
          className="md:fixed md:left-[calc(50%-300px)] md:top-6 md:z-10 md:h-[calc(100vh-84px)] md:w-[600px] md:overflow-y-auto md:overflow-x-hidden md:rounded-t-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="w-full bg-wechat-white">
          <ProfileTopBar surfaceColor="white" initialBgAlpha={1} />

          <main className="page-content-transition relative flex min-h-[calc(100vh-3rem)] w-full flex-col bg-wechat-white pb-24 pt-12 md:min-h-[calc(100vh-84px)] md:pb-12">
            <ProfileFadeIn>
              <div className="flex-1">
                <ArticleReader post={post} />
              </div>
              <Footer />
            </ProfileFadeIn>
          </main>
          </div>
        </div>

        {/* 桌面端右侧边栏 — 与首页/archives 一致，固定显示 */}
        <SidebarMode owner={owner} withArticleList={false} />

        {/* 桌面端左侧章节目录 */}
        <ArticleTOC summary={post.aiSummary || ""} />
        <ArticleAISummary summary={post.aiSummary || ""} />
      </div>

      <FloatingActions liftAboveBottomBar />
      <DesktopFooter />
      <EditPostModal />
      <PathScrollMemory />
    </div>
  );
}
