/**
 * 全局音频单例：顶栏与动态音乐共用同一个 <audio> 元素。
 * 这样点击动态音乐时能在用户手势同步上下文中调用 play()（iOS Safari 必须），
 * 同时保证同一时间只有一路音频在播。
 */
let _audio: HTMLAudioElement | null = null;

export function getGlobalAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!_audio) {
    _audio = document.createElement("audio");
    _audio.preload = "auto";
    _audio.setAttribute("playsinline", "");
    _audio.style.display = "none";
    // 挂到 DOM 上，部分浏览器对“脱离文档”的 audio 自动播放策略更严格。
    if (document.body) document.body.appendChild(_audio);
  }
  return _audio;
}
