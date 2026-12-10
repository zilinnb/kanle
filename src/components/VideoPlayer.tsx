"use client";

import { useState, useCallback, useRef, useMemo, useEffect } from "react";
import { Play } from "lucide-react";
import type { PostVideo } from "@/lib/mock-data";
import { toAbsoluteUrl } from "@/lib/upload";
import { useAutoplayOnVisible } from "@/lib/use-autoplay-on-visible";
import VideoPlayerModal from "./VideoPlayerModal";
import CustomVideoPlayer from "./CustomVideoPlayer";
import { getApiUrl } from "@/lib/api-fetch";
import { unwrapVideoProxy } from "@/lib/video-url";

const API_URL = getApiUrl();

const PLATFORM_LABELS: Record<string, string> = {
  douyin: "抖音",
  kuaishou: "快手",
  xhs: "小红书",
  weibo: "微博",
  bilibili: "B站",
  upload: "上传",
  url: "直链",
};

/** 格式化点赞数 */
function formatLike(n?: number): string | null {
  if (typeof n !== "number" || n <= 0) return null;
  if (n >= 10000) return (n / 10000).toFixed(1) + "万";
  return String(n);
}

/**
 * 视频信息条（平台角标 + 标题 + 作者 + 点赞）
 * 整体可点击跳转到 sourceUrl（新标签打开），无 sourceUrl 时为普通 div
 */
