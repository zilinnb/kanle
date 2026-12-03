/**
 * 兼容旧数据：把历史上保存的站内视频代理地址还原成平台远程直链。
 * 新逻辑不再使用 /api/video/proxy，避免占用本站带宽。
 */
export function unwrapVideoProxy(url: string): string {
  if (!url || typeof url !== "string") return url;
  const marker = "/api/video/proxy?url=";
  const index = url.indexOf(marker);
  if (index === -1) return url;
  const raw = url.slice(index + marker.length);
  try {
    return decodeURIComponent(raw);
  } catch {
    return url;
  }
}
