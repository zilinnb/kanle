"use client";

import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import {
  acquireMediaAudioFocus,
  releaseMediaAudioFocus,
  subscribeMusicStarted,
} from "@/lib/media-audio-focus";
import { getVideoPlaybackUrl, useSiteSettings } from "@/lib/site-settings-store";

interface CustomVideoPlayerProps {
  src: string;
  poster?: string;
  autoPlay?: boolean;
  muted?: boolean;
  onError?: () => void;
  onLoaded?: () => void;
  onStalled?: () => void;
  /** 单击视频时的预览回调（用于动态卡片打开大屏播放） */
  onPreview?: () => void;
  /** true 时单击打开预览，而不是切换播放/暂停 */
  previewOnClick?: boolean;
  /** 是否显示进度条、暂停、音量等播放器控件（首页动态传 false） */
  controls?: boolean;
  /** 外部已知的视频宽高比（宽/高），不传则由视频元数据自动决定 */
  aspectRatio?: number;
  /** 视频元数据加载后回传真实宽高比 */
  onAspectRatio?: (ratio: number) => void;
  className?: string;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  if (h > 0) return `${String(h).padStart(2, "0")}:${mm}:${ss}`;
  return `${mm}:${ss}`;
}

export default function CustomVideoPlayer({
  src,
  poster,
  autoPlay = true,
  muted: mutedProp = false,
  onError,
  onStalled,
  onLoaded,
  onPreview,
  previewOnClick = false,
  controls = true,
  aspectRatio,
  onAspectRatio,
  className = "",
}: CustomVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const focusOwnerRef = useRef({});
  const progressRef = useRef<HTMLDivElement>(null);
  const videoProxyMode = useSiteSettings((s) => s.videoProxyMode);
  const videoProxyUrl = useSiteSettings((s) => s.videoProxyUrl);
  const playbackSrc = useMemo(
    () => getVideoPlaybackUrl(src, videoProxyMode, videoProxyUrl),
    [src, videoProxyMode, videoProxyUrl]
  );
  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastClickRef = useRef<number>(0);
  const seekingRef = useRef(false);
  // 拖动进度条后的 6 秒内，即使短暂缓冲也不要误判为“链接失效”去重新解析。
  const seekGuardUntilRef = useRef(0);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(mutedProp);
  const [fullscreen, setFullscreen] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [seeking, setSeeking] = useState(false);
  const [hoverProgress, setHoverProgress] = useState<number | null>(null);
  const [isTouch, setIsTouch] = useState(false);
  const [showVolumeSlider, setShowVolumeSlider] = useState(false);
  const [ready, setReady] = useState(false);
  const stalledFiredRef = useRef(false);

  // ── 触摸设备检测 ──
  useEffect(() => {
    setIsTouch(
      typeof navigator !== "undefined" &&
        (navigator.maxTouchPoints > 0 || "ontouchstart" in window)
    );
  }, []);

  // 视频有声播放时占用音频焦点，暂停背景音乐；静音/暂停后释放。
  useEffect(() => {
    const owner = focusOwnerRef.current;
    if (playing && !muted && volume > 0) {
      acquireMediaAudioFocus(owner);
    } else {
      releaseMediaAudioFocus(owner);
    }
    return () => releaseMediaAudioFocus(owner);
  }, [playing, muted, volume]);

  // 音乐开始播放时，当前视频自动静音，避免两路声音同时响。
  useEffect(
    () =>
      subscribeMusicStarted(() => {
        const video = videoRef.current;
        if (video) video.muted = true;
        setMuted(true);
      }),
    []
  );

  // 切换视频地址时重置就绪状态，重新显示加载层，避免短暂显示上一个视频的帧/黑屏。
  useEffect(() => {
    setReady(false);
    setPlaying(false);
    setBuffering(false);
    setCurrentTime(0);
    setDuration(0);
    setBuffered(0);
  }, [src]);

  // ── 全屏状态监听 ──
  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, []);

  // ── 控件自动隐藏 ──
  const showControls = useCallback(() => {
    setControlsVisible(true);
    if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = setTimeout(() => {
      // 仅在播放中且非拖拽时隐藏
      if (videoRef.current && !videoRef.current.paused && !seekingRef.current) {
        setControlsVisible(false);
      }
    }, 3000);
  }, []);

  const hideControlsImmediately = useCallback(() => {
    if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    if (videoRef.current && !videoRef.current.paused && !seekingRef.current) {
      setControlsVisible(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    };
  }, []);

  // ── 播放/暂停 ──
  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      setBuffering(true);
      v.play().catch(() => setBuffering(false));
    } else {
      v.pause();
    }
  }, []);

  // ── 全屏 ──
  const enterFullscreen = useCallback(async () => {
    const el = containerRef.current;
    const v = videoRef.current;
    if (!el) return;
    // iOS Safari：video 元素原生全屏（系统接管控件）
    if (v && "webkitEnterFullscreen" in v && typeof (v as any).webkitEnterFullscreen === "function") {
      try {
        (v as any).webkitEnterFullscreen();
        return;
      } catch {
        // 回退到容器全屏
      }
    }
    try {
      if (el.requestFullscreen) await el.requestFullscreen();
      else if ((el as any).webkitRequestFullscreen) (el as any).webkitRequestFullscreen();
      else if ((el as any).mozRequestFullScreen) (el as any).mozRequestFullScreen();
      else if ((el as any).msRequestFullscreen) (el as any).msRequestFullscreen();
    } catch {
      // 全屏失败：忽略
    }
  }, []);

  const exitFullscreen = useCallback(async () => {
    try {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if ((document as any).webkitExitFullscreen) (document as any).webkitExitFullscreen();
      else if ((document as any).mozCancelFullScreen) (document as any).mozCancelFullScreen();
      else if ((document as any).msExitFullscreen) (document as any).msExitFullscreen();
    } catch {
      // 忽略
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (fullscreen) exitFullscreen();
    else enterFullscreen();
  }, [fullscreen, enterFullscreen, exitFullscreen]);

  // ── 视频区域单击/双击 ──
  const handleVideoClick = useCallback(() => {
    // 首页动态：完全不显示播放器控件，单击直接打开预览。
    if (!controls) {
      if (previewOnClick && onPreview) onPreview();
      return;
    }
    const now = Date.now();
    const diff = now - lastClickRef.current;
    if (diff < 300 && diff > 0) {
      // 双击：桌面全屏，移动端忽略
      lastClickRef.current = 0;
      if (!isTouch) toggleFullscreen();
      return;
    }
    lastClickRef.current = now;
    // 延迟 250ms 判断是否双击
    setTimeout(() => {
      if (lastClickRef.current === now) {
        if (previewOnClick && onPreview) {
          onPreview();
        } else {
          togglePlay();
        }
        lastClickRef.current = 0;
      }
    }, 250);
  }, [controls, isTouch, toggleFullscreen, togglePlay, previewOnClick, onPreview]);

  // ── 进度条拖拽（Pointer Events）──
  const getTimeFromPointer = useCallback((clientX: number): number => {
    const bar = progressRef.current;
    const v = videoRef.current;
    if (!bar || !v || !duration) return 0;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
    return ratio * duration;
  }, [duration]);

  const wasPlayingBeforeSeekRef = useRef(false);

  const handleProgressPointerDown = useCallback((e: React.PointerEvent) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    seekingRef.current = true;
    seekGuardUntilRef.current = Date.now() + 6000;
    setSeeking(true);
    const v = videoRef.current;
    if (v) {
      // 拖动期间先暂停，避免播放头一边前进一边被拖动，松手后按目标位置继续。
      wasPlayingBeforeSeekRef.current = !v.paused;
      v.pause();
    }
    const t = getTimeFromPointer(e.clientX);
    if (v) v.currentTime = t;
    setCurrentTime(t);
  }, [getTimeFromPointer]);

  const handleProgressPointerMove = useCallback((e: React.PointerEvent) => {
    // 悬停预览（非拖拽）
    if (!seekingRef.current) {
      const bar = progressRef.current;
      if (!bar) return;
      const rect = bar.getBoundingClientRect();
      const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
      setHoverProgress(ratio);
      return;
    }
    const t = getTimeFromPointer(e.clientX);
    if (videoRef.current) videoRef.current.currentTime = t;
    setCurrentTime(t);
  }, [getTimeFromPointer]);

  const handleProgressPointerUp = useCallback((e: React.PointerEvent) => {
    e.stopPropagation();
    try {
      (e.target as Element).releasePointerCapture(e.pointerId);
    } catch {
      // 忽略
    }
    const v = videoRef.current;
    if (v) {
      // 只接受落在进度条范围内的最终坐标；pointerup 在条外/坐标为 0 时沿用拖动中的位置，
      // 否则会把视频错误地 seek 回 0。
      const rect = progressRef.current?.getBoundingClientRect();
      const inside =
        rect &&
        e.clientX >= rect.left - 2 &&
        e.clientX <= rect.right + 2;
      const finalTime = inside ? getTimeFromPointer(e.clientX) : v.currentTime;
      v.currentTime = Math.min(Math.max(finalTime, 0), v.duration || finalTime);
      setCurrentTime(v.currentTime);
      seekGuardUntilRef.current = Date.now() + 6000;
      if (wasPlayingBeforeSeekRef.current) {
        v.play().catch(() => setPlaying(false));
      }
    }
    seekingRef.current = false;
    wasPlayingBeforeSeekRef.current = false;
    setSeeking(false);
    setHoverProgress(null);
    showControls();
  }, [getTimeFromPointer, showControls]);

  const handleProgressPointerLeave = useCallback(() => {
    if (!seekingRef.current) setHoverProgress(null);
  }, []);

  // ── 跳转 ±10 秒 ──
  const seekBy = useCallback((delta: number) => {
    const v = videoRef.current;
    if (!v || !duration) return;
    v.currentTime = Math.min(Math.max(v.currentTime + delta, 0), duration);
    seekGuardUntilRef.current = Date.now() + 6000;
    showControls();
  }, [duration, showControls]);

  // ── 音量 ──
  const handleVolumePointerDown = useCallback((e: React.PointerEvent) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
  }, []);

  const handleVolumePointerMove = useCallback((e: React.PointerEvent) => {
    if (e.buttons !== 1) return; // 仅左键按下时
    const bar = e.currentTarget as Element;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    const v = videoRef.current;
    if (v) {
      v.volume = ratio;
      v.muted = ratio === 0;
      setVolume(ratio);
      setMuted(ratio === 0);
    }
  }, []);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  }, []);

  // ── 键盘控制 ──
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    switch (e.key) {
      case " ":
      case "k":
        e.preventDefault();
        togglePlay();
        break;
      case "ArrowLeft":
        e.preventDefault();
        seekBy(-5);
        break;
      case "ArrowRight":
        e.preventDefault();
        seekBy(5);
        break;
      case "f":
        e.preventDefault();
        toggleFullscreen();
        break;
      case "m":
        e.preventDefault();
        toggleMute();
        break;
    }
    showControls();
  }, [togglePlay, seekBy, toggleFullscreen, toggleMute, showControls]);

  // ── 视频事件 ──
  const onLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    setDuration(v.duration || 0);
    if (v.videoWidth > 0 && v.videoHeight > 0) {
      onAspectRatio?.(v.videoWidth / v.videoHeight);
    }
    setVolume(v.volume);
    setMuted(v.muted);
    setReady(true);
    onLoaded?.();
  };

  const onTimeUpdate = () => {
    if (seekingRef.current) return;
    const v = videoRef.current;
    if (!v) return;
    setCurrentTime(v.currentTime);
  };

  const onProgress = () => {
    const v = videoRef.current;
    if (!v || !v.buffered.length) return;
    setBuffered(v.buffered.end(v.buffered.length - 1));
  };

  const handleVideoError = () => {
    setBuffering(false);
    onError?.();
  };

  // 先把 referrerpolicy 设好，再给 video.src 赋值。
  // 直接写在 JSX 的 src 后面会让浏览器先用 kanle.net 作为 Referer 发请求，
  // 抖音 CDN 会直接 403，之后再改 referrerpolicy 已经来不及。
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.setAttribute("referrerpolicy", "no-referrer");
    if (!playbackSrc) {
      video.removeAttribute("src");
      video.load();
      return;
    }
    video.src = playbackSrc;
    video.load();
  }, [playbackSrc]);

  // 长时间没有画面/一直缓冲时通知外部重新解析（8 秒）。
  useEffect(() => {
    if (ready && !buffering) {
      stalledFiredRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      // 正在拖动，或刚拖动完仍在缓冲：这是 seek 的正常等待，不是坏链，不触发重新解析。
      if (seekingRef.current || Date.now() < seekGuardUntilRef.current) return;
      if (!stalledFiredRef.current) {
        stalledFiredRef.current = true;
        onStalled?.();
      }
    }, 8000);
    return () => clearTimeout(timer);
  }, [ready, buffering, playbackSrc, onStalled]);

  // ── 播放进度比例（用于渲染）──
  const playedRatio = useMemo(() => {
    if (!duration) return 0;
    return Math.min(currentTime / duration, 1);
  }, [currentTime, duration]);

  const bufferedRatio = useMemo(() => {
    if (!duration) return 0;
    return Math.min(buffered / duration, 1);
  }, [buffered, duration]);

  const VolumeIcon = muted || volume === 0 ? VolumeX : Volume2;

  return (
    <div
      ref={containerRef}
      className={`relative w-full bg-black overflow-hidden select-none group ${className}`}
      style={{
        aspectRatio: aspectRatio ? String(aspectRatio) : "16 / 9",
        touchAction: "pan-y",
        WebkitTouchCallout: "none",
        WebkitUserSelect: "none",
        userSelect: "none",
      }}
      onMouseMove={controls ? showControls : undefined}
      onMouseLeave={controls ? hideControlsImmediately : undefined}
      onKeyDown={controls ? handleKeyDown : undefined}
      tabIndex={controls ? 0 : -1}
    >
      {/* 视频元素 */}
      <video
        ref={videoRef}
        poster={poster}
        autoPlay={autoPlay}
        muted={muted}
        loop
        playsInline
        preload="auto"
        onLoadedMetadata={onLoadedMetadata}
        onTimeUpdate={onTimeUpdate}
        onProgress={onProgress}
        onPlay={() => {
          setPlaying(true);
          setBuffering(false);
          showControls();
        }}
        onPause={() => {
          setPlaying(false);
          setControlsVisible(true);
          if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
        }}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => {
          setBuffering(false);
          onLoaded?.();
        }}
        onCanPlay={() => {
          setBuffering(false);
          onLoaded?.();
        }}
        onEnded={() => {
          if (seekingRef.current) return;
          const v = videoRef.current;
          if (v) {
            v.currentTime = 0;
            v.play().catch(() => setPlaying(false));
          }
        }}
        onError={handleVideoError}
        onClick={handleVideoClick}
        className="absolute inset-0 h-full w-full object-contain bg-black"
        style={{ outline: "none" }}
      />

      {/* 加载/缓冲：从画面中心缓慢扩散的微弱涟漪，不显示圆点、进度条或文字 */}
      <div
        className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-700 ${
          !ready || buffering ? "kanle-video-breathe" : "opacity-0"
        }`}
      />

      {/* 中央播放按钮（暂停时） */}
      {controls && !playing && !buffering && ready && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            // 动态卡片：点击中央播放按钮也进入预览；普通播放器仍为播放/暂停。
            if (previewOnClick && onPreview) {
              onPreview();
            } else {
              togglePlay();
            }
          }}
          className="absolute inset-0 flex items-center justify-center"
          aria-label="播放"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-black/50 backdrop-blur-sm ring-1 ring-white/30 transition-transform hover:scale-110">
            <Play className="h-6 w-6 fill-white text-white ml-0.5" />
          </div>
        </button>
      )}

      {/* 控件栏 */}
      {controls && (
      <div
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent pt-8 pb-2 px-2 sm:px-3 transition-opacity duration-300 ${
          controlsVisible ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 进度条 */}
        <div
          ref={progressRef}
          className="group/progress relative h-4 flex items-center cursor-pointer"
          onPointerDown={handleProgressPointerDown}
          onPointerMove={handleProgressPointerMove}
          onPointerUp={handleProgressPointerUp}
          onPointerLeave={handleProgressPointerLeave}
        >
          {/* 悬停时间提示 */}
          {hoverProgress !== null && (
            <div
              className="absolute -top-7 pointer-events-none rounded bg-black/80 px-1.5 py-0.5 text-[10px] text-white"
              style={{ left: `calc(${hoverProgress * 100}% - 18px)` }}
            >
              {formatTime(hoverProgress * duration)}
            </div>
          )}
          {/* 轨道 */}
          <div className="relative h-1 w-full rounded-full bg-white/25 transition-all group-hover/progress:h-1.5">
            {/* 缓冲 */}
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-white/35"
              style={{ width: `${bufferedRatio * 100}%` }}
            />
            {/* 已播放 */}
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-[#00a1d6]"
              style={{ width: `${playedRatio * 100}%` }}
            />
            {/* 手柄 */}
            <div
              className={`absolute top-1/2 h-3 w-3 -translate-y-1/2 -translate-x-1/2 rounded-full bg-white shadow transition-opacity ${
                seeking || hoverProgress !== null ? "opacity-100" : "opacity-0 group-hover/progress:opacity-100"
              }`}
              style={{ left: `${playedRatio * 100}%` }}
            />
          </div>
        </div>

        {/* 控制按钮 */}
        <div className="mt-1 flex items-center gap-2 text-white">
          {/* 播放/暂停 */}
          <button
            type="button"
            onClick={togglePlay}
            className="flex h-7 w-7 items-center justify-center rounded transition-colors hover:text-white/80"
            aria-label={playing ? "暂停" : "播放"}
          >
            {playing ? <Pause className="h-4 w-4 fill-white" /> : <Play className="h-4 w-4 fill-white" />}
          </button>

          {/* 后退 5s（移动端隐藏） */}
          {!isTouch && (
            <button
              type="button"
              onClick={() => seekBy(-5)}
              className="flex h-7 w-7 items-center justify-center rounded transition-colors hover:text-white/80"
              aria-label="后退5秒"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}

          {/* 前进 5s（移动端隐藏） */}
          {!isTouch && (
            <button
              type="button"
              onClick={() => seekBy(5)}
              className="flex h-7 w-7 items-center justify-center rounded transition-colors hover:text-white/80"
              aria-label="前进5秒"
            >
              <RotateCw className="h-4 w-4" />
            </button>
          )}

          {/* 时间 */}
          <span className="text-[11px] tabular-nums text-white/90 whitespace-nowrap">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>

          <div className="flex-1" />

          {/* 音量（桌面） */}
          {!isTouch && (
            <div
              className="flex items-center"
              onMouseEnter={() => setShowVolumeSlider(true)}
              onMouseLeave={() => setShowVolumeSlider(false)}
            >
              <button
                type="button"
                onClick={toggleMute}
                className="flex h-7 w-7 items-center justify-center rounded transition-colors hover:text-white/80"
                aria-label={muted ? "取消静音" : "静音"}
              >
                <VolumeIcon className="h-4 w-4" />
              </button>
              <div
                className={`overflow-hidden transition-all duration-200 ${
                  showVolumeSlider ? "w-16 opacity-100" : "w-0 opacity-0"
                }`}
              >
                <div
                  className="relative h-4 flex items-center cursor-pointer ml-1"
                  onPointerDown={handleVolumePointerDown}
                  onPointerMove={handleVolumePointerMove}
                >
                  <div className="relative h-1 w-full rounded-full bg-white/25">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-white"
                      style={{ width: `${(muted ? 0 : volume) * 100}%` }}
                    />
                    <div
                      className="absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 -translate-x-1/2 rounded-full bg-white"
                      style={{ left: `${(muted ? 0 : volume) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 静音（移动端） */}
          {isTouch && (
            <button
              type="button"
              onClick={toggleMute}
              className="flex h-7 w-7 items-center justify-center rounded transition-colors hover:text-white/80"
              aria-label={muted ? "取消静音" : "静音"}
            >
              <VolumeIcon className="h-4 w-4" />
            </button>
          )}

          {/* 全屏 */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="flex h-7 w-7 items-center justify-center rounded transition-colors hover:text-white/80"
            aria-label={fullscreen ? "退出全屏" : "全屏"}
          >
            {fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          </button>
        </div>
      </div>
      )}

      {/* 极简模式（首页/文章内嵌视频）：桌面端 hover 只显示声音开关 */}
      {!controls && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleMute();
          }}
          aria-label={muted ? "取消静音" : "静音"}
          title={muted ? "打开声音" : "静音"}
          className="absolute bottom-2 right-2 z-20 hidden h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-sm transition-opacity duration-200 hover:bg-black/75 group-hover:opacity-100 md:flex"
        >
          <VolumeIcon className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
