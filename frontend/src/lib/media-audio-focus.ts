import { getGlobalAudio } from "./global-audio";
import { useMusicPlayer } from "./music-player-store";

/**
 * 全局音频焦点：
 * - 任意视频开始“有声播放”时，暂停正在播放的背景音乐；
 * - 所有有声视频停止/静音后，恢复之前正在播放的音乐；
 * - 用户主动开始播放音乐时，通知所有视频静音，避免两路声音叠加。
 */
const MUSIC_STARTED_EVENT = "kanle:music-started";

const activeVideoOwners = new Set<object>();
let resumeMusicAfterVideo = false;

export function acquireMediaAudioFocus(owner: object): void {
  if (activeVideoOwners.has(owner)) return;

  if (activeVideoOwners.size === 0) {
    const audio = getGlobalAudio();
    if (audio && !audio.paused) {
      resumeMusicAfterVideo = true;
      audio.pause();
    } else {
      resumeMusicAfterVideo = false;
    }
  }
  activeVideoOwners.add(owner);
}

export function releaseMediaAudioFocus(owner: object): void {
  if (!activeVideoOwners.delete(owner)) return;
  if (activeVideoOwners.size > 0 || !resumeMusicAfterVideo) return;

  resumeMusicAfterVideo = false;
  const audio = getGlobalAudio();
  if (audio) {
    audio.play().catch(() => {
      // 浏览器可能要求用户再次交互；保持暂停即可
    });
  }
}

export function notifyMusicStarted(): void {
  // 用户主动播放音乐时，视频监听器会把自身静音并释放焦点。
  activeVideoOwners.clear();
  resumeMusicAfterVideo = false;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(MUSIC_STARTED_EVENT));
  }
}

export function subscribeMusicStarted(handler: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(MUSIC_STARTED_EVENT, handler);
  return () => window.removeEventListener(MUSIC_STARTED_EVENT, handler);
}

/** 供调试/其他模块判断当前是否有视频占用音频焦点。 */
export function hasVideoAudioFocus(): boolean {
  return activeVideoOwners.size > 0;
}
