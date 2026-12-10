import { create } from "zustand";
import { getApiUrl } from "./api-fetch";
import { cdnUrl } from "./upload";
import { unwrapVideoProxy } from "./video-url";
import { emptySeasonBackgrounds, parseSeasonBackgrounds, type SeasonBackgrounds } from "./season-backgrounds";

/**
 * 前后端分离部署（如 EdgeOne 前端 + 独立服务器后端）时，
 * 让 /uploads/... 始终指向真实后端，而不是前端域名。
 */
const BACKEND_ORIGIN = (process.env.NEXT_PUBLIC_BACKEND_ORIGIN || "").replace(/\/$/, "");
const MEDIA_ORIGIN = (process.env.NEXT_PUBLIC_MEDIA_ORIGIN || BACKEND_ORIGIN).replace(/\/$/, "");

function withBackendOrigin(url: string): string {
  if (!url) return url;
  if (MEDIA_ORIGIN && url.startsWith("/uploads/")) {
    return `${MEDIA_ORIGIN}${url}`;
  }
  if (BACKEND_ORIGIN && url.startsWith("/api/")) {
    return `${BACKEND_ORIGIN}${url}`;
  }
  return url;
}

interface SiteSettingsState {
  /** 动态内容折叠字数阈值，0 表示不折叠 */
  postCollapseLength: number;
  /** 夜间模式自动调度开关 */
  darkModeEnabled: boolean;
  /** 夜间模式开始时间 HH:MM */
  darkModeStartTime: string;
  /** 夜间模式结束时间 HH:MM */
  darkModeEndTime: string;
  /** 网站名称 */
  siteName: string;
  /** 网站 favicon URL */
  faviconUrl: string;
  /** 网站域名 */
  domain: string;
  /** 头像服务：auto=WeAvatar 优先失败切 Cravatar */
  avatarProvider: "auto" | "weavatar" | "cravatar";
  /** 备案号 */
  beian: string;
  /** 备案号点击跳转链接 */
  beianUrl: string;
  /** 网站背景图轮播列表（URL 数组），每次访问随机展示一张 */
  backgroundImages: string[];
  /** 广告是否在归档页显示 */
  adOnArchives: boolean;
  /** 是否启用简约侧栏（左右小球模式） */
  minimalMode: boolean;
  /** 默认文章封面（博主个人资料背景图），文章未设置封面时使用 */
  defaultCover: string;
  /** 进入网站是否自动播放歌单音乐 */
  musicAutoplay: boolean;
  /** 四季自定义背景，每季可配置多套，前台随机使用 */
  seasonBackgrounds: SeasonBackgrounds;
  /** 图片 CDN 代理地址（空则用原图）。格式：https://cdn.example.com/src= （直接拼接原图地址） */
  cdnProxyUrl: string;
  /** 视频播放代理模式：direct / local / custom */
  videoProxyMode: "direct" | "local" | "custom";
  /** 第三方视频代理地址，支持以 ?url= 或 {url} 结尾 */
  videoProxyUrl: string;
  /** 背景视频播放地址 -> 原始解析链接，用于 403 自动重新解析 */
  backgroundVideoSources: Record<string, string>;
  /** 全站是否开启文章赞赏 */
  appreciationEnabled: boolean;
  /** 赞赏收款码图片 */
  appreciationQr: string;
  /** 赞赏按钮下方自定义文案 */
  appreciationText: string;
  loaded: boolean;
  fetchSettings: () => Promise<void>;
  /** 强制重新拉取设置（忽略 loaded 缓存），用于管理员保存后立即生效 */
  refreshSettings: () => Promise<void>;
  /**
   * 在客户端 mount 后应用 localStorage 中缓存的展示型字段
   *（siteName/faviconUrl/cdnProxyUrl），用于消除 SSR 与首次客户端渲染之间的
   * 水合不一致（React #418）。store 初始值恒为默认值，此动作在 hydration 完成
   * 之后触发，属于合法的状态更新，不参与水合比对。
   */
  applyCachedDisplay: () => void;
}

const DEFAULT_SITE_NAME = "朋友圈博客";

