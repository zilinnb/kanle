"use client";

import AdminPageSkeleton from "@/components/admin/AdminPageSkeleton";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  Globe,
  Settings2,
  Search,
  FileText,
  Image as ImageIcon,
  Upload,
  Save,
  Check,
  Shield,
  Share2,
  Plus,
  Trash2,
  GripVertical,
  Moon,
  PanelLeft,
  Type,
  Library,
  Megaphone,
  Rss,
  Zap,
  XCircle,
  Loader2,
  BarChart3,
  Sparkles,
  Palette,
  Video,
  Coffee,
} from "lucide-react";
import { uploadImage, cdnUrl } from "@/lib/upload";
import { getImageUrl, useSiteSettings } from "@/lib/site-settings-store";
import { apiFetch, getToken } from "@/lib/api-fetch";
import { SOCIAL_PLATFORMS, SocialIcon } from "@/components/SocialIcons";
import MediaPicker from "@/components/MediaPicker";
import EmailConfigSection from "./EmailConfigSection";
import AmapConfigSection from "./AmapConfigSection";
import SeasonBackgroundEditor from "./SeasonBackgroundEditor";
import { emptySeasonBackgrounds, parseSeasonBackgrounds, type SeasonBackgrounds } from "@/lib/season-backgrounds";

const SETTINGS_GROUPS = [
  {
    group: "基础",
    items: ["基本信息", "SEO 优化", "站点图片", "备案与合规"],
  },
  {
    group: "外观与内容",
    items: ["字体设置", "图片 CDN 加速", "视频播放代理", "动态展示", "夜间模式", "文章赞赏", "侧栏样式", "四季背景", "广告设置"],
  },
  {
    group: "互动与动画",
    items: ["评论审核", "开屏动画"],
  },
  {
    group: "订阅与互动",
    items: ["RSS 订阅", "网站统计", "社交链接"],
  },
  {
    group: "AI 与集成",
    items: ["AI 写作与绘图", "AI 操作记录", "邮件通知", "地图位置配置"],
  },
];
interface SiteSettings {
  siteName: string;
  description: string;
  keywords: string;
  domain: string;
  avatarProvider: "auto" | "weavatar" | "cravatar";
  beian: string;
  beianUrl: string;
  faviconUrl: string;
  ogImage: string;
  musicUrl: string;
  musicId: string;
  musicSource: string;
  playlistId: string;
  socialLinks: string;
  postCollapseLength: number;
  darkModeEnabled: boolean;
  darkModeStartTime: string;
  darkModeEndTime: string;
  fontUrl: string;
  adOnArchives: boolean;
  minimalMode: boolean;
  rssEnabled: boolean;
  rssIncludeMoments: boolean;
  doubanId: string;
  cdnProxyUrl: string;
  videoProxyMode: "direct" | "local" | "custom";
  videoProxyUrl: string;
  analyticsCode: string;
  laAccessKey: string;
  laSecretKey: string;
  laMaskId: string;
  deepseekApiKey: string;
  aiProtocol: string;
  aiBaseUrl: string;
  aiModel: string;
  aiApiKey: string;
  aiImageProtocol: string;
  aiImageBaseUrl: string;
  aiImageApiKey: string;
  aiImageModel: string;
  aiImageSize: string;
  aiSummaryEnabled: boolean;
  appreciationEnabled: boolean;
  appreciationQr: string;
  appreciationText: string;
  commentModerationEnabled: boolean;
  introAnimationMode: "ai" | "blur" | "off";
  seasonBackgrounds: SeasonBackgrounds;
}

const DEFAULTS: SiteSettings = {
  siteName: "朋友圈博客",
  description: "一个像微信朋友圈一样的个人博客",
  keywords: "",
  domain: "",
  avatarProvider: "auto",
  beian: "",
  beianUrl: "",
  faviconUrl: "",
  ogImage: "",
  musicUrl: "",
  musicId: "",
  musicSource: "netease",
  playlistId: "",
  socialLinks: "[]",
  postCollapseLength: 150,
  darkModeEnabled: false,
  darkModeStartTime: "18:00",
  darkModeEndTime: "06:00",
  fontUrl: "",
  adOnArchives: false,
  minimalMode: true,
  rssEnabled: true,
  rssIncludeMoments: true,
  doubanId: "",
  cdnProxyUrl: "",
  videoProxyMode: "local",
  videoProxyUrl: "",
  analyticsCode: "",
  laAccessKey: "",
  laSecretKey: "",
  laMaskId: "",
  deepseekApiKey: "",
  aiProtocol: "openai",
  aiBaseUrl: "https://api.deepseek.com",
  aiModel: "deepseek-chat",
  aiApiKey: "",
  aiImageProtocol: "openai",
  aiImageBaseUrl: "",
  aiImageApiKey: "",
  aiImageModel: "gpt-image-1",
  aiImageSize: "1024x1024",
  aiSummaryEnabled: true,
  appreciationEnabled: false,
  appreciationQr: "",
  appreciationText: "请我喝杯咖啡吧",
  commentModerationEnabled: false,
  introAnimationMode: "ai",
  seasonBackgrounds: emptySeasonBackgrounds(),
};

interface AiRecordItem {
  id: string;
  type: string;
  action: string;
  title: string;
  prompt: string;
  result: string;
  provider: string;
  model: string;
  status: string;
  createdAt: string;
}
interface SocialLink {
  type: string;
  url: string;
}

function SocialLinkEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}) {
  let links: SocialLink[] = [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) links = parsed;
  } catch {
    links = [];
  }

  const update = (next: SocialLink[]) => onChange(JSON.stringify(next));

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const reorder = (from: number, to: number) => {
    if (from === to) return;
    const next = [...links];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    update(next);
  };

  return (
    <div className="space-y-2">
      {links.map((link, idx) => {
        const platform = SOCIAL_PLATFORMS.find((p) => p.type === link.type);
        const isDragging = dragIndex === idx;
        const isOver = overIndex === idx && dragIndex !== idx;
        return (
          <div
            key={idx}
            onDragOver={(e) => {
              e.preventDefault();
              if (overIndex !== idx) setOverIndex(idx);
            }}
            onDrop={() => {
              if (dragIndex !== null) reorder(dragIndex, idx);
              setDragIndex(null);
              setOverIndex(null);
            }}
            className={`flex items-center gap-2 rounded-xl border-2 ${
              isDragging
                ? "opacity-30 border-adm-primary"
                : isOver
                ? "border-adm-primary bg-adm-primary/5"
                : "border-transparent"
            }`}
          >
            {/* Drag handle — only this element is draggable */}
            <div
              draggable
              onDragStart={() => setDragIndex(idx)}
              onDragEnd={() => {
                setDragIndex(null);
                setOverIndex(null);
              }}
              className="flex h-10 w-5 shrink-0 cursor-grab items-center justify-center text-adm-text-tertiary active:cursor-grabbing"
              title="拖拽排序"
            >
              <GripVertical className="h-4 w-4" />
            </div>
            {/* Platform selector */}
            <div className="relative shrink-0">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-adm-border"
                style={{ color: platform?.color || "#999" }}
              >
                <SocialIcon type={link.type} className="h-5 w-5" />
              </div>
              <select
                value={link.type}
                onChange={(e) => {
                  const next = [...links];
                  next[idx] = { ...next[idx], type: e.target.value };
                  update(next);
                }}
                className="absolute inset-0 cursor-pointer opacity-0"
                title="选择平台"
              >
                {SOCIAL_PLATFORMS.map((p) => (
                  <option key={p.type} value={p.type}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            {/* URL input */}
            <input
              type="text"
              value={link.url}
              onChange={(e) => {
                const next = [...links];
                next[idx] = { ...next[idx], url: e.target.value };
                update(next);
              }}
              className="flex-1 rounded-xl border border-adm-border bg-adm-input px-3 py-2.5 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              placeholder={`${platform?.label || "链接"}地址`}
            />
            {/* Delete button */}
            <button
              type="button"
              onClick={() => update(links.filter((_, i) => i !== idx))}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-adm-border text-adm-text-tertiary transition-colors hover:bg-adm-danger-bg hover:text-adm-danger"
              title="删除"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        );
      })}
      {/* Add button */}
      <button
        type="button"
        onClick={() => update([...links, { type: "github", url: "" }])}
        className="flex items-center gap-1.5 rounded-xl border border-dashed border-adm-border px-4 py-2.5 text-sm text-adm-text-secondary transition-colors hover:border-adm-text-secondary hover:text-adm-text"
      >
        <Plus className="h-4 w-4" />
        添加社交链接
      </button>
    </div>
  );
}

function ImageField({
  label,
  url,
  onChange,
  token,
  previewClass,
}: {
  label: string;
  url: string;
  onChange: (url: string) => void;
  token: string;
  previewClass: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const handleFile = async (file: File) => {
    setUploading(true);
    try {
      const imageUrl = await uploadImage(file, token);
      onChange(imageUrl);
    } catch (err) {
      alert(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mb-5">
      <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
        {label}
      </label>
      <div className="flex items-center gap-4">
        <div className={`relative shrink-0 overflow-hidden bg-adm-input ${previewClass}`}>
          {url ? (
            <Image
              src={getImageUrl(url)}
              alt={label}
              fill
              className="object-cover"
              sizes="64px"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-adm-text-tertiary">
              <ImageIcon className="h-6 w-6" />
            </div>
          )}
        </div>
        <div className="flex-1 space-y-2">
          <input
            type="text"
            value={url}
            onChange={(e) => onChange(e.target.value)}
            placeholder="输入图片URL或上传"
            className="w-full rounded-xl border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-1.5 rounded-lg border border-adm-border bg-adm-card px-3 py-1.5 text-xs text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? "上传中..." : "上传图片"}
            </button>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-adm-border bg-adm-card px-3 py-1.5 text-xs text-adm-text-secondary transition-colors hover:bg-adm-card-hover"
            >
              <Library className="h-3.5 w-3.5" />
              媒体库
            </button>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
            }}
            className="hidden"
          />
        </div>
      </div>
      <MediaPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        category="image"
        title={`从媒体库选择${label}`}
        onSelect={(item) => {
          onChange(item.url);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}

/** CDN 代理测试按钮：用一张公开图片测试代理是否可用，显示预览结果 */
function CdnTestButton({ cdnProxyUrl }: { cdnProxyUrl: string }) {
  const [status, setStatus] = useState<"idle" | "testing" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const testImage = "https://www.baidu.com/img/flexible/logo/pc/result.png";

  const handleTest = () => {
    if (!cdnProxyUrl.trim()) {
      setStatus("idle");
      return;
    }
    setStatus("testing");
    setErrorMsg("");

    const proxiedUrl = cdnUrl(testImage, cdnProxyUrl.trim());
    const img = document.createElement("img");
    let finished = false;

    const timeout = setTimeout(() => {
      if (!finished) {
        finished = true;
        setStatus("error");
        setErrorMsg("超时（10s），代理可能不可用");
      }
    }, 10000);

    img.onload = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      if (img.naturalWidth > 1) {
        setStatus("success");
      } else {
        setStatus("error");
        setErrorMsg("返回了空白图片");
      }
    };

    img.onerror = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      setStatus("error");
      setErrorMsg("图片加载失败，请检查代理地址格式");
    };

    img.src = proxiedUrl;
  };

  if (!cdnProxyUrl.trim()) return null;

  const proxiedUrl = cdnUrl(testImage, cdnProxyUrl.trim());

  return (
    <div className="mt-3 rounded-lg border border-adm-border bg-adm-input/50 p-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleTest}
          disabled={status === "testing"}
          className="inline-flex items-center gap-1.5 rounded-lg bg-adm-primary px-3 py-1.5 text-xs font-medium text-adm-primary-text transition-opacity hover:opacity-80 disabled:opacity-50"
        >
          {status === "testing" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Zap className="h-3.5 w-3.5" />
          )}
          {status === "testing" ? "测试中..." : "测试代理"}
        </button>
        {status === "success" && (
          <span className="inline-flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
            <Check className="h-3.5 w-3.5" /> 代理可用
          </span>
        )}
        {status === "error" && (
          <span className="inline-flex items-center gap-1 text-xs text-red-500">
            <XCircle className="h-3.5 w-3.5" /> {errorMsg}
          </span>
        )}
      </div>
      {status === "success" && (
        <div className="mt-2 flex items-center gap-2">
          <img
            src={proxiedUrl}
            alt="CDN test"
            className="h-12 w-12 rounded border border-adm-border object-cover"
          />
          <span className="text-xs text-adm-text-tertiary">
            通过 CDN 代理加载成功（{testImage}）
          </span>
        </div>
      )}
      <details className="mt-2">
        <summary className="cursor-pointer text-xs text-adm-text-tertiary hover:text-adm-text-secondary">
          查看代理 URL
        </summary>
        <code className="mt-1 block break-all rounded bg-adm-input px-2 py-1 text-[10px] text-adm-text-secondary">
          {proxiedUrl}
        </code>
      </details>
    </div>
  );
}

export default function AdminSettings() {
  const router = useRouter();
  const [form, setForm] = useState<SiteSettings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [aiRecords, setAiRecords] = useState<AiRecordItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [activeSetting, setActiveSetting] = useState(SETTINGS_GROUPS[0].items[0]);

  const scrollToSetting = (heading: string) => {
    const headings = Array.from(document.querySelectorAll("h3"));
    const target = headings.find((el) => (el.textContent || "").trim() === heading);
    if (!target) return;
    setActiveSetting(heading);
    (target as HTMLElement).style.scrollMarginTop = "84px";
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const token = getToken();

  useEffect(() => {
    if (!token) {
      router.replace("/");
      return;
    }
    Promise.all([
      apiFetch(`/settings?_=${Date.now()}`, { cache: "no-store" }).then((res) => res.json()),
      apiFetch("/settings/la-config", { cache: "no-store" }).then((res) => res.ok ? res.json() : null).catch(() => null),
      apiFetch("/settings/deepseek-config", { cache: "no-store" }).then((res) => res.ok ? res.json() : null).catch(() => null),
    ])
      .then(([data, laConfig, deepseekConfig]) => {
        setForm({ ...DEFAULTS, ...data, seasonBackgrounds: parseSeasonBackgrounds(data.seasonBackgrounds), ...(laConfig || {}), ...(deepseekConfig || {}) });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [router, token]);

  useEffect(() => {
    if (!token) return;
    apiFetch("/ai/records")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setAiRecords(Array.isArray(data?.records) ? data.records : []))
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (loading) return;
    const labels = new Set(SETTINGS_GROUPS.flatMap((group) => group.items));
    const headings = Array.from(document.querySelectorAll("h3")).filter((el) =>
      labels.has((el.textContent || "").trim())
    );
    if (headings.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) {
          const text = (visible.target.textContent || "").trim();
          if (labels.has(text)) setActiveSetting(text);
        }
      },
      { rootMargin: "-96px 0px -66% 0px", threshold: [0, 1] }
    );
    headings.forEach((heading) => observer.observe(heading));
    return () => observer.disconnect();
  }, [loading]);

  const refreshSettings = useSiteSettings((s) => s.refreshSettings);

  // 评论审核 / 开屏动画：改完立即保存，避免用户以为切换就生效却没点底部保存
  const autoSaveSetting = async (patch: Partial<SiteSettings>) => {
    if (!token) return;
    if (patch.introAnimationMode && typeof window !== "undefined") {
      try {
        sessionStorage.setItem("kanle-intro-mode-preview", patch.introAnimationMode);
      } catch {
        // ignore
      }
    }
    try {
      const res = await apiFetch("/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
        refreshSettings();
      } else {
        const data = await res.json().catch(() => ({ message: "保存失败" }));
        alert(data.message || "保存失败");
      }
    } catch {
      alert("保存失败，请检查网络后重试");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setSaved(false);

    const res = await apiFetch("/settings", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...form, seasonBackgrounds: JSON.stringify(form.seasonBackgrounds) }),
    });

    if (res.ok) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      // 立即刷新前端设置 store，使 CDN 代理等配置即时生效
      refreshSettings();
    } else {
      const data = await res.json().catch(() => ({ message: "保存失败" }));
      alert(data.message || "保存失败");
    }
    setSaving(false);
  };

  if (loading) {
    return <AdminPageSkeleton />;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-adm-text">网站设置</h2>
        <p className="mt-1 text-sm text-adm-text-secondary">
          管理网站名称、SEO 信息和站点配置
        </p>
      </div>

      <div className="lg:flex lg:items-start lg:gap-6">
        <aside className="mb-4 lg:sticky lg:top-16 lg:mb-0 lg:w-44 lg:shrink-0">
          <div className="rounded-2xl border border-adm-border bg-adm-card p-2 shadow-sm">
            <div className="px-2 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-wide text-adm-text-tertiary">
              设置导航
            </div>
            <div className="max-h-[65vh] overflow-y-auto">
              {SETTINGS_GROUPS.map((group) => (
                <div key={group.group} className="mb-2">
                  <div className="px-2 py-1 text-[11px] font-medium text-adm-text-tertiary">
                    {group.group}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => scrollToSetting(item)}
                        className={`flex w-full items-center rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                          activeSetting === item
                            ? "bg-adm-input font-medium text-adm-text"
                            : "text-adm-text-secondary hover:bg-adm-card-hover hover:text-adm-text"
                        }`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1 space-y-4">
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-adm-border bg-adm-card p-5 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-x-8 lg:grid-cols-2">
        {/* Left column: Basic info / SEO / Images / Legal / Posts */}
        <div>
        <div className="mb-6 flex items-center gap-2 border-b border-adm-border pb-3">
          <Settings2 className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">基本信息</h3>
        </div>

        {/* Site name */}
        <div className="mb-5">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            网站名称
          </label>
          <div className="relative">
            <Settings2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type="text"
              value={form.siteName}
              onChange={(e) => setForm({ ...form, siteName: e.target.value })}
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              placeholder="朋友圈博客"
            />
          </div>
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            显示在浏览器标签页标题和前台封面区域
          </p>
        </div>

        {/* Domain */}
        <div className="mb-5">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            网站域名
          </label>
          <div className="relative">
            <Globe className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type="text"
              value={form.domain}
              onChange={(e) => setForm({ ...form, domain: e.target.value })}
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              placeholder="https://example.com"
            />
          </div>
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            用于生成绝对 URL、Open Graph 链接和友链引用
          </p>
        </div>

        {/* Avatar provider */}
        <div className="mb-5">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            头像服务
          </label>
          <select
            value={form.avatarProvider}
            onChange={(e) =>
              setForm({
                ...form,
                avatarProvider: e.target.value as SiteSettings["avatarProvider"],
              })
            }
            className="w-full rounded-xl border border-adm-border bg-adm-input px-3 py-2.5 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
          >
            <option value="auto">自动：WeAvatar 优先，失败切换 Cravatar</option>
            <option value="weavatar">WeAvatar</option>
            <option value="cravatar">Cravatar</option>
          </select>
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            默认头像始终使用本站上传的图片；自动模式优先 WeAvatar，服务不可用时切换 Cravatar。
          </p>
        </div>

        {/* SEO section */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <Search className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">SEO 优化</h3>
        </div>

        {/* Description */}
        <div className="mb-5">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            网站描述（Description）
          </label>
          <textarea
            value={form.description}
            onChange={(e) =>
              setForm({ ...form, description: e.target.value })
            }
            rows={3}
            className="w-full resize-none rounded-xl border border-adm-border bg-adm-input px-3 py-2.5 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
            placeholder="一句话描述你的网站，将显示在搜索引擎结果中"
          />
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            建议长度 50-160 字符，用于搜索引擎 meta description
          </p>
        </div>

        {/* Keywords */}
        <div className="mb-5">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            关键词（Keywords）
          </label>
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-adm-text-tertiary" />
            <textarea
              value={form.keywords}
              onChange={(e) => setForm({ ...form, keywords: e.target.value })}
              rows={2}
              className="w-full resize-none rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              placeholder="博客, 个人博客, 朋友圈, 逗号分隔"
            />
          </div>
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            用英文逗号分隔，用于搜索引擎 meta keywords
          </p>
        </div>

        {/* Images section */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <ImageIcon className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">站点图片</h3>
        </div>

        <ImageField
          label="Favicon 网站图标"
          url={form.faviconUrl}
          onChange={(faviconUrl) => setForm({ ...form, faviconUrl })}
          token={token || ""}
          previewClass="h-12 w-12 rounded-lg"
        />

        <ImageField
          label="OG 分享封面图"
          url={form.ogImage}
          onChange={(ogImage) => setForm({ ...form, ogImage })}
          token={token || ""}
          previewClass="h-20 w-32 rounded-xl"
        />

        {/* Legal section */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <Shield className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">备案与合规</h3>
        </div>

        {/* Beian */}
        <div className="mb-6">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            备案号
          </label>
          <div className="relative">
            <FileText className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type="text"
              value={form.beian}
              onChange={(e) => setForm({ ...form, beian: e.target.value })}
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              placeholder="如：京ICP备12345678号"
            />
          </div>
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            中国大陆站点需填写备案号，将显示在页面底部
          </p>
        </div>

        <div className="mb-6">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            备案跳转链接
          </label>
          <div className="relative">
            <Globe className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type="text"
              value={form.beianUrl}
              onChange={(e) => setForm({ ...form, beianUrl: e.target.value })}
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              placeholder="https://beian.miit.gov.cn"
            />
          </div>
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            点击备案号跳转的链接，默认为工信部备案查询网站
          </p>
        </div>

        {/* Font config */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <Type className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">字体设置</h3>
        </div>

        <div className="mb-6">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            自定义字体 CSS 链接
          </label>
          <div className="relative">
            <Type className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type="text"
              value={form.fontUrl}
              onChange={(e) => setForm({ ...form, fontUrl: e.target.value })}
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              placeholder="https://example.com/font.css"
            />
          </div>
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            留空使用内嵌 HarmonyOS Sans 字体（
            <code className="rounded bg-adm-input px-1 py-0.5 text-[11px]">/fonts/embedded-font.css</code>
            ）。填写后将以自定义 CSS 链接加载字体，需包含 @font-face 声明。
          </p>
        </div>

        {/* CDN image proxy config */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <ImageIcon className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">图片 CDN 加速</h3>
        </div>

        <div className="mb-6">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            CDN 代理地址
          </label>
          <div className="relative">
            <ImageIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type="text"
              value={form.cdnProxyUrl}
              onChange={(e) => setForm({ ...form, cdnProxyUrl: e.target.value })}
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              placeholder="https://gimg0.baidu.com/gimg/app=2001&n=0&g=0n&fmt=jpeg&src="
            />
          </div>
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            填写后前端所有图片将经过此代理加载（地址 + 原图URL编码拼接）。留空则使用原图地址。支持格式：<code className="rounded bg-adm-input px-1 py-0.5 text-[11px]">https://gimg0.baidu.com/gimg/app=2001&n=0&g=0n&fmt=jpeg&src=</code>（百度图床）、<code className="rounded bg-adm-input px-1 py-0.5 text-[11px]">https://images.weserv.nl/?url=</code>（weserv）
          </p>
          <CdnTestButton cdnProxyUrl={form.cdnProxyUrl} />
        </div>

        {/* Video playback proxy config */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <Video className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">视频播放代理</h3>
        </div>

        <div className="mb-6">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            解析视频播放方式
          </label>
          <div className="flex flex-wrap gap-2">
            {([
              { value: "direct", label: "直链播放" },
              { value: "local", label: "本站代理" },
              { value: "custom", label: "第三方代理" },
            ] as const).map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setForm({ ...form, videoProxyMode: item.value })}
                className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  form.videoProxyMode === item.value
                    ? "border-adm-text bg-adm-text text-white"
                    : "border-adm-border bg-adm-card text-adm-text-secondary hover:bg-adm-card-hover"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {form.videoProxyMode === "custom" && (
            <div className="relative mt-3">
              <Video className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
              <input
                type="text"
                value={form.videoProxyUrl}
                onChange={(e) => setForm({ ...form, videoProxyUrl: e.target.value })}
                className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
                placeholder="https://your-proxy.example.com/?url="
              />
            </div>
          )}

          <p className="mt-1.5 text-xs leading-5 text-adm-text-tertiary">
            直链：浏览器直接播放抖音/快手 CDN。
            <br />
            本站代理：由本站后端统一转发视频，适合直链被平台拦截时使用。
            <br />
            第三方代理：填写接口地址，支持以 <code className="rounded bg-adm-input px-1 py-0.5 text-[11px]">?url=</code> 或 <code className="rounded bg-adm-input px-1 py-0.5 text-[11px]">{`{url}`}</code> 结尾。
          </p>
        </div>

        {/* Post display config */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <FileText className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">动态展示</h3>
        </div>

        <div className="mb-6">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            长文折叠字数
          </label>
          <input
            type="number"
            min={0}
            max={10000}
            value={form.postCollapseLength}
            onChange={(e) =>
              setForm({
                ...form,
                postCollapseLength: parseInt(e.target.value) || 0,
              })
            }
            className="w-32 rounded-lg border border-adm-border bg-adm-bg px-3 py-2 text-sm text-adm-text focus:border-adm-primary focus:outline-none focus:ring-1 focus:ring-adm-primary"
            placeholder="150"
          />
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            动态文字超过此字数时自动折叠，显示"展开"按钮；设为 0 则不折叠
          </p>
        </div>

        {/* Right column: Dark mode / Social links */}
        </div>
        <div>

        {/* Dark mode auto-schedule section */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <Moon className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">夜间模式</h3>
        </div>

        <div className="mb-6">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            自动调度
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={form.darkModeEnabled}
              onChange={(e) => setForm({ ...form, darkModeEnabled: e.target.checked })}
              className="h-4 w-4 rounded border-adm-border text-adm-primary focus:ring-adm-primary"
            />
            <span className="text-sm text-adm-text">按时间段自动切换深色模式</span>
          </label>
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            开启后在设定时段自动切换夜间模式；前端手动按钮仍可临时覆盖（2 小时后恢复自动）
          </p>
        </div>

        <div className="mb-6 flex gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
              夜间开始
            </label>
            <input
              type="time"
              value={form.darkModeStartTime}
              disabled={!form.darkModeEnabled}
              onChange={(e) => setForm({ ...form, darkModeStartTime: e.target.value })}
              className="rounded-lg border border-adm-border bg-adm-bg px-3 py-2 text-sm text-adm-text focus:border-adm-primary focus:outline-none focus:ring-1 focus:ring-adm-primary disabled:opacity-50"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
              夜间结束
            </label>
            <input
              type="time"
              value={form.darkModeEndTime}
              disabled={!form.darkModeEnabled}
              onChange={(e) => setForm({ ...form, darkModeEndTime: e.target.value })}
              className="rounded-lg border border-adm-border bg-adm-bg px-3 py-2 text-sm text-adm-text focus:border-adm-primary focus:outline-none focus:ring-1 focus:ring-adm-primary disabled:opacity-50"
            />
          </div>
        </div>

        {/* Article appreciation */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <Coffee className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">文章赞赏</h3>
        </div>

        <div className="mb-4 flex items-start gap-3">
          <input
            type="checkbox"
            id="appreciationEnabled"
            checked={form.appreciationEnabled}
            onChange={(e) => setForm({ ...form, appreciationEnabled: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-adm-border text-adm-primary focus:ring-adm-primary"
          />
          <div>
            <label htmlFor="appreciationEnabled" className="text-sm text-adm-text">
              开启“喜欢作者”
            </label>
            <p className="mt-1.5 text-xs text-adm-text-tertiary">
              开启后文章底部会显示赞赏按钮；还需要上传收款码，文章编辑页才会出现单篇开启选项。
            </p>
          </div>
        </div>

        {form.appreciationEnabled && (
          <div className="mb-6 space-y-4 rounded-xl border border-adm-border bg-adm-input/40 p-4">
            <ImageField
              label="微信/支付宝收款码"
              url={form.appreciationQr}
              onChange={(appreciationQr) => setForm({ ...form, appreciationQr })}
              token={token || ""}
              previewClass="h-24 w-24 rounded-lg"
            />
            <div>
              <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
                赞赏按钮下方文案
              </label>
              <input
                type="text"
                value={form.appreciationText}
                onChange={(e) => setForm({ ...form, appreciationText: e.target.value })}
                maxLength={200}
                placeholder="请我喝杯咖啡吧"
                className="w-full rounded-xl border border-adm-border bg-adm-input px-3 py-2.5 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              />
              <p className="mt-1.5 text-xs text-adm-text-tertiary">
                显示在按钮下方，默认“请我喝杯咖啡吧”。
              </p>
            </div>
          </div>
        )}

        {/* Sidebar style section */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <PanelLeft className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">侧栏样式</h3>
        </div>

        <div className="mb-6 flex items-start gap-3">
          <input
            type="checkbox"
            id="minimalMode"
            checked={form.minimalMode}
            onChange={(e) => setForm({ ...form, minimalMode: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-adm-border text-adm-primary focus:ring-adm-primary"
          />
          <div>
            <label htmlFor="minimalMode" className="text-sm text-adm-text">
              简约模式（左右小球）
            </label>
            <p className="mt-1.5 text-xs text-adm-text-tertiary">
              开启后使用左右圆球和展开面板；关闭后恢复传统左右侧栏。
            </p>
          </div>
        </div>
        {/* Seasonal backgrounds */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <Palette className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">四季背景</h3>
        </div>
        <div className="mb-6">
          <SeasonBackgroundEditor
            value={form.seasonBackgrounds}
            onChange={(seasonBackgrounds) => setForm({ ...form, seasonBackgrounds })}
          />
        </div>

        {/* Ad placement section */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <Megaphone className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">广告设置</h3>
        </div>

        <div className="mb-6 flex items-center gap-3">
          <input
            type="checkbox"
            id="adOnArchives"
            checked={form.adOnArchives}
            onChange={(e) => setForm({ ...form, adOnArchives: e.target.checked })}
            className="h-4 w-4 rounded border-adm-border text-adm-primary focus:ring-adm-primary"
          />
          <label htmlFor="adOnArchives" className="text-sm text-adm-text">
            在归档页显示广告
          </label>
          <p className="text-xs text-adm-text-tertiary">
            开启后广告会出现在归档页时间线中（第 5 条动态之后）
          </p>
        </div>

        {/* 评论审核 */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <Shield className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">评论审核</h3>
        </div>

        <div className="mb-6 flex items-start gap-3">
          <input
            type="checkbox"
            id="commentModerationEnabled"
            checked={form.commentModerationEnabled}
            onChange={(e) => {
              const checked = e.target.checked;
              setForm({ ...form, commentModerationEnabled: checked });
              void autoSaveSetting({ commentModerationEnabled: checked });
            }}
            className="mt-0.5 h-4 w-4 rounded border-adm-border text-adm-primary focus:ring-adm-primary"
          />
          <div>
            <label htmlFor="commentModerationEnabled" className="text-sm text-adm-text">
              开启评论审核
            </label>
            <p className="mt-1 text-xs text-adm-text-tertiary">
              开启后新评论会进入待审核状态，并发送邮件提醒；管理员在前台回复、点赞或点击通过后才会公开。
            </p>
          </div>
        </div>

        {/* 开屏动画 */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <Sparkles className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">开屏动画</h3>
        </div>
        <div className="mb-6">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            开屏动效
          </label>
          <select
            value={form.introAnimationMode}
            onChange={(e) => {
              const mode = e.target.value as SiteSettings["introAnimationMode"];
              setForm({ ...form, introAnimationMode: mode });
              void autoSaveSetting({ introAnimationMode: mode });
            }}
            className="w-full max-w-xs rounded-xl border border-adm-border bg-adm-input px-3 py-2.5 text-sm text-adm-text focus:border-adm-text-secondary focus:outline-none"
          >
            <option value="ai">AI 对话动画</option>
            <option value="blur">从模糊变清晰</option>
            <option value="off">关闭开屏动画</option>
          </select>
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            选择后自动保存；刷新页面即可在当前浏览器预览。其他访客约 1 分钟内生效。
          </p>
        </div>

        {/* RSS feed section */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <Rss className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">RSS 订阅</h3>
        </div>

        <div className="mb-6 flex items-center gap-3">
          <input
            type="checkbox"
            id="rssEnabled"
            checked={form.rssEnabled}
            onChange={(e) => setForm({ ...form, rssEnabled: e.target.checked })}
            className="h-4 w-4 rounded border-adm-border text-adm-primary focus:ring-adm-primary"
          />
          <label htmlFor="rssEnabled" className="text-sm text-adm-text">
            开启 RSS 订阅
          </label>
          <p className="text-xs text-adm-text-tertiary">
            关闭后 /feed 将返回 404，订阅器无法获取内容
          </p>
        </div>

        <div className="mb-6 flex items-center gap-3">
          <input
            type="checkbox"
            id="rssIncludeMoments"
            checked={form.rssIncludeMoments}
            disabled={!form.rssEnabled}
            onChange={(e) => setForm({ ...form, rssIncludeMoments: e.target.checked })}
            className="h-4 w-4 rounded border-adm-border text-adm-primary focus:ring-adm-primary disabled:opacity-50"
          />
          <label htmlFor="rssIncludeMoments" className="text-sm text-adm-text">
            订阅包含动态
          </label>
          <p className="text-xs text-adm-text-tertiary">
            关闭后 RSS 只输出文章，不包含朋友圈动态
          </p>
        </div>

        {/* Analytics code section */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <BarChart3 className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">网站统计</h3>
        </div>

        <div className="mb-6">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            统计代码（51.la / 百度统计等）
          </label>
          <textarea
            value={form.analyticsCode}
            onChange={(e) => setForm({ ...form, analyticsCode: e.target.value })}
            rows={6}
            className="w-full rounded-xl border border-adm-border bg-adm-input px-3 py-2.5 font-mono text-xs text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
            placeholder='<script charset="UTF-8" id="LA_COLLECT" src="//sdk.51.la/js-sdk-pro.min.js"></script>&#10;<script>LA.init({id:"xxx",ck:"xxx"})</script>'
          />
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            将统计平台的代码粘贴到此，会自动注入到页面中。支持 51.la、百度统计、Google Analytics 等
          </p>
        </div>

        {/* 51.la OpenAPI config — enables the dashboard charts */}
        <div className="mb-6 rounded-xl border border-adm-border bg-adm-input/40 p-4">
          <div className="mb-3 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-adm-primary" />
            <h4 className="text-sm font-semibold text-adm-text">51.la 仪表盘数据接入（OpenAPI）</h4>
          </div>
          <p className="mb-3 text-xs text-adm-text-tertiary">
            填写后管理后台仪表盘将展示 PV / UV / IP / 新访客 / 会话数趋势，以及来路、受访页、入口页等 ECharts 图表。留空则不显示统计图表。前往
            <a
              href="https://v6.51.la/user/application/openapi"
              target="_blank"
              rel="noreferrer"
              className="mx-1 text-adm-primary underline hover:opacity-80"
            >
              51.la OpenAPI 控制台
            </a>
            获取以下三项
          </p>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-adm-text-secondary">
                用户标识码（accessKey）
              </label>
              <input
                type="text"
                value={form.laAccessKey}
                onChange={(e) => setForm({ ...form, laAccessKey: e.target.value })}
                className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
                placeholder="如：1b3c1308b7d1e2e9..."
                autoComplete="off"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-adm-text-secondary">
                密钥（secretKey）
              </label>
              <input
                type="password"
                value={form.laSecretKey}
                onChange={(e) => setForm({ ...form, laSecretKey: e.target.value })}
                className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
                placeholder="用于签名认证"
                autoComplete="off"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-adm-text-secondary">
                应用掩码 ID（maskId）
              </label>
              <input
                type="text"
                value={form.laMaskId}
                onChange={(e) => setForm({ ...form, laMaskId: e.target.value })}
                className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
                placeholder="应用标识"
                autoComplete="off"
              />
            </div>
          </div>
        </div>

        {/* Social links section */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <Share2 className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">社交链接</h3>
        </div>

        <div className="mb-6">
          <p className="mb-3 text-xs text-adm-text-tertiary">
            拖拽左侧手柄调整显示顺序，点击图标可切换平台。顺序即为侧边栏展示顺序
          </p>
          <SocialLinkEditor
            value={form.socialLinks}
            onChange={(socialLinks) => setForm({ ...form, socialLinks })}
          />
        </div>

        {/* AI writing + image generation section */}
        <div className="mb-6 mt-8 flex items-center gap-2 border-b border-adm-border pb-3">
          <Sparkles className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">AI 写作与绘图</h3>
        </div>

        <div className="mb-6 rounded-xl border border-adm-border bg-adm-input/30 p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-medium text-adm-text">文本模型</p>
            <label className="flex items-center gap-2 text-xs text-adm-text-secondary">
              <input
                type="checkbox"
                checked={form.aiSummaryEnabled}
                onChange={(e) => setForm({ ...form, aiSummaryEnabled: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-adm-border text-adm-primary"
              />
              自动生成文章 AI 概括
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-adm-text-secondary">接口协议</label>
              <select
                value={form.aiProtocol}
                onChange={(e) => setForm({ ...form, aiProtocol: e.target.value })}
                className="w-full rounded-lg border border-adm-border bg-adm-bg px-3 py-2 text-sm text-adm-text focus:border-adm-primary focus:outline-none"
              >
                <option value="openai">OpenAI 兼容 / 中转平台</option>
                <option value="claude">Claude 兼容</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-adm-text-secondary">模型</label>
              <input
                type="text"
                value={form.aiModel}
                onChange={(e) => setForm({ ...form, aiModel: e.target.value })}
                placeholder="deepseek-chat / gpt-4o-mini / claude-sonnet-4-5"
                className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text focus:border-adm-primary focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-adm-text-secondary">接口地址 Base URL</label>
              <input
                type="text"
                value={form.aiBaseUrl}
                onChange={(e) => setForm({ ...form, aiBaseUrl: e.target.value })}
                placeholder="https://api.deepseek.com 或 https://你的中转站/v1"
                className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text focus:border-adm-primary focus:outline-none"
              />
              <p className="mt-1.5 text-xs text-adm-text-tertiary">OpenAI 协议会请求 /chat/completions；Claude 协议会请求 /v1/messages。中转站一般填到 /v1 即可。</p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-adm-text-secondary">AI API Key</label>
              <input
                type="password"
                value={form.aiApiKey}
                onChange={(e) => setForm({ ...form, aiApiKey: e.target.value })}
                placeholder="留空则使用旧版 DeepSeek Key"
                autoComplete="new-password"
                className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text focus:border-adm-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-adm-text-secondary">旧版 DeepSeek Key（兼容）</label>
              <input
                type="password"
                value={form.deepseekApiKey}
                onChange={(e) => setForm({ ...form, deepseekApiKey: e.target.value })}
                placeholder="sk-..."
                autoComplete="new-password"
                className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text focus:border-adm-primary focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="mb-6 rounded-xl border border-adm-border bg-adm-input/30 p-4">
          <div className="mb-3 flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-adm-text-tertiary" />
            <p className="text-xs font-medium text-adm-text">图片生成</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-adm-text-secondary">绘图协议</label>
              <select
                value={form.aiImageProtocol}
                onChange={(e) => setForm({ ...form, aiImageProtocol: e.target.value })}
                className="w-full rounded-lg border border-adm-border bg-adm-bg px-3 py-2 text-sm text-adm-text focus:border-adm-primary focus:outline-none"
              >
                <option value="openai">OpenAI Images 兼容</option>
                <option value="custom">自定义 / MJ 中转</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-adm-text-secondary">图片模型</label>
              <input
                type="text"
                value={form.aiImageModel}
                onChange={(e) => setForm({ ...form, aiImageModel: e.target.value })}
                placeholder="gpt-image-1 / dall-e-3 / flux"
                className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text focus:border-adm-primary focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-adm-text-secondary">绘图接口地址</label>
              <input
                type="text"
                value={form.aiImageBaseUrl}
                onChange={(e) => setForm({ ...form, aiImageBaseUrl: e.target.value })}
                placeholder="https://api.openai.com/v1 或你的绘图中转地址"
                className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text focus:border-adm-primary focus:outline-none"
              />
              <p className="mt-1.5 text-xs text-adm-text-tertiary">OpenAI 协议会自动拼接 /images/generations；自定义协议会直接 POST 到该地址，支持返回 url 或 b64_json。</p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-adm-text-secondary">绘图 API Key</label>
              <input
                type="password"
                value={form.aiImageApiKey}
                onChange={(e) => setForm({ ...form, aiImageApiKey: e.target.value })}
                placeholder="留空则复用文本 AI Key"
                autoComplete="new-password"
                className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text focus:border-adm-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-adm-text-secondary">默认尺寸</label>
              <input
                type="text"
                value={form.aiImageSize}
                onChange={(e) => setForm({ ...form, aiImageSize: e.target.value })}
                placeholder="1024x1024 / 1536x1024"
                className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text focus:border-adm-primary focus:outline-none"
              />
            </div>
          </div>
        </div>
        {/* Close right column + grid wrapper */}
        </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 rounded-xl bg-adm-primary px-5 py-2.5 text-sm font-medium text-adm-primary-text transition-colors hover:opacity-90 disabled:opacity-50"
        >
          {saved ? (
            <>
              <Check className="h-4 w-4" />
              已保存
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              {saving ? "保存中..." : "保存设置"}
            </>
          )}
        </button>
      </form>
      <div className="mt-6 rounded-2xl border border-adm-border bg-adm-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">AI 操作记录</h3>
          <span className="text-xs text-adm-text-tertiary">最近记录</span>
        </div>
        {aiRecords.length === 0 ? (
          <p className="py-4 text-center text-xs text-adm-text-tertiary">还没有 AI 操作记录</p>
        ) : (
          <div className="space-y-2">
            {aiRecords.slice(0, 10).map((record) => (
              <div key={record.id} className="flex items-start gap-3 rounded-lg border border-adm-border bg-adm-input/40 px-3 py-2">
                <span className="mt-0.5 rounded bg-adm-input px-1.5 py-0.5 text-[10px] font-medium text-adm-text-secondary">
                  {record.type} / {record.action}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-adm-text">{record.title || "未命名"}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-adm-text-tertiary">{record.result}</p>
                </div>
                <span className="shrink-0 text-[10px] text-adm-text-tertiary">
                  {new Date(record.createdAt).toLocaleString("zh-CN")}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>


      {/* Email + Amap config 并排 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <EmailConfigSection />
        <AmapConfigSection />
      </div>
        </div>
      </div>
    </div>
  );
}
