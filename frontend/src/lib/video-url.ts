/**
 * 兼容旧数据：把历史上保存的站内视频代理地址还原成平台远程直链。
 * 新逻辑不再使用 /api/video/proxy，避免占用本站带宽。
 */
export function unwrapVideoProxy(url: string): string {
  if (!url || typeof url !== "string") return url;

  // 旧版本站代理
  const markers = ["/api/video/proxy?url=", "/api/proxy/download?url="];
  for (const marker of markers) {
    const index = url.indexOf(marker);
    if (index === -1) continue;
    const raw = url.slice(index + marker.length);
    try {
      return decodeURIComponent(raw);
    } catch {
      return url;
    }
  }
  return url;
}
