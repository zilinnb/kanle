"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { Volume2, VolumeX } from "lucide-react";
import { User } from "@/lib/mock-data";
import { resolveAvatar } from "@/lib/avatar";
import { getImageUrl, getVideoPlaybackUrl, useSiteSettings } from "@/lib/site-settings-store";
import { getApiUrl } from "@/lib/api-fetch";
import { unwrapVideoProxy } from "@/lib/video-url";
import { isCdnUrl } from "@/lib/upload";
import {
  acquireMediaAudioFocus,
  releaseMediaAudioFocus,
  subscribeMusicStarted,
} from "@/lib/media-audio-focus";

interface CoverHeaderProps {
  user: User;
  avatarHref?: string;
  /** 服务端传过来的背景图列表，客户端随机选一张展示 */
  coverUrls?: string[];
}

const MAX_PARALLAX = 40;

/**
 * 模块级变量：记录当前"页面加载"周期内选中的背景图索引。
 * - 客户端导航（首页↔归档页）时保持，跨页面显示同一张图
 * - 刷新页面时 JS 重新加载，变量重置为 -1，重新随机选一张
 */
let cachedCoverIdx = -1;

function isVideoUrl(url: string): boolean {
  return (
    /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(url) ||
    /\/api\/video\/proxy\?/i.test(url) ||
    /\/api\/proxy\/download\?/i.test(url) ||
    /(mime_type=video|video_mp4|\.m3u8)(\?|#|&|$)/i.test(url) ||
    /(douyinvod|bytecdn|kwaicdn|yximgs)\./i.test(url)
  );
}

export default function CoverHeader({ user, avatarHref, coverUrls }: CoverHeaderProps) {
  const [isDesktop, setIsDesktop] = useState(false);
  const coverRef = useRef<HTMLElement>(null);

  // 所有封面图转为绝对 URL
  const allCovers = (coverUrls && coverUrls.length > 0 ? coverUrls : [user.cover])
    .map(getImageUrl)
    .map(unwrapVideoProxy)
    .filter(Boolean);

  // 客户端跳转时直接复用上一页封面，避免先空白再加载。
  const initialCoverIdx =
    allCovers.length === 0
      ? -1
      : cachedCoverIdx >= 0 && cachedCoverIdx < allCovers.length
        ? cachedCoverIdx
        : 0;
  const [visibleIdx, setVisibleIdx] = useState(initialCoverIdx);
  const [mediaLoaded, setMediaLoaded] = useState(allCovers.length > 0);
  const coverVideoRef = useRef<HTMLVideoElement>(null);
  const coverFocusOwnerRef = useRef({});
  const videoProxyMode = useSiteSettings((s) => s.videoProxyMode);
  const videoProxyUrl = useSiteSettings((s) => s.videoProxyUrl);
  const backgroundVideoSources = useSiteSettings((s) => s.backgroundVideoSources);
  const [refreshedCover, setRefreshedCover] = useState("");
  const coverRetryRef = useRef(false);
  const [videoMuted, setVideoMuted] = useState(true);
  const [coverVideoPlaying, setCoverVideoPlaying] = useState(false);
  const [showSoundControl, setShowSoundControl] = useState(true);
  const soundHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 所有背景转为绝对 URL
  const coverKey = allCovers.join("|");

  useEffect(() => {
    if (allCovers.length === 0) {
      setVisibleIdx(-1);
      return;
    }
    // 同一个页面加载周期内复用 cachedCoverIdx：
    // 首页 ↔ 归档页等客户端跳转时背景不变；刷新页面时重新随机。
    let idx = cachedCoverIdx;
    if (idx < 0 || idx >= allCovers.length) {
      idx = Math.floor(Math.random() * allCovers.length);

      // 多张背景时，尽量避免和上一次刷新选到同一张。
      if (allCovers.length > 1) {
        try {
          const rawPrevious = sessionStorage.getItem("kanle-cover-index");
          const previous = rawPrevious === null ? NaN : Number(rawPrevious);
          if (Number.isInteger(previous) && previous >= 0 && previous < allCovers.length && previous === idx) {
            idx = (idx + 1 + Math.floor(Math.random() * (allCovers.length - 1))) % allCovers.length;
          }
          sessionStorage.setItem("kanle-cover-index", String(idx));
        } catch {
          // sessionStorage 不可用时退回纯随机
        }
      }
    }
    cachedCoverIdx = idx;
    setVisibleIdx(idx);
    setVideoMuted(true);
    setCoverVideoPlaying(false);
  }, [coverKey]);

  const scheduleSoundHide = useCallback(() => {
    if (soundHideTimerRef.current) clearTimeout(soundHideTimerRef.current);
    soundHideTimerRef.current = setTimeout(() => {
      soundHideTimerRef.current = null;
      setShowSoundControl(false);
    }, 3500);
  }, []);

  const revealSoundControl = useCallback(() => {
    setShowSoundControl(true);
    scheduleSoundHide();
  }, [scheduleSoundHide]);

  useEffect(() => {
    const current = visibleIdx >= 0 ? allCovers[visibleIdx] : "";
    if (!current || !isVideoUrl(current)) {
      setShowSoundControl(false);
      return;
    }
    setShowSoundControl(true);
    scheduleSoundHide();
    return () => {
      if (soundHideTimerRef.current) {
        clearTimeout(soundHideTimerRef.current);
        soundHideTimerRef.current = null;
      }
    };
  }, [visibleIdx, coverKey, scheduleSoundHide]);

  // 背景视频有声播放时暂停音乐；静音/暂停后恢复。
  useEffect(() => {
    const owner = coverFocusOwnerRef.current;
    const current = visibleIdx >= 0 ? allCovers[visibleIdx] : "";
    if (current && isVideoUrl(current) && coverVideoPlaying && !videoMuted) {
      acquireMediaAudioFocus(owner);
    } else {
      releaseMediaAudioFocus(owner);
    }
    return () => releaseMediaAudioFocus(owner);
  }, [visibleIdx, coverVideoPlaying, videoMuted, coverKey]);

  // 音乐开始播放时，背景视频自动静音。
  useEffect(
    () =>
      subscribeMusicStarted(() => {
        const video = coverVideoRef.current;
        if (video) video.muted = true;
        setVideoMuted(true);
      }),
    []
  );


  useEffect(() => {
    const checkDesktop = () => setIsDesktop(window.innerWidth >= 768);
    checkDesktop();
    window.addEventListener("resize", checkDesktop);
    return () => window.removeEventListener("resize", checkDesktop);
  }, []);

  useEffect(() => {
    if (!isDesktop) return;
    let rafId: number | null = null;
    const root = document.getElementById("scroll-root");
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (!isDesktop) return;
        // 直接写 DOM transform，避免滚动时 setState 导致整个封面区域每帧重渲染
        const y = Math.max(root?.scrollTop || 0, window.scrollY || 0);
        const parallax = Math.min(y * 0.3, MAX_PARALLAX);
        const container = coverRef.current;
        if (!container) return;
        container.querySelectorAll<HTMLElement>("[data-cover-parallax]").forEach((el) => {
          el.style.transform = `translate3d(0, ${parallax}px, 0) scale(1.25)`;
        });
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    if (root) root.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      if (root) root.removeEventListener("scroll", onScroll);
    };
  }, [isDesktop]);

  const avatarSrc = resolveAvatar(user.avatar, user.email || "", 200);
  const activeCover = visibleIdx >= 0 ? allCovers[visibleIdx] || "" : "";
  const activeIsVideo = isVideoUrl(activeCover);
  const coverSource = backgroundVideoSources[activeCover] || "";
  const playbackCover = getVideoPlaybackUrl(
    refreshedCover || activeCover,
    videoProxyMode,
    videoProxyUrl
  );
  const posterCover = allCovers.find((src) => !isVideoUrl(src)) || "";

  useEffect(() => {
    coverRetryRef.current = false;
    setRefreshedCover("");
  }, [activeCover]);

  // 背景视频 403/过期时，用保存的解析源地址重新解析一次，再套当前代理。
  const handleCoverVideoError = async () => {
    setMediaLoaded(true);
    if (!coverSource || coverRetryRef.current) return;
    coverRetryRef.current = true;
    try {
      const res = await fetch(
        `${getApiUrl()}/video/refresh?sourceUrl=${encodeURIComponent(coverSource)}&skipCache=1`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => null);
      if (res.ok && data?.url) {
        setRefreshedCover(data.url as string);
      }
    } catch {
      // 保留封面，避免黑屏
    }
  };

  const handleCoverSoundToggle = () => {
    revealSoundControl();
    const video = coverVideoRef.current;
    if (!video) return;
    if (videoMuted) {
      video.muted = false;
      video.play().catch(() => {
        video.muted = true;
        setVideoMuted(true);
      });
      setVideoMuted(false);
    } else {
      video.muted = true;
      setVideoMuted(true);
    }
  };

  // 背景视频同样必须先设置 referrerpolicy，再赋值 src，否则首帧请求会带 kanle.net Referer。
  useEffect(() => {
    const video = coverVideoRef.current;
    if (!video || !activeCover || !activeIsVideo) return;
    video.setAttribute("referrerpolicy", "no-referrer");
    video.src = playbackCover;
    video.load();
  }, [activeCover, activeIsVideo, playbackCover]);

  return (
    <header
      ref={coverRef}
      className="w-full"
      data-cover-header
      style={{ viewTransitionName: "profile-cover" } as CSSProperties}
    >
      {/* Cover image container is the positioning boundary */}
      <div className="relative h-[335px] w-full sm:h-[300px] md:h-[340px]">
        {/* Image clipping layer: overflow-hidden only clips the cover image,
            not the avatar that crosses the cover/body boundary. */}
        <div className="absolute inset-0 overflow-hidden bg-wechat-bubble md:rounded-t-2xl">
          {activeCover && (activeIsVideo ? (
            <video
              ref={coverVideoRef}
              data-cover-parallax
              key={activeCover}
              poster={posterCover || undefined}
              autoPlay
              muted={videoMuted}
              draggable={false}
              loop
              playsInline
              preload="auto"
              onLoadedData={() => setMediaLoaded(true)}
              onCanPlay={() => setMediaLoaded(true)}
              onPlay={() => setCoverVideoPlaying(true)}
              onPause={() => setCoverVideoPlaying(false)}
              onError={handleCoverVideoError}
              className={`absolute inset-0 h-full w-full object-cover will-change-transform transition-opacity duration-700 ease-out ${
                "opacity-100"
              }`}
              style={isDesktop ? { transform: "translate3d(0, 0px, 0) scale(1.25)" } : undefined}
            />
          ) : (
            <div
              data-cover-parallax
              className="absolute inset-0 will-change-transform"
              style={isDesktop ? { transform: "translate3d(0, 0px, 0) scale(1.25)" } : undefined}
            >
              <Image
                key={activeCover}
                src={activeCover}
                alt="朋友圈封面"
                draggable={false}
                fill
                priority
                onLoad={() => setMediaLoaded(true)}
                onError={() => setMediaLoaded(true)}
                className="object-cover transition-opacity duration-700 ease-out"
                sizes="(max-width: 768px) 100vw, 600px"
                unoptimized={isCdnUrl(activeCover)}
              />
            </div>
          ))}

          {/* 背景视频加载：全黑呼吸，首帧就绪后缓慢露出 */}
          {activeIsVideo && (
            <div
              className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${
                mediaLoaded ? "opacity-0" : "kanle-video-breathe"
              }`}
            />
          )}

          {/* Bottom gradient for nickname readability */}
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/40 to-transparent pointer-events-none" />

          {activeIsVideo && (
            <>
              <button
                type="button"
                onClick={handleCoverSoundToggle}
                aria-label={videoMuted ? "开启背景视频声音" : "关闭背景视频声音"}
                aria-pressed={!videoMuted}
                className={`absolute bottom-3 left-4 z-20 flex items-center gap-1.5 rounded-full border border-white/25 bg-black/35 px-2.5 py-1.5 text-[11px] font-medium text-white/95 shadow-[0_2px_12px_rgba(0,0,0,0.18)] backdrop-blur-md transition-all duration-500 hover:bg-black/50 hover:shadow-[0_4px_16px_rgba(0,0,0,0.24)] active:scale-95 sm:left-5 md:left-6 ${
                  showSoundControl ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-1 opacity-0"
                }`}
              >
                {videoMuted ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
                <span>{videoMuted ? "静音" : "声音"}</span>
              </button>
              {!showSoundControl && (
                <button
                  type="button"
                  onClick={revealSoundControl}
                  aria-label="显示背景视频声音按钮"
                  className="absolute bottom-3 left-4 z-20 h-9 w-24 rounded-full sm:left-5 md:left-6"
                />
              )}
            </>
          )}
        </div>

        {/* Nickname + avatar row crossing the cover/body boundary like WeChat.
            z-10 keeps the avatar above the bio section that follows. */}
        <div className="absolute bottom-0 left-0 right-0 z-10 mx-auto max-w-[600px] px-4 sm:px-5 md:px-6">
          <div className="flex items-end justify-end gap-3 pb-1">
            {avatarHref ? (
              <Link
                href={avatarHref}
                className="group flex items-end justify-end gap-3 outline-none focus:outline-none focus-visible:outline-none [-webkit-tap-highlight-color:transparent]"
                aria-label={`进入${user.nickname}的归档`}
              >
                <span className="mb-1 text-lg font-medium text-white drop-shadow md:text-xl">
                  {user.nickname}
                </span>
                <div data-cover-avatar className="route-breathe-profile relative h-[56px] w-[56px] shrink-0 translate-y-[42%] overflow-hidden rounded-[5px] sm:h-[60px] sm:w-[60px] md:h-[64px] md:w-[64px]">
                  <Image
                    src={avatarSrc}
                    alt={user.nickname}
                    fill
                    className="object-cover"
                    sizes="88px"
                    unoptimized
                  />
                </div>
              </Link>
            ) : (
              <>
                <span className="mb-1 text-lg font-medium text-white drop-shadow md:text-xl">
                  {user.nickname}
                </span>
                <div data-cover-avatar className="route-breathe-profile relative h-[56px] w-[56px] shrink-0 translate-y-[42%] overflow-hidden rounded-[5px] sm:h-[60px] sm:w-[60px] md:h-[64px] md:w-[64px]">
                  <Image
                    src={avatarSrc}
                    alt={user.nickname}
                    fill
                    className="object-cover"
                    sizes="88px"
                    unoptimized
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bio - sits just below the avatar that extends into the body */}
      <div className="route-breathe-profile mx-auto flex max-w-[600px] justify-end px-4 pb-2 pt-6 text-xs text-wechat-time sm:px-5 sm:pt-7 md:px-6 md:pb-3 md:pt-8">
        <span className="max-w-[80%] truncate text-right">{user.bio}</span>
      </div>
    </header>
  );
}
