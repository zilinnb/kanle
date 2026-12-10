// HTML 消毒器：基于 DOMParser，允许安全标签与属性，剥离脚本/事件处理器/危险 URL。
// 用于富文本编辑器输出内容与后端返回内容的渲染前过滤，防止 XSS。

import { replaceEmojiShortcodes, normalizeInlineEmoji } from "./emoji";
import { getImageUrl } from "./site-settings-store";

const ALLOWED_TAGS = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s", "strike", "sub", "sup",
  "h1", "h2", "h3", "h4", "h5", "h6",
  "ul", "ol", "li",
  "blockquote", "pre", "code",
  "a", "span", "div", "mark",
  "hr",
  "img",
  "table", "thead", "tbody", "tr", "th", "td",
  // 公众号 / 秀米 / 135 编辑器常用的排版容器
  "section", "article", "header", "footer", "main", "aside",
  "figure", "figcaption", "picture", "source",
  "video", "audio", "iframe",
]);

// 允许的全局属性（任何标签都可带）
const ALLOWED_GLOBAL_ATTRS = new Set([
  "class", "style", "title", "dir", "lang",
]);

// 标签特定的属性白名单
const ALLOWED_ATTRS_BY_TAG: Record<string, Set<string>> = {
  a: new Set(["href", "target", "rel"]),
  img: new Set(["src", "alt", "width", "height", "loading", "srcset", "sizes", "referrerpolicy"]),
  ol: new Set(["start", "type"]),
  li: new Set(["value"]),
  td: new Set(["colspan", "rowspan"]),
  th: new Set(["colspan", "rowspan", "scope"]),
  source: new Set(["src", "srcset", "media", "sizes", "type"]),
  video: new Set(["src", "poster", "controls", "muted", "loop", "autoplay", "playsinline", "preload", "width", "height"]),
  audio: new Set(["src", "controls", "loop", "preload"]),
  iframe: new Set([
    "src", "width", "height", "allow", "allowfullscreen", "frameborder",
    "scrolling", "title", "loading", "referrerpolicy", "sandbox",
  ]),
};

function isSafeUrl(value: string): boolean {
  const v = value.trim().toLowerCase();
  if (v.startsWith("javascript:") || v.startsWith("data:text/html") || v.startsWith("vbscript:")) {
    return false;
  }
  return true;
}

const SAFE_EMBED_HOSTS = [
  "v.qq.com",
  "player.qq.com",
  "m.v.qq.com",
  "player.bilibili.com",
  "www.bilibili.com",
  "bilibili.com",
  "www.youtube.com",
  "youtube.com",
  "www.youtube-nocookie.com",
  "youtube-nocookie.com",
  "player.youku.com",
  "v.youku.com",
  "www.iqiyi.com",
  "m.iqiyi.com",
  "player.vimeo.com",
  "music.163.com",
  "open.spotify.com",
  "w.soundcloud.com",
  "mp.weixin.qq.com",
  "v.weixin.qq.com",
];

