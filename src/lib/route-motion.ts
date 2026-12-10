let pendingPlayerRect: DOMRect | null = null;

/** 跳转前记录播放器位置，供新页面播放器做 FLIP 平移。 */
export function capturePlayerRect(): void {
  if (typeof document === "undefined") return;
  const player = document.querySelector<HTMLElement>("[data-music-player]");
  pendingPlayerRect = player?.getBoundingClientRect() ?? null;
}

/** 新页面播放器挂载后消费一次位置记录。 */
export function consumePlayerRect(): DOMRect | null {
  const rect = pendingPlayerRect;
  pendingPlayerRect = null;
  return rect;
}
