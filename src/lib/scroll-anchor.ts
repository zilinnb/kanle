/**
 * 评论区展开/收起后的滚动位置锚点。
 *
 * 桌面端滚动容器是 #scroll-root，手机端是 window。
 * 收起评论时内容高度变小，如果只 setState，页面会突然跳到后面的内容；
 * 这里在展开前记录元素相对视口的位置，收起后把元素拉回原位。
 */
export function captureScrollAnchor(el: HTMLElement | null): number | null {
  if (!el) return null;
  return el.getBoundingClientRect().top;
}

export function restoreScrollAnchor(
  el: HTMLElement | null,
  anchorTop: number | null
): void {
  if (!el || anchorTop === null) return;
  const delta = el.getBoundingClientRect().top - anchorTop;
  if (Math.abs(delta) < 2) return;

  const root = document.getElementById("scroll-root");
  if (root && root.scrollHeight > root.clientHeight) {
    root.scrollBy({ top: delta, behavior: "auto" });
  } else {
    window.scrollBy({ top: delta, behavior: "auto" });
  }
}