function VideoInfoBar({ video }: { video: PostVideo }) {
  if (!video.title && !video.author && !video.platform) return null;
  const likeText = formatLike(video.like);
  const sourceUrl = video.sourceUrl;
  const href = sourceUrl
    ? (sourceUrl.startsWith("http") ? sourceUrl : `https://${sourceUrl}`)
    : null;

  const content = (
    <>
      {video.avatar && (
        <img
          src={toAbsoluteUrl(video.avatar)}
          alt=""
          className="h-4 w-4 shrink-0 rounded-full object-cover"
        />
      )}
      {video.platform && (
        <span className="shrink-0 rounded bg-wechat-bubble px-1 py-0.5 text-[10px] dark:bg-white/10">
          {PLATFORM_LABELS[video.platform] || video.platform}
        </span>
      )}
      {video.title && <span className="truncate text-wechat-text">{video.title}</span>}
      {video.author && <span className="shrink-0">· {video.author}</span>}
      {likeText && <span className="shrink-0 text-[11px]">♡ {likeText}</span>}
    </>
  );

  if (!href) {
    return (
      <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-wechat-time">
        {content}
      </div>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title="点击查看原视频"
      onClick={(e) => e.stopPropagation()}
      className="video-info-link mt-1.5 flex items-center gap-1.5 text-[12px] text-wechat-time transition-[color,transform,opacity] duration-200 ease-out hover:text-wechat-text"
    >
      {content}
    </a>
  );
}

/**
 * 动态视频渲染组件
 * - B站嵌入（embedCode）→ 16:9 iframe，桌面端加宽至 500px，不自动播放
 * - 解析视频（source=parse）→ 显示封面缩略图 + 播放按钮，点击打开弹窗重新解析播放
 * - 上传/直链 → 内联播放（URL 不过期）
 *
 * 解析视频会维护 local state：Modal 重新解析拿到新数据后通过 onRefreshed 回传，
 * 更新卡片显示（头像/昵称/标题/点赞等），让数据"活起来"而非发布时的静态快照。
 * 同时博主登录时静默回写到后端 Post.video，刷新页面后仍保留最新数据。
 */
interface VideoPlayerProps {
  video: PostVideo;
  /** 动态 ID，用于解析后回写后端持久化最新视频数据 */
  postId?: string;
  /**
   * post：这是动态/文章主视频，重新解析后持久化到 Post.video
   * source：这是文章正文里的嵌入视频，只按 sourceUrl 刷新，不回写 Post.video
   */
  refreshTarget?: "post" | "source";
  /** 首页动态：无播放器控件，静音自动播放，点击打开预览 */
  minimal?: boolean;
  /** 文章正文：视频占满正文宽度，不再用 300/360px 的小卡片 */
  fullWidth?: boolean;
}

export default function VideoPlayer({ video, postId, refreshTarget = "post", minimal = false, fullWidth = false }: VideoPlayerProps) {
  const [modalOpen, setModalOpen] = useState(false);
  // local state：Modal 解析成功后更新，让卡片信息跟着刷新
  const [videoData, setVideoData] = useState<PostVideo>(video);

  // 解析成功后只更新当前视频卡片的本地数据。
  // 不要在这里派发 post-published：那会让 PostList 重置到第一页并 router.refresh()，
  // 用户下滑加载更多时会被反复拉回顶部，造成“横跳/反复刷新”。
  const handleRefreshed = useCallback((fresh: PostVideo) => {
    setVideoData(fresh);
  }, []);

  // ── B站嵌入：iframe（进入视口自动播放，离开暂停）──
  if (video.embedCode) {
    const srcMatch = video.embedCode.match(/src=["']([^"']+)["']/i);
    const src = srcMatch?.[1] || "";
    const isBilibili = /bilibili\.com|player\.bilibili/i.test(src);
    if (!isBilibili) return null;

    return <BilibiliEmbed rawSrc={src} video={video} fullWidth={fullWidth} />;
  }

  // ── 解析视频：尝试内联自动播放，URL 失效则回退到封面+弹窗 ──
  if (videoData.source === "parse") {
    return (
      <>
        <ParsedInlineVideo
          video={videoData}
          postId={postId}
          refreshTarget={refreshTarget}
          paused={modalOpen}
          minimal={minimal}
          fullWidth={fullWidth}
          onOpenModal={() => setModalOpen(true)}
          onRefreshed={handleRefreshed}
        />
        {modalOpen && (
          <VideoPlayerModal
            video={videoData}
            postId={refreshTarget === "post" ? postId : undefined}
            onClose={() => setModalOpen(false)}
            onRefreshed={handleRefreshed}
          />
        )}
      </>
    );
  }

  // ── 上传/直链视频：内联播放（URL 不过期），点击可打开预览 ──
  return (
    <>
      <InlineVideo video={videoData} onPreview={() => setModalOpen(true)} minimal={minimal} fullWidth={fullWidth} />
      {modalOpen && (
        <VideoPlayerModal
          video={videoData}
          postId={postId}
          allowRefresh={false}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
}

/** 上传/直链视频的内联播放器（使用 CustomVideoPlayer 统一体验） */
function InlineVideo({ video, onPreview, minimal, fullWidth = false }: { video: PostVideo; onPreview?: () => void; minimal: boolean; fullWidth?: boolean }) {
  const directUrl = toAbsoluteUrl(video.url || "");
  const cover = video.cover ? toAbsoluteUrl(video.cover) : undefined;
  const containerRef = useRef<HTMLDivElement>(null);
  useAutoplayOnVisible(containerRef);

  const handlePreview = useCallback(() => {
    containerRef.current?.querySelector("video")?.pause();
    onPreview?.();
  }, [onPreview]);

  return (
    <div ref={containerRef} className={`mt-2 ${fullWidth ? "w-full" : "max-w-[300px]"}`}>
      <CustomVideoPlayer
        src={directUrl}
        poster={cover}
        autoPlay={minimal}
        muted={minimal}
        onPreview={handlePreview}
        previewOnClick={!!onPreview}
        controls={!minimal}
        className={minimal ? "rounded-lg cursor-pointer" : "rounded-lg"}
      />
      <VideoInfoBar video={video} />
    </div>
  );
}

/** B 站嵌入：进入视口时加载带 autoplay=1 的 iframe，离开时暂停（重新加载 autoplay=0） */
function BilibiliEmbed({ rawSrc, video, fullWidth = false }: { rawSrc: string; video: PostVideo; fullWidth?: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { visible } = useAutoplayOnVisible(containerRef, { threshold: 0.5 });

  // 进入视口：autoplay=1 + muted=1；离开视口：autoplay=0
  const src = useMemo(() => {
    const base = rawSrc.startsWith("//") ? `https:${rawSrc}` : rawSrc;
    try {
      const url = new URL(base);
      url.searchParams.set("high_quality", "1");
      url.searchParams.set("danmaku", "0");
      url.searchParams.set("autoplay", visible ? "1" : "0");
      url.searchParams.set("muted", visible ? "1" : "0");
      return url.toString();
    } catch {
      return base;
    }
  }, [rawSrc, visible]);

  return (
    <div ref={containerRef} className={`mt-2 ${fullWidth ? "w-full" : "max-w-[340px] md:max-w-[500px]"}`}>
      <div
        className="relative w-full overflow-hidden rounded-lg bg-black"
        style={{ paddingBottom: "56.25%" }}
      >
        {visible && (
          <iframe
            src={src}
            frameBorder="0"
            className="absolute inset-0 h-full w-full"
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          />
        )}
      </div>
      {(video.title || video.author) && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-wechat-time">
          <span className="rounded bg-wechat-bubble px-1 py-0.5 text-[10px] dark:bg-white/10">
            B站
          </span>
          {video.title && <span className="truncate text-wechat-text">{video.title}</span>}
          {video.author && <span className="shrink-0">· {video.author}</span>}
        </div>
      )}
    </div>
  );
}

/**
 * 解析视频：进入视口时用已有 URL 尝试内联自动播放（静音）。
 * 如果 URL 过期加载失败，自动回退到封面缩略图 + 播放按钮，点击打开弹窗重新解析。
 */
interface ParsedInlineVideoProps {
  video: PostVideo;
  postId?: string;
  refreshTarget: "post" | "source";
  paused?: boolean;
  minimal?: boolean;
  fullWidth?: boolean;
  onOpenModal: () => void;
  onRefreshed: (fresh: PostVideo) => void;
}

function ParsedInlineVideo({ video, postId, refreshTarget, paused = false, minimal = false, fullWidth = false, onOpenModal, onRefreshed }: ParsedInlineVideoProps) {
  const rawUrl = unwrapVideoProxy(toAbsoluteUrl(video.url || ""));
  // 解析视频直接使用平台远程直链，不经过本站代理，避免占用服务器带宽。
  // 直链过期时，下面的自动 refresh 会重新解析一次。
  const directUrl = rawUrl;
  const cover = video.cover ? toAbsoluteUrl(video.cover) : undefined;
  const containerRef = useRef<HTMLDivElement>(null);
  const [fallbackToThumbnail, setFallbackToThumbnail] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [coverRatio, setCoverRatio] = useState<number | null>(null);
  const [mediaRatio, setMediaRatio] = useState<number | null>(null);
  const effectiveRatio = mediaRatio || coverRatio || 16 / 9;
  const portrait = effectiveRatio < 1;
  const retriedRef = useRef(false);
  const lastUrlRef = useRef(video.url || "");
  const { visible } = useAutoplayOnVisible(containerRef);

  // 打开预览弹窗时暂停卡片里的视频，关闭后如果仍在视口内再恢复（静音）。
  useEffect(() => {
    const el = containerRef.current?.querySelector("video");
    if (!el) return;
    if (paused) {
      el.pause();
    } else if (visible) {
      el.play().catch(() => {});
    }
  }, [paused, visible]);

  // 重新解析拿到新 URL 后，恢复播放器并允许再试一次。
  useEffect(() => {
    const nextUrl = video.url || "";
    if (nextUrl === lastUrlRef.current) return;
    lastUrlRef.current = nextUrl;
    retriedRef.current = false;
    setLoaded(false);
    setFallbackToThumbnail(false);
    setRefreshing(false);
  }, [video.url]);

  // 只有当前 URL 播放失败时才重新解析；URL 可播放时不会重复请求解析接口。
  const refreshAfterError = useCallback(async () => {
    if (retriedRef.current) {
      setFallbackToThumbnail(true);
      return;
    }
    retriedRef.current = true;
    setRefreshing(true);
    setFallbackToThumbnail(true);
    try {
      let resp: Response | null = null;
      if (postId && refreshTarget === "post") {
        resp = await fetch(`${API_URL}/posts/${postId}/refresh-video?skipCache=1`, {
          method: "POST",
        });
      } else if (video.sourceUrl) {
        resp = await fetch(
          `${API_URL}/video/refresh?sourceUrl=${encodeURIComponent(video.sourceUrl)}&skipCache=1`
        );
      }
      if (!resp) return;
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.url) {
        onRefreshed(data as PostVideo);
        setFallbackToThumbnail(false);
      }
    } catch {
      // 解析失败时保留封面，用户仍可点开弹窗重试
    } finally {
      setRefreshing(false);
    }
  }, [postId, refreshTarget, video.sourceUrl, onRefreshed]);

  // 没有解析出 URL：自动解析一次，而不是显示一块黑屏。
  useEffect(() => {
    if (!directUrl && !retriedRef.current) {
      void refreshAfterError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directUrl]);

  // 已有 URL 但 8 秒内既没有报错也没有加载出元数据：视为失效，自动重新解析一次。
  useEffect(() => {
    if (!directUrl || !visible || loaded || fallbackToThumbnail || refreshing) return;
    const timer = setTimeout(() => {
      if (!retriedRef.current) void refreshAfterError();
    }, 5000);
    return () => clearTimeout(timer);
  }, [directUrl, visible, loaded, fallbackToThumbnail, refreshing, refreshAfterError]);

  if (fallbackToThumbnail || !directUrl) {
    return (
      <div
        ref={containerRef}
        className={`mt-2 ${
          fullWidth
            ? "w-full"
            : portrait
              ? "max-w-[230px] md:max-w-[270px]"
              : "max-w-[300px] md:max-w-[360px]"
        }`}
      >
        <button
          type="button"
          onClick={refreshing ? undefined : onOpenModal}
          disabled={refreshing}
          className="relative block w-full overflow-hidden rounded-lg bg-black select-none"
          style={{ WebkitTouchCallout: "none" }}
        >
          {cover ? (
            <img
              src={cover}
              alt={video.title || "视频封面"}
              className="w-full object-cover"
              style={{ aspectRatio: coverRatio ? String(coverRatio) : "16 / 9" }}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setCoverRatio(img.naturalWidth / img.naturalHeight);
                }
              }}
            />
          ) : (
            <div
              className="flex items-center justify-center bg-black/80"
              style={{ aspectRatio: "16 / 9" }}
            >
              <Play className="h-8 w-8 text-white/50 md:h-10 md:w-10" />
            </div>
          )}
          <div className="absolute inset-0 flex items-center justify-center bg-black/10 transition-colors hover:bg-black/20">
            {refreshing ? (
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="kanle-video-breathe absolute inset-0" />
              </div>
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-black/50 backdrop-blur-sm ring-1 ring-white/20 md:h-14 md:w-14">
                <Play className="h-5 w-5 fill-white text-white ml-0.5 md:h-6 md:w-6" />
              </div>
            )}
          </div>
        </button>
        <VideoInfoBar video={video} />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`mt-2 ${
        fullWidth
          ? "w-full"
          : portrait
            ? "max-w-[230px] md:max-w-[270px]"
            : "max-w-[300px] md:max-w-[360px]"
      }`}
    >
      <CustomVideoPlayer
        src={directUrl}
        poster={cover}
        autoPlay={false}
        muted
        aspectRatio={mediaRatio || undefined}
        onAspectRatio={(ratio) => setMediaRatio(ratio)}
        onLoaded={() => setLoaded(true)}
        onError={refreshAfterError}
        onStalled={refreshAfterError}
        onPreview={onOpenModal}
        previewOnClick
        controls={!minimal}
        className={minimal ? "rounded-lg cursor-pointer" : "rounded-lg"}
      />
      <VideoInfoBar video={video} />
    </div>
  );
}
