import { uploadRemoteImage } from "./upload";

const LAZY_IMAGE_ATTRS = [
  "data-src",
  "data-original",
  "data-lazy-src",
  "data-actualsrc",
  "data-url",
  "data-url-src",
];

function getRealImageUrl(img: HTMLImageElement): string {
  for (const attr of LAZY_IMAGE_ATTRS) {
    const value = img.getAttribute(attr);
    if (value && value.trim()) return value.trim();
  }
  return (img.getAttribute("src") || "").trim();
}

/**
 * 把粘贴 HTML 里的第三方图片转存到本站媒体库，并替换为本站地址。
 * 上传失败的图片保留原链接作为兜底。
 */
export async function localizePastedImages(
  html: string,
  token: string
): Promise<string> {
  if (!html || !token || typeof DOMParser === "undefined") return html;
  if (!/<img\b/i.test(html)) return html;

  const doc = new DOMParser().parseFromString(
    `<div id="__rich_paste_root">${html}</div>`,
    "text/html"
  );
  const root = doc.getElementById("__rich_paste_root");
  if (!root) return html;

  const images = Array.from(root.querySelectorAll<HTMLImageElement>("img")).slice(0, 30);

  const uploadOne = async (img: HTMLImageElement) => {
    const raw = getRealImageUrl(img);
    if (!raw) return;
    if (raw.startsWith("data:") || raw.startsWith("blob:")) return;
    if (!/^https?:\/\//i.test(raw)) return;
    // 已是本站/相对地址，无需转存
    if (raw.startsWith("/uploads/") || raw.startsWith("/api/")) return;

    try {
      const localUrl = await uploadRemoteImage(raw, token);
      if (!localUrl) return;
      img.setAttribute("src", localUrl);
      img.removeAttribute("srcset");
      img.removeAttribute("sizes");
      LAZY_IMAGE_ATTRS.forEach((attr) => img.removeAttribute(attr));
    } catch {
      // 转存失败保留第三方原图，不阻塞后续图片
    }
  };

  // 并发 3 个，避免一次粘贴几十张图把后端打满
  let cursor = 0;
  const workers = Array.from({ length: Math.min(3, images.length) }, async () => {
    while (cursor < images.length) {
      const index = cursor;
      cursor += 1;
      await uploadOne(images[index]);
    }
  });
  await Promise.all(workers);

  return root.innerHTML;
}

/**
 * 判断剪贴板 HTML 是否属于“复杂排版”（秀米、135、微信公众号等）。
 *
 * 普通加粗/列表/链接仍交给 Tiptap 原生解析，保持可编辑；
 * 带 section 容器、flex/grid、渐变、圆角、大量内联样式的整篇排版
 * 则作为富文本块整体保留，避免被 ProseMirror 拆散。
 */
export function shouldPasteAsRichHtml(html: string): boolean {
  if (!html) return false;
  // 带视频/音频/iframe 的内容必须整体保留，否则会被默认 schema 丢掉
  if (/<(iframe|video|audio|mpvideo|mpvoice)\b/i.test(html)) return true;
  // 公众号懒加载图片：真实地址通常在 data-src
  if (/<img\b[^>]*\bdata-(?:src|original|lazy-src|actualsrc)=/i.test(html)) return true;
  if (html.length < 200) return false;
  if (/<(section|figure|figcaption|picture)\b/i.test(html)) return true;
  if (
    /style\s*=\s*["'][^"']*(?:display\s*:\s*(?:flex|grid)|grid-template|linear-gradient|box-shadow|border-radius|background(?:-image|-color)?\s*:|letter-spacing\s*:|writing-mode\s*:)/i.test(
      html
    )
  ) {
    return true;
  }
  if (
    /class\s*=\s*["'][^"']*(?:rich_media|js_|xiumi|135editor|mdnice|weui)/i.test(
      html
    )
  ) {
    return true;
  }
  // 大量内联 style 也视为复杂排版
  const styleCount = (html.match(/style\s*=/gi) || []).length;
  return styleCount >= 12;
}
