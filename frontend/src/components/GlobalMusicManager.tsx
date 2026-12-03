"use client";

import { useCallback, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { getGlobalAudio } from "@/lib/global-audio";
import { useMusicPlayer, type LyricLine, type PlaylistTrack } from "@/lib/music-player-store";
import { useSiteSettings } from "@/lib/site-settings-store";
import { notifyMusicStarted } from "@/lib/media-audio-focus";
import { getApiUrl } from "@/lib/api-fetch";

const API_URL = getApiUrl();
const AUDIO_BASE = API_URL.replace("/api", "");

function toAbsolute(url: string): string {
  if (!url || typeof url !== "string") return "";
  return url.startsWith("http") ? url : `${AUDIO_BASE}${url}`;
}

function parseLyric(lrc: string): LyricLine[] | null {
  if (!lrc) return null;
  const lines = lrc.split("\n");
  const parsed: LyricLine[] = [];
  const timeRegex = /\[(\d{2}):(\d{2})\.(\d{2,3})\]/g;
  for (const line of lines) {
    const times: number[] = [];
    let match;
    while ((match = timeRegex.exec(line)) !== null) {
      const min = Number(match[1]);
      const sec = Number(match[2]);
      const msRaw = match[3];
      const ms = msRaw.length === 2 ? Number(msRaw) * 10 : Number(msRaw);
      times.push(min * 60 * 1000 + sec * 1000 + ms);
    }
    if (times.length === 0) continue;
    const text = line.replace(/\[\d{2}:\d{2}\.\d{2,3}\]/g, "").trim();
    for (const timeMs of times) {
      parsed.push({ timeMs, text });
    }
  }
  if (parsed.length === 0) return null;
  parsed.sort((a, b) => a.timeMs - b.timeMs);
  return parsed;
}

async function fetchLyric(
  platform: string,
  id: string,
  extra?: Record<string, any>,
  signal?: AbortSignal
): Promise<string | null> {
  if (!platform || !id) return null;
  const params = new URLSearchParams({ platform, id });
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v != null && v !== "") params.set(k, String(v));
    }
  }
  try {
    const res = await fetch(`${API_URL}/music/lyric?${params.toString()}`, { signal });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.rawLrc || null;
  } catch {
    return null;
  }
}

/**
 * 全局音乐管理器：在 layout.tsx 中挂载，无形组件（返回 null）。
 * 职责：
 * 1. 首次 fetch /api/music → store（只执行一次）
 * 2. 绑定 audio 事件 → store（全局唯一一份）
 * 3. onEnded 切歌逻辑
 * 4. 歌词 fetch（监听 activePostMusic / playlist[currentIndex] 变化）
 */