/**
 * 从 localStorage 读取缓存的 siteName/faviconUrl/cdnProxyUrl。
 *
 * 注意：此函数仅在客户端 mount 之后（applyCachedDisplay）调用，
 * 不在 store 初始化阶段调用——否则 SSR 返回默认值、客户端首次渲染返回缓存值，
 * 会让任何在 SSR 可见 JSX 中渲染 {siteName} 的组件（如 ArticleReader）
 * 触发 React #418 文本水合不一致。
 */
function loadCachedDisplay(): { siteName: string; faviconUrl: string; cdnProxyUrl: string } {
  if (typeof window === "undefined") {
    return { siteName: DEFAULT_SITE_NAME, faviconUrl: "", cdnProxyUrl: "" };
  }
  try {
    const cached = localStorage.getItem("site_settings_display_cache");
    if (cached) {
      const parsed = JSON.parse(cached);
      return {
        siteName: parsed.siteName || DEFAULT_SITE_NAME,
        faviconUrl: parsed.faviconUrl || "",
        cdnProxyUrl: parsed.cdnProxyUrl || "",
      };
    }
  } catch {
    // ignore
  }
  return { siteName: DEFAULT_SITE_NAME, faviconUrl: "", cdnProxyUrl: "" };
}

/** 将 siteName/faviconUrl/cdnProxyUrl 缓存到 localStorage，供下次页面加载时使用 */
function cacheDisplay(siteName: string, faviconUrl: string, cdnProxyUrl: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      "site_settings_display_cache",
      JSON.stringify({ siteName, faviconUrl, cdnProxyUrl })
    );
  } catch {
    // ignore
  }
}

// store 初始值恒为默认值（与 SSR 一致），localStorage 缓存在客户端 mount
// 后通过 applyCachedDisplay() 应用，避免水合不一致（React #418）。

export const useSiteSettings = create<SiteSettingsState>((set, get) => ({
  postCollapseLength: 150,
  darkModeEnabled: false,
  darkModeStartTime: "18:00",
  darkModeEndTime: "06:00",
  siteName: DEFAULT_SITE_NAME,
  faviconUrl: "",
  cdnProxyUrl: "",
  videoProxyMode: "local",
  videoProxyUrl: "",
  backgroundVideoSources: {},
  appreciationEnabled: false,
  appreciationQr: "",
  appreciationText: "请我喝杯咖啡吧",
  domain: "",
  avatarProvider: "auto",
  beian: "",
  beianUrl: "",
  backgroundImages: [],
  adOnArchives: false,
  minimalMode: true,
  defaultCover: "",
  musicAutoplay: false,
  seasonBackgrounds: emptySeasonBackgrounds(),
  loaded: false,
  fetchSettings: async () => {
    if (get().loaded) return;
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "/api";
      const effectiveApiUrl =
        typeof window !== "undefined" &&
        API_URL.startsWith("/") &&
        (window.location.hostname === "kanle.net" ||
          window.location.hostname.endsWith(".kanle.net"))
          ? "https://admin.kanle.net/api"
          : API_URL;
      const res = await fetch(`${effectiveApiUrl}/settings?_=${Date.now()}`, { cache: "no-store" });
      const data = await res.json();
      let bgImages: string[] = [];
      if (Array.isArray(data.backgroundImages)) {
        bgImages = data.backgroundImages;
      } else if (typeof data.backgroundImages === "string") {
        try {
          const parsed = JSON.parse(data.backgroundImages);
          if (Array.isArray(parsed)) bgImages = parsed.filter((u) => typeof u === "string");
        } catch {
          bgImages = [];
        }
      }
      const finalSiteName = data.siteName ?? DEFAULT_SITE_NAME;
      const finalFaviconUrl = data.faviconUrl ?? "";
      set({
        postCollapseLength: data.postCollapseLength ?? 150,
        darkModeEnabled: data.darkModeEnabled ?? false,
        darkModeStartTime: data.darkModeStartTime ?? "18:00",
        darkModeEndTime: data.darkModeEndTime ?? "06:00",
        siteName: finalSiteName,
        faviconUrl: finalFaviconUrl,
        domain: data.domain ?? "",
        beian: data.beian ?? "",
        beianUrl: data.beianUrl ?? "",
        backgroundImages: bgImages,
        adOnArchives: data.adOnArchives ?? false,
        minimalMode: data.minimalMode ?? true,
        defaultCover: data.defaultCover ?? "",
        musicAutoplay: data.musicAutoplay ?? false,
        seasonBackgrounds: parseSeasonBackgrounds(data.seasonBackgrounds),
        cdnProxyUrl: data.cdnProxyUrl ?? "",
        videoProxyMode:
          data.videoProxyMode === "direct" || data.videoProxyMode === "custom"
            ? data.videoProxyMode
            : "local",
        videoProxyUrl: data.videoProxyUrl ?? "",
        backgroundVideoSources: (() => {
          try {
            const raw = data.backgroundVideoSources;
            const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
            return parsed && typeof parsed === "object" && !Array.isArray(parsed)
              ? Object.fromEntries(
                  Object.entries(parsed)
                    .filter(([k, v]) => typeof k === "string" && typeof v === "string")
                    .map(([k, v]) => [unwrapVideoProxy(k), v as string])
                )
              : {};
          } catch {
            return {};
          }
        })(),
        avatarProvider:
          data.avatarProvider === "weavatar" || data.avatarProvider === "cravatar"
            ? data.avatarProvider
            : "auto",
        appreciationEnabled: data.appreciationEnabled === true,
        appreciationQr: data.appreciationQr ?? "",
        appreciationText: data.appreciationText ?? "请我喝杯咖啡吧",
        loaded: true,
      });
      cacheDisplay(finalSiteName, finalFaviconUrl, data.cdnProxyUrl ?? get().cdnProxyUrl);
    } catch {
      set({ loaded: true });
    }
  },
  refreshSettings: async () => {
    set({ loaded: false });
    await get().fetchSettings();
  },
  applyCachedDisplay: () => {
    if (typeof window === "undefined") return;
    const cached = loadCachedDisplay();
    set({
      siteName: cached.siteName,
      faviconUrl: cached.faviconUrl,
      cdnProxyUrl: cached.cdnProxyUrl,
    });
  },
}));