function isSafeEmbedUrl(value: string): boolean {
  try {
    const normalized = value.startsWith("//") ? `https:${value}` : value;
    const parsed = new URL(normalized, "https://kanle.net");
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return SAFE_EMBED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/** 把公众号/秀米的懒加载媒体标签恢复成可直接播放的标签 */
function normalizeMediaTags(html: string): string {
  return html
    .replace(/<mpvideo\b/gi, "<video")
    .replace(/<\/mpvideo>/gi, "</video>")
    .replace(/<mpvoice\b/gi, "<audio")
    .replace(/<\/mpvoice>/gi, "</audio>");
}

/** 取懒加载属性中的真实地址 */
function normalizeLazyMedia(element: Element): void {
  const tag = element.tagName.toLowerCase();
  if (!["img", "iframe", "video", "audio", "source"].includes(tag)) return;

  const lazyAttrs = [
    "data-src",
    "data-original",
    "data-lazy-src",
    "data-actualsrc",
    "data-url",
    "data-url-src",
  ];
  let src = "";
  for (const attr of lazyAttrs) {
    const value = element.getAttribute(attr);
    if (value && value.trim()) {
      src = value.trim();
      break;
    }
  }
  if (!src) src = (element.getAttribute("src") || "").trim();
  if (!src) return;
  if (src.startsWith("//")) src = `https:${src}`;
  element.setAttribute("src", src);
  // 公众号图片有 Referer 防盗链，不带 Referer 才能正常显示
  if (tag === "img" && !element.getAttribute("referrerpolicy")) {
    element.setAttribute("referrerpolicy", "no-referrer");
  }
}

function sanitizeStyle(value: string): string {
  // 移除可能用于 XSS 或破坏布局的样式：expression()、url(javascript:...)、position:fixed 等
  if (value.includes("expression(")) return "";
  const cleaned = value
    .replace(/url\(\s*['"]?\s*javascript:[^)]*\)/gi, "")
    // 公众号排版常用 absolute 做局部装饰，保留；只禁用会盖住整页的 fixed
    .replace(/position\s*:\s*fixed/gi, "position:static");
  return cleaned;
}

function sanitizeNode(node: Element): void {
  // 递归处理子节点（先复制以避免遍历过程中修改影响）
  const children = Array.from(node.children);
  for (const child of children) {
    const tag = child.tagName.toLowerCase();
    normalizeLazyMedia(child);

    if (!ALLOWED_TAGS.has(tag)) {
      // 不允许的标签：保留其子内容（unwrap），除非是 script/style 等需要整体删除
      if (tag === "script" || tag === "style" || tag === "iframe" || tag === "object" || tag === "embed" || tag === "link" || tag === "meta" || tag === "base" || tag === "form" || tag === "input" || tag === "button" || tag === "textarea" || tag === "select") {
        child.remove();
        continue;
      }
      // 用 fragment 替换，保留子内容
      const frag = node.ownerDocument!.createDocumentFragment();
      while (child.firstChild) frag.appendChild(child.firstChild);
      node.insertBefore(frag, child);
      child.remove();
      continue;
    }

    // 清理属性
    const allowed = ALLOWED_ATTRS_BY_TAG[tag];
    const attrs = Array.from(child.attributes);
    for (const attr of attrs) {
      const name = attr.name.toLowerCase();
      const value = attr.value;

      // 移除所有 on* 事件属性
      if (name.startsWith("on")) {
        child.removeAttribute(attr.name);
        continue;
      }
      // 允许所有 data-* 属性（惰性数据，无安全风险；用于 embed 占位等）
      if (name.startsWith("data-")) {
        continue;
      }
      // 全局允许
      if (ALLOWED_GLOBAL_ATTRS.has(name)) {
        if (name === "style") {
          const safe = sanitizeStyle(value);
          if (!safe) {
            child.removeAttribute(attr.name);
          } else {
            child.setAttribute("style", safe);
          }
        }
        continue;
      }
      // 标签特定允许
      if (allowed && allowed.has(name)) {
        const invalidUrl =
          name === "href" || name === "src"
            ? tag === "iframe"
              ? !isSafeEmbedUrl(value)
              : !isSafeUrl(value)
            : false;
        if (invalidUrl) {
          child.removeAttribute(attr.name);
        }
        continue;
      }
      // 其余属性移除
      child.removeAttribute(attr.name);
    }

    // 对 <a> 强制补 rel="noopener noreferrer" 当 target=_blank
    if (tag === "a") {
      const target = child.getAttribute("target");
      if (target === "_blank") {
        child.setAttribute("rel", "noopener noreferrer");
      }
    }

    // 递归
    sanitizeNode(child);
  }
}

/**
 * 展开编辑器保存的富文本块：
 * <div data-rich-html>...转义后的完整 HTML...</div>
 * 还原成真正的排版结构后再统一消毒。
 */
function expandRichHtml(html: string): string {
  if (!html.includes("data-rich-html") || typeof document === "undefined") {
    return html;
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div id="__root">${html}</div>`, "text/html");
  const root = doc.getElementById("__root");
  if (!root) return html;

  for (let pass = 0; pass < 4; pass += 1) {
    const markers = Array.from(
      root.querySelectorAll<HTMLElement>("[data-rich-html]")
    ).filter((node) => !node.closest(".article-rich-html"));
    if (markers.length === 0) break;

    for (const marker of markers) {
      const raw =
        marker.getAttribute("data-rich-html-content") || marker.textContent || "";
      if (!raw.trim()) {
        marker.remove();
        continue;
      }
      const wrapper = doc.createElement("div");
      wrapper.className = "article-rich-html";
      // 先放进不可执行的解析树，接下来 sanitizeNode 会递归清洗
      wrapper.innerHTML = normalizeMediaTags(raw);
      marker.replaceWith(wrapper);
    }
  }
  return root.innerHTML;
}

/**
 * 消毒 HTML 字符串，返回仅含白名单标签/属性的安全 HTML。
 * 服务端返回的纯文本（无 HTML 标签）会原样返回。
 */
const EMOJI_CHAR_RE = /\p{Extended_Pictographic}/u;
const EMOJI_ONLY_RE = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\u200D|\uFE0F|\s)+$/u;

/**
 * 秀米/公众号里的表情有时是带超大内联 font-size 的 emoji 字符，
 * 或者是不带尺寸的 emoji 图片；统一标记成 rich-emoji，按正文大小显示。
 */
function normalizeRichEmoji(root: HTMLElement): void {
  const stripSizing = (el: HTMLElement) => {
    const style = el.getAttribute("style") || "";
    if (!style) return;
    const cleaned = style
      .replace(/(?:^|;)\s*(?:font-size|line-height|width|height)\s*:[^;]*/gi, "")
      .replace(/^;+|;+$/g, "")
      .trim();
    if (cleaned) el.setAttribute("style", cleaned);
    else el.removeAttribute("style");
  };

  const leaves = Array.from(
    root.querySelectorAll<HTMLElement>("span,strong,b,i,em,font,p,div,section")
  );
  for (const el of leaves) {
    if (el.children.length > 0) continue;
    const text = (el.textContent || "").trim();
    if (!text || text.length > 16) continue;
    if (!EMOJI_CHAR_RE.test(text) || !EMOJI_ONLY_RE.test(text)) continue;
    el.classList.add("rich-emoji");
    stripSizing(el);
  }

  for (const img of Array.from(root.querySelectorAll<HTMLImageElement>("img"))) {
    const alt = img.getAttribute("alt") || "";
    const marker = `${img.getAttribute("src") || ""} ${alt} ${img.className || ""}`;
    if (!/emoji|emoticon|emotion|biaoqing/i.test(marker) && !EMOJI_CHAR_RE.test(alt)) {
      continue;
    }
    img.classList.add("inline-emoji", "rich-emoji");
    img.removeAttribute("width");
    img.removeAttribute("height");
    stripSizing(img);
  }
}

/**
 * 服务端没有 DOM 时的保守清洗：移除可执行标签/事件属性/危险协议。
 * 客户端 hydration 后会再用 DOMParser 做完整白名单清洗。
 */
function serverSanitizeFallback(html: string): string {
  return html
    .replace(/<(script|style|object|embed|form|input|button|textarea|select|meta|link|base|iframe)\b[\s\S]*?(?:<\/\1\s*>|>)/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s+(?:href|src)\s*=\s*(["'])\s*(?:javascript:|vbscript:|data:text\/html)[^"']*\1/gi, "")
    .replace(/expression\s*\(/gi, "")
    .replace(/url\(\s*['"]?\s*javascript:[^)]*\)/gi, "");
}
export function sanitizeHtml(html: string): string {
  if (!html) return "";
  // 快速路径：完全不含 < 字符的纯文本直接返回
  if (html.indexOf("<") === -1) return html;

  if (typeof document === "undefined") return serverSanitizeFallback(html);
  const expanded = expandRichHtml(normalizeMediaTags(html));
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div id="__root">${expanded}</div>`, "text/html");
  const root = doc.getElementById("__root");
  if (!root) return "";
  sanitizeNode(root);
  normalizeRichEmoji(root);
  return root.innerHTML;
}

/**
 * 将纯文本转换为可渲染的 HTML：换行转 <br>，HTML 实体转义。
 * 用于向后兼容旧数据（发表时未使用富文本编辑器）。
 */
export function plainTextToHtml(text: string): string {
  if (!text) return "";
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
}

/**
 * 判断内容是否看起来像 HTML（包含标签），用于决定用 sanitizeHtml 还是 plainTextToHtml。
 */
export function looksLikeHtml(text: string): boolean {
  return /<[a-z][\s\S]*>/i.test(text);
}

/**
 * 将 HTML 中所有 <img> 标签的 src 属性经过 CDN 代理。
 * 处理相对路径（如 /uploads/xxx.jpg）和绝对路径（如 https://kanle.net/uploads/xxx.jpg）。
 * data URI 和已被代理的 URL 保持不变。
 */
function applyCdnToImgSrc(html: string): string {
  if (!html || html.indexOf("<img") === -1) return html;
  return html.replace(
    /<img([^>]*?)\ssrc=(["'])([^"']+)\2([^>]*)>/gi,
    (_match, before: string, _quote: string, src: string, after: string) => {
      const proxied = getImageUrl(src);
      return `<img${before} src="${proxied}"${after}>`;
    }
  );
}

/**
 * 渲染入口：自动判断纯文本或 HTML，返回安全的 HTML 字符串供 dangerouslySetInnerHTML 使用。
 * 对 HTML 中的 <img> src 应用 CDN 代理（如配置了 cdnProxyUrl）。
 */
export function renderContent(content: string): string {
  if (!content) return "";
  const html = looksLikeHtml(content)
    ? sanitizeHtml(content)
    : plainTextToHtml(content);
  const withEmoji = normalizeInlineEmoji(replaceEmojiShortcodes(html));
  return applyCdnToImgSrc(withEmoji);
}

/**
 * 从富文本内容提取纯文本（用于首页文章卡片摘要）。
 * 会先展开富文本块，避免把转义后的 HTML 源码当成摘要显示。
 */
export function htmlToPlainText(content: string): string {
  if (!content) return "";
  if (typeof document === "undefined") {
    return content
      .replace(/<[^>]*>/g, " ")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/&nbsp;/g, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const expanded = expandRichHtml(normalizeMediaTags(content));
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div id="__plain">${expanded}</div>`, "text/html");
  const root = doc.getElementById("__plain");
  if (!root) return "";
  root.querySelectorAll("script,style,noscript,template").forEach((node) => node.remove());
  root.querySelectorAll("br").forEach((node) => node.replaceWith(" "));
  root
    .querySelectorAll("p,div,section,article,li,h1,h2,h3,h4,h5,h6,blockquote")
    .forEach((node) => node.append(" "));
  return (root.textContent || "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