export default function GlobalMusicManager() {
  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith("/admin") ?? false;
  const initRef = useRef(false);
  const lyricAbortRef = useRef<AbortController | null>(null);
  // 背景歌单里某些平台曲目可能 403/404；记录失败索引并自动跳到下一首可播放曲目。
  const failedTrackIndexesRef = useRef<Set<number>>(new Set());
  const autoplayAttemptedRef = useRef(false);

  // 直接订阅设置，后台切换“进入网站自动播放”后，无需刷新页面也能立即响应。
  const musicAutoplay = useSiteSettings((s) => s.musicAutoplay);
  const musicLoaded = useMusicPlayer((s) => s.musicLoaded);
  const musicUrl = useMusicPlayer((s) => s.musicUrl);
  const activePostMusicForAutoplay = useMusicPlayer((s) => s.activePostMusic);

  const tryAutoplay = useCallback((url: string) => {
    const audio = getGlobalAudio();
    if (!audio || !url) return;
    if (!audio.paused && !audio.ended) return;

    audio.src = url;
    audio.volume = 1;
    audio.muted = false;

    const cleanupUnlock = () => {
      document.removeEventListener("pointerdown", unlock, true);
      document.removeEventListener("touchstart", unlock, true);
      document.removeEventListener("keydown", unlock, true);
    };

    const unlock = () => {
      audio.muted = false;
      const state = useMusicPlayer.getState();
      state.setMuted(false);
      state.setAutoplayMuted(false);
      audio.play().catch(() => {});
      cleanupUnlock();
    };

    const attachUnlock = () => {
      document.addEventListener("pointerdown", unlock, true);
      document.addEventListener("touchstart", unlock, true);
      document.addEventListener("keydown", unlock, true);
    };

    const startMutedFallback = async () => {
      try {
        audio.muted = true;
        await audio.play();
        const st = useMusicPlayer.getState();
        st.setMuted(true);
        st.setAutoplayMuted(true);
        attachUnlock();
      } catch {
        // 静音自动播放也被拦截：等用户第一次交互后再开始播放。
        audio.muted = false;
        const st = useMusicPlayer.getState();
        st.setMuted(false);
        st.setAutoplayMuted(true);
        attachUnlock();
      }
    };

    audio.play().catch(startMutedFallback);
  }, []);

  // 自动播放只由“设置 + 音乐是否加载完成”驱动，不再依赖一次性的 fetch。
  // 后台页面不播放背景音乐；进入后台会暂停，离开后台后可按设置恢复。
  useEffect(() => {
    if (isAdminRoute || activePostMusicForAutoplay) return;
    if (!musicAutoplay) {
      autoplayAttemptedRef.current = false;
      return;
    }
    if (!musicLoaded || !musicUrl) return;
    if (autoplayAttemptedRef.current) return;
    autoplayAttemptedRef.current = true;
    tryAutoplay(musicUrl);
  }, [isAdminRoute, activePostMusicForAutoplay, musicAutoplay, musicLoaded, musicUrl, tryAutoplay]);

  useEffect(() => {
    if (!isAdminRoute) return;
    const audio = getGlobalAudio();
    if (!audio || audio.paused) return;
    audio.pause();
    // 进入后台前音乐是播放状态，允许离开后台后按自动播放设置恢复。
    autoplayAttemptedRef.current = false;
  }, [isAdminRoute]);

  // ===== 1. 首次 fetch /api/music =====
  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;

    // 并行获取音乐数据和站点设置（确保 musicAutoplay 可用）
    Promise.all([
      fetch(`${API_URL}/music`).then((res) => (res.ok ? res.json() : {})),
      useSiteSettings.getState().fetchSettings(),
    ])
      .then(([data]: [{
        mp3url?: string;
        name?: string;
        id?: string;
        lyric?: string;
        playlist?: PlaylistTrack[];
        currentIndex?: number;
      }, void]) => {
        if (!data.mp3url) {
          // 后端未配置音乐：标记已加载（避免顶栏一直显示骨架），停止切歌过渡
          useMusicPlayer.setState({ musicLoaded: true, switching: false });
          return;
        }
        const playlist: PlaylistTrack[] = Array.isArray(data.playlist) && data.playlist.length > 0
          ? data.playlist.map((t) => ({ ...t, mp3url: toAbsolute(t.mp3url) }))
          : [];
        const musicUrl = toAbsolute(data.mp3url);
        useMusicPlayer.getState().initMusic({
          mp3url: musicUrl,
          name: data.name || "",
          id: data.id || "",
          lyric: data.lyric ? parseLyric(data.lyric) : null,
          playlist,
          currentIndex: data.currentIndex || 0,
        });

        // 自动播放交给下面监听 musicAutoplay 的 effect 统一处理。
      })
      .catch(() => {
        // fetch 失败（网络错误/后端不可达）：标记已加载，避免骨架永久占位
        useMusicPlayer.setState({ musicLoaded: true, switching: false });
      });
  }, []);

  // ===== 2. 绑定 audio 事件 → store =====
  useEffect(() => {
    const audio = getGlobalAudio();
    if (!audio) return;

    const onLoadStart = () => {
      const st = useMusicPlayer.getState();
      st.setSwitching(true);
      st.setLoading(true);
      st.setAudioError(false);
    };
    const onCanPlay = () => {
      const st = useMusicPlayer.getState();
      st.setSwitching(false);
      st.setLoading(false);
    };
    const onPlay = () => {
      const st = useMusicPlayer.getState();
      failedTrackIndexesRef.current.clear();
      st.setPlaying(true);
      st.setLoading(false);
      st.setSwitching(false);
      st.setAudioError(false);
      // 音乐开始播放时，让所有有声视频自动静音，避免两路声音叠加。
      notifyMusicStarted();
    };
    const onPause = () => {
      useMusicPlayer.getState().setPlaying(false);
    };
    const onEnded = () => {
      const st = useMusicPlayer.getState();
      // 动态音乐播完：回到歌单模式（不自动播放，但恢复 audio.src 以便用户点播放时放歌单曲目）
      if (st.activePostMusic) {
        st.clear();
        const pl = st.playlist;
        const idx = st.currentIndex;
        if (pl[idx]) {
          st.switchToTrack(idx);
          audio.src = pl[idx].mp3url;
          audio.load();
        }
        st.setPlaying(false);
        return;
      }
      // 歌单模式：自动下一首
      const pl = st.playlist;
      if (pl.length > 0) {
        const next = (st.currentIndex + 1) % pl.length;
        const track = pl[next];
        if (track) {
          st.switchToTrack(next);
          audio.src = track.mp3url;
          audio.play().catch(() => st.setAudioError(true));
        }
      } else {
        st.setPlaying(false);
      }
    };
    const onError = () => {
      const st = useMusicPlayer.getState();
      st.setSwitching(false);
      st.setLoading(false);
      st.setPlaying(false);

      // 背景歌单：某个平台的链接可能 403/404，自动跳到下一个未失败的曲目。
      if (!st.activePostMusic && st.playlist.length > 1) {
        const failed = failedTrackIndexesRef.current;
        failed.add(st.currentIndex);
        if (failed.size < st.playlist.length) {
          let next = st.currentIndex;
          for (let i = 0; i < st.playlist.length; i++) {
            next = (next + 1) % st.playlist.length;
            if (!failed.has(next)) break;
          }
          const track = st.playlist[next];
          if (track) {
            st.switchToTrack(next);
            st.setAudioError(false);
            st.setSwitching(true);
            st.setLoading(true);
            audio.src = track.mp3url;
            audio.load();
            audio.play().catch(() => {
              st.setSwitching(false);
              st.setLoading(false);
              st.setAudioError(true);
            });
            return;
          }
        }
      }

      st.setAudioError(true);
    };
    const onWaiting = () => useMusicPlayer.getState().setLoading(true);
    const onPlaying = () => useMusicPlayer.getState().setLoading(false);
    const onTimeUpdate = () => {
      const st = useMusicPlayer.getState();
      const lc = st.lyric;
      if (!lc || lc.length === 0) {
        if (st.currentLyric !== "") st.setCurrentLyric("");
        if (st.currentLyricIndex !== -1) st.setCurrentLyricIndex(-1);
        return;
      }
      const ms = audio.currentTime * 1000;
      let line = "";
      let idx = -1;
      for (let i = lc.length - 1; i >= 0; i--) {
        if (lc[i].timeMs <= ms) {
          line = lc[i].text;
          idx = i;
          break;
        }
      }
      if (st.currentLyric !== line) st.setCurrentLyric(line);
      if (st.currentLyricIndex !== idx) st.setCurrentLyricIndex(idx);
    };

    audio.addEventListener("loadstart", onLoadStart);
    audio.addEventListener("canplay", onCanPlay);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("timeupdate", onTimeUpdate);
    return () => {
      audio.removeEventListener("loadstart", onLoadStart);
      audio.removeEventListener("canplay", onCanPlay);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("timeupdate", onTimeUpdate);
    };
  }, []);

  // ===== 3. 歌词 fetch：监听 activePostMusic 和 playlist[currentIndex] 变化 =====
  const activePostMusic = useMusicPlayer((s) => s.activePostMusic);
  const playlist = useMusicPlayer((s) => s.playlist);
  const currentIndex = useMusicPlayer((s) => s.currentIndex);

  useEffect(() => {
    // 确定当前需要获取歌词的曲目
    let track: {
      lrc?: string;
      platform?: string;
      musicId?: string;
      neteaseId?: string;
      extra?: Record<string, any>;
      postId?: string;
      id?: string;
      lyric?: string;
    } | null = null;

    if (activePostMusic) {
      track = activePostMusic;
    } else if (playlist.length > 0 && currentIndex >= 0 && playlist[currentIndex]) {
      track = playlist[currentIndex];
    }

    const st = useMusicPlayer.getState();
    st.setLyric(null);
    st.setCurrentLyric("");
    st.setCurrentLyricIndex(-1);

    if (!track) return;

    // 优先用 lrc 字段（上传歌曲/歌单预置歌词），直接解析
    if (track.lrc) {
      st.setLyric(parseLyric(track.lrc));
      return;
    }
    // 歌单模式：track.lyric 是原始 LRC 文本
    if ((track as PlaylistTrack).lyric) {
      st.setLyric(parseLyric((track as PlaylistTrack).lyric));
      return;
    }

    // 异步获取歌词
    const platform = track.platform || "netease";
    const songId = track.musicId || track.neteaseId || track.id;
    const trackPostId = track.postId;
    if (!songId) return;

    if (lyricAbortRef.current) lyricAbortRef.current.abort();
    const ac = new AbortController();
    lyricAbortRef.current = ac;

    fetchLyric(platform, songId, track.extra, ac.signal).then((lrc) => {
      if (!lrc) return;
      const state = useMusicPlayer.getState();
      // 确保仍是同一首曲目才写入
      if (activePostMusic) {
        if (state.activePostMusic?.postId === trackPostId) {
          state.setLyric(parseLyric(lrc));
        }
      } else {
        // 歌单模式：检查索引未变
        if (state.currentIndex === currentIndex && !state.activePostMusic) {
          state.setLyric(parseLyric(lrc));
        }
      }
    });
  }, [activePostMusic, playlist, currentIndex]);

  return null;
}