/**
 * 返回一个绑定了当前 cdnProxyUrl 的图片 URL 转换函数。
 * 用法：const cdn = useCdnUrl(); <img src={cdn(url)} />
 * cdnProxyUrl 为空时等价于 toAbsoluteUrl + toHttps（用原图）。
 */
export function useCdnUrl(): (url: string) => string {
  const cdnProxyUrl = useSiteSettings((s) => s.cdnProxyUrl);
  return (url: string) => cdnUrl(url, cdnProxyUrl);
}

/**
 * 非 hook 版本的图片 URL 转换：同步读取 store 中的 cdnProxyUrl 并应用 CDN。
 * 适用于工具函数（如 normalizeImages）、事件处理等非 React 渲染上下文。
 * 组件渲染中优先使用 useCdnUrl() 以订阅 store 更新自动重渲染。
 */
export function getImageUrl(url: string): string {
  const cdnProxyUrl = useSiteSettings.getState().cdnProxyUrl;
  return withBackendOrigin(cdnUrl(url, cdnProxyUrl));
}

/**
 * 根据后台设置返回视频播放地址：
 * - direct: 平台远程直链
 * - local: admin.kanle.net 的本站视频代理
 * - custom: 用户填写的第三方代理（支持 ?url= 或 {url} 占位符）
 *
 * 本地 /uploads 视频永远不代理。
 */
export function getVideoPlaybackUrl(url: string, mode?: string, customBase?: string): string {
  if (!url || !/^https?:\/\//i.test(url)) return url;

  // 旧的历史代理地址（包括 ziln.top/api/proxy/download?url=）
  // 先还原成平台直链，再按当前后台设置重新代理，避免代理套代理/403。
  const source = unwrapVideoProxy(url);
  // 已经是本站代理地址时不再套一层。
  if (/\/api\/video\/proxy\?/i.test(source)) return source;

  const state = useSiteSettings.getState();
  const selectedMode = mode ?? state.videoProxyMode;
  const base = (customBase ?? state.videoProxyUrl ?? "").trim();

  if (selectedMode === "local") {
    return `${getApiUrl()}/video/proxy?url=${encodeURIComponent(source)}`;
  }

  if (selectedMode === "custom" && base) {
    if (base.includes("{url}")) {
      return base.replace("{url}", encodeURIComponent(source));
    }
    if (/[?&]url=$/i.test(base)) {
      return `${base}${encodeURIComponent(source)}`;
    }
    return `${base}${base.includes("?") ? "&" : "?"}url=${encodeURIComponent(source)}`;
  }

  return source;
}

