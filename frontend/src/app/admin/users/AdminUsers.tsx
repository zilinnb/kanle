"use client";

import { useEffect, useRef, useState } from "react";
import { getApiUrl } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  Upload,
  UserCircle,
  ImageIcon,
  Mail,
  User,
  FileText,
  Globe,
  Lock,
  Eye,
  EyeOff,
  Save,
  Check,
  Library,
  Plus,
  Trash2,
  Link2,
} from "lucide-react";
import { uploadImage, uploadVideo, toAbsoluteUrl } from "@/lib/upload";
import { resolveAvatar } from "@/lib/avatar";
import { apiFetch, getToken } from "@/lib/api-fetch";
import MediaPicker from "@/components/MediaPicker";
import { unwrapVideoProxy } from "@/lib/video-url";
import { getVideoPlaybackUrl, useSiteSettings } from "@/lib/site-settings-store";

interface User {
  id: string;
  email: string;
  username: string;
  nickname: string;
  avatar: string;
  cover: string;
  bio: string;
  website: string;
}

function ImageField({
  label,
  url,
  onChange,
  token,
  rounded = false,
}: {
  label: string;
  url: string;
  onChange: (url: string) => void;
  token: string;
  rounded?: boolean;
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
        <div
          className={`relative shrink-0 overflow-hidden bg-adm-input ${
            rounded ? "h-16 w-16 rounded-full" : "h-20 w-32 rounded-xl"
          }`}
        >
          {url ? (
            <Image
              src={toAbsoluteUrl(url)}
              alt={label}
              fill
              className="object-cover"
              sizes={rounded ? "64px" : "128px"}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-adm-text-tertiary">
              {rounded ? (
                <UserCircle className="h-8 w-8" />
              ) : (
                <ImageIcon className="h-7 w-7" />
              )}
            </div>
          )}
        </div>
        <div className="flex-1 space-y-2">
          <input
            type="text"
            value={url}
            onChange={(e) => onChange(e.target.value)}
            placeholder="留空则使用Cravatar头像"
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

/** 多张背景图/视频编辑器：每次页面刷新随机展示一个 */
function isVideoAsset(url: string): boolean {
  return (
    /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(url) ||
    /\/api\/video\/proxy\?/i.test(url) ||
    /\/api\/proxy\/download\?/i.test(url) ||
    /(mime_type=video|video_mp4|\.m3u8)(\?|#|&|$)/i.test(url) ||
    /(douyinvod|bytecdn|kwaicdn|yximgs)\./i.test(url)
  );
}

/** 先设置 referrerpolicy 再挂 src，避免抖音 CDN 收到带站点 Referer 的首个请求。 */
function VideoPreview({ src, className }: { src: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const videoProxyMode = useSiteSettings((s) => s.videoProxyMode);
  const videoProxyUrl = useSiteSettings((s) => s.videoProxyUrl);
  const playbackSrc = getVideoPlaybackUrl(src, videoProxyMode, videoProxyUrl);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.setAttribute("referrerpolicy", "no-referrer");
    video.src = playbackSrc;
    video.load();
  }, [playbackSrc]);
  return <video ref={ref} muted loop playsInline autoPlay className={className} />;
}

function BackgroundImagesEditor({
  images,
  onChange,
  token,
  single = false,
  onVideoSource,
}: {
  images: string[];
  onChange: (next: string[]) => void;
  token: string;
  single?: boolean;
  onVideoSource?: (url: string, source: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [parseInput, setParseInput] = useState("");
  const [parsing, setParsing] = useState(false);

  const add = (url: string) => {
    onChange(single ? [url] : [...images, url]);
  };

  const handleFile = async (file: File) => {
    setUploading(true);
    try {
      const url = file.type.startsWith("video/")
        ? await uploadVideo(file, token)
        : await uploadImage(file, token);
      add(url);
    } catch (err) {
      alert(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploading(false);
    }
  };

  const addUrl = () => {
    const url = urlInput.trim();
    if (!url) return;
    add(url);
    setUrlInput("");
  };

  const parseShortVideo = async () => {
    const sourceUrl = parseInput.trim();
    if (!sourceUrl || parsing) return;
    setParsing(true);
    try {
      const res = await apiFetch("/video/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: sourceUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        throw new Error(data?.message || "解析失败，请检查链接");
      }
      // 直接使用解析出的远程直链，不经过本站代理，不占服务器带宽。
      // 直链失效后重新解析一次即可。
      add(data.url);
      onVideoSource?.(data.url, sourceUrl);
      setParseInput("");
    } catch (err) {
      alert(err instanceof Error ? err.message : "解析失败");
    } finally {
      setParsing(false);
    }
  };

  const removeAt = (idx: number) => {
    onChange(images.filter((_, i) => i !== idx));
  };

  const modeLabel =
    images.length === 0
      ? "未设置"
      : images.length === 1
        ? isVideoAsset(images[0])
          ? "单个视频 · 固定循环"
          : "单张图片 · 固定"
        : `随机切换 · ${images.length} 个素材`;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-lg border border-adm-border bg-adm-input px-3 py-2">
        <span className="text-xs text-adm-text-secondary">当前模式</span>
        <span className="rounded-full bg-adm-card px-2.5 py-1 text-[11px] font-medium text-adm-text">
          {modeLabel}
        </span>
      </div>
      {/* 已添加的图片网格 */}
      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {images.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="group relative aspect-video overflow-hidden rounded-lg border border-adm-border bg-adm-input"
            >
              {isVideoAsset(url) ? (
                <VideoPreview
                  src={toAbsoluteUrl(unwrapVideoProxy(url))}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Image
                  src={toAbsoluteUrl(unwrapVideoProxy(url))}
                  alt={`背景图 ${idx + 1}`}
                  fill
                  className="object-cover"
                  sizes="120px"
                />
              )}
              <button
                type="button"
                onClick={() => removeAt(idx)}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-black/80"
                title="删除"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
                {idx + 1}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* 添加新图片：URL 输入 + 上传 + 媒体库 */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addUrl();
              }
            }}
            placeholder="输入图片/视频 URL，回车或点击添加"
            className="flex-1 rounded-xl border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
          />
          <button
            type="button"
            onClick={addUrl}
            disabled={!urlInput.trim()}
            className="flex items-center gap-1 rounded-lg border border-adm-border bg-adm-card px-3 py-2 text-xs text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            添加
          </button>
        </div>

        {/* 短视频链接解析：抖音/快手/小红书，解析后只保存远程地址 */}
        <div className="rounded-xl border border-dashed border-adm-border bg-adm-input/60 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-adm-text">
            <Link2 className="h-3.5 w-3.5" />
            短视频链接解析为背景
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={parseInput}
              onChange={(e) => setParseInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void parseShortVideo();
                }
              }}
              placeholder="粘贴抖音 / 快手 / 小红书分享链接"
              className="flex-1 rounded-xl border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
            />
            <button
              type="button"
              onClick={() => void parseShortVideo()}
              disabled={!parseInput.trim() || parsing}
              className="flex shrink-0 items-center gap-1 rounded-lg bg-adm-text px-3 py-2 text-xs font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-50"
            >
              {parsing ? "解析中..." : "解析并添加"}
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-5 text-adm-text-tertiary">
            解析后直接保存平台远程直链，不经过本站代理、不下载、不占空间；直链失效后重新解析一次即可。
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-1.5 rounded-lg border border-adm-border bg-adm-card px-3 py-1.5 text-xs text-adm-text-secondary transition-colors hover:bg-adm-card-hover disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            {uploading ? "上传中..." : "上传图片/视频"}
          </button>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-adm-border bg-adm-card px-3 py-1.5 text-xs text-adm-text-secondary transition-colors hover:bg-adm-card-hover"
          >
            <Library className="h-3.5 w-3.5" />
            从媒体库选择
          </button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/mp4,video/webm,video/quicktime,video/x-m4v"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
            e.target.value = "";
          }}
          className="hidden"
        />
      </div>

      <MediaPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="从媒体库选择背景图片/视频"
        onSelect={(item) => {
          add(item.url);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}

export default function AdminUsers() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [form, setForm] = useState({
    email: "",
    username: "",
    nickname: "",
    bio: "",
    website: "",
    avatar: "",
    cover: "",
  });
  const [backgroundImages, setBackgroundImages] = useState<string[]>([]);
  const [backgroundMode, setBackgroundMode] = useState<"fixed" | "random">("random");
  const [backgroundFixed, setBackgroundFixed] = useState("");
  const [backgroundVideoSources, setBackgroundVideoSources] = useState<Record<string, string>>({});
  const [password, setPassword] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const token = getToken();

  useEffect(() => {
    if (!token) {
      router.replace("/");
      return;
    }

    // 后台资料/背景必须绕过浏览器和 CDN 缓存，否则删掉后刷新会读到旧设置。
    Promise.all([
      apiFetch(`/admin/users?_=${Date.now()}`, { cache: "no-store" }).then((res) => res.json()),
      fetch(`${getApiUrl()}/settings?_=${Date.now()}`, { cache: "no-store" }).then((res) => res.json()),
    ])
      .then(([data, settings]: [User[], any]) => {
        if (Array.isArray(data)) {
          const admin = data[0];
          if (admin) {
            setUser(admin);
            setForm({
              email: admin.email || "",
              username: admin.username || "",
              nickname: admin.nickname,
              bio: admin.bio,
              website: admin.website || "",
              avatar: admin.avatar,
              cover: admin.cover,
            });
          }
        }
        // 兼容旧数据：优先读取新字段，其次回退到 backgroundImages / cover
        const parseList = (value: unknown): string[] => {
          if (Array.isArray(value)) return value.filter((u): u is string => typeof u === "string");
          if (typeof value === "string" && value) {
            try {
              const parsed = JSON.parse(value);
              if (Array.isArray(parsed)) return parsed.filter((u): u is string => typeof u === "string");
            } catch {
              // ignore
            }
          }
          return [];
        };
        let legacy = parseList(settings?.backgroundImages);
        const cover = data?.[0]?.cover;
        if (legacy.length === 0 && cover) legacy = [cover];

        // 空数组/空字符串是用户主动删除后的有效状态，不能再用旧数据回填，
        // 否则删掉背景后刷新又会从 backgroundRandom/cover 里冒出来。
        const hasRandomField =
          !!settings && Object.prototype.hasOwnProperty.call(settings, "backgroundRandom");
        const hasFixedField =
          !!settings && Object.prototype.hasOwnProperty.call(settings, "backgroundFixed");
        const randomList = parseList(settings?.backgroundRandom);
        const finalRandom = hasRandomField ? randomList : legacy;
        const fixed = hasFixedField
          ? String(settings?.backgroundFixed ?? "")
          : String(finalRandom[0] || legacy[0] || cover || "");
        const mode = settings?.backgroundMode === "fixed" ? "fixed" : "random";
        setBackgroundMode(mode);
        setBackgroundFixed(fixed);
        setBackgroundImages(finalRandom);

        let sourceMap: Record<string, string> = {};
        try {
          const parsedSources =
            typeof settings?.backgroundVideoSources === "string"
              ? JSON.parse(settings.backgroundVideoSources)
              : settings?.backgroundVideoSources;
          if (parsedSources && typeof parsedSources === "object" && !Array.isArray(parsedSources)) {
            sourceMap = Object.fromEntries(
              Object.entries(parsedSources).filter(([, value]) => typeof value === "string")
            ) as Record<string, string>;
          }
        } catch {
          sourceMap = {};
        }
        setBackgroundVideoSources(sourceMap);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [router, token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !user) return;
    setSaving(true);
    setSaved(false);

    // 同步 cover 为当前生效背景中的第一张图片（视频不写入 cover 字段）
    const activeBackgrounds =
      backgroundMode === "fixed" ? (backgroundFixed ? [backgroundFixed] : []) : backgroundImages;
    const coverSynced = activeBackgrounds.find((url) => !isVideoAsset(url)) || "";
    const formWithCover = { ...form, cover: coverSynced };

    const res = await apiFetch(`/admin/users/${user.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(formWithCover),
    });

    // 两种模式分开保存，切换模式不会丢掉另一组素材
    const settingsRes = await apiFetch("/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        backgroundMode,
        backgroundFixed,
        backgroundRandom: JSON.stringify(backgroundImages),
        backgroundVideoSources: JSON.stringify(backgroundVideoSources),
        // 兼容旧版前端/旧数据
        backgroundImages: JSON.stringify(activeBackgrounds),
      }),
    });

    if (res.ok && settingsRes.ok) {
      // Sync localStorage so TopBar shows updated profile without re-login
      localStorage.setItem("admin_nickname", form.nickname);
      localStorage.setItem("admin_email", form.email);
      localStorage.setItem("admin_avatar", form.avatar);
      localStorage.setItem("admin_cover", coverSynced);
      localStorage.setItem("admin_bio", form.bio);
      localStorage.setItem("admin_website", form.website);
      setForm({ ...form, cover: coverSynced });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } else {
      const data = await res.json().catch(() => ({ message: "保存失败" }));
      alert(data.message || "保存失败");
    }
    setSaving(false);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (password.newPassword !== password.confirmPassword) {
      alert("两次新密码不一致");
      return;
    }
    setChangingPassword(true);

    const res = await apiFetch("/admin/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        oldPassword: password.oldPassword,
        newPassword: password.newPassword,
      }),
    });

    if (res.ok) {
      alert("密码修改成功");
      setPassword({ oldPassword: "", newPassword: "", confirmPassword: "" });
    } else {
      const data = await res.json().catch(() => ({ message: "修改失败" }));
      alert(data.message || "修改失败");
    }
    setChangingPassword(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-adm-border border-t-adm-text" />
      </div>
    );
  }

  const previewAvatar = resolveAvatar(form.avatar, form.email, 128);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-adm-text">个人资料</h2>
        <p className="mt-1 text-sm text-adm-text-secondary">管理你的博客信息和头像</p>
      </div>

      {/* Profile + Password forms — 双栏布局（桌面端） */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Profile form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-adm-border bg-adm-card p-5 shadow-sm"
      >
        {/* Avatar preview + email */}
        <div className="mb-6 flex flex-col items-center gap-4 rounded-xl bg-adm-input p-5 sm:flex-row sm:items-center">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-4 border-adm-card shadow-md">
            <Image
              src={previewAvatar}
              alt="头像预览"
              fill
              className="object-cover"
              sizes="80px"
              unoptimized={previewAvatar.endsWith(".svg")}
            />
          </div>
          <div className="text-center sm:text-left">
            <p className="text-sm font-medium text-adm-text">{form.nickname || "博主"}</p>
            <p className="text-xs text-adm-text-tertiary">
              {form.avatar ? "使用上传的头像" : "使用Cravatar邮箱头像"}
            </p>
          </div>
        </div>

        {/* Email field */}
        <div className="mb-5">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            邮箱（用于Cravatar头像）
          </label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              placeholder="your@email.com"
            />
          </div>
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            填写邮箱后，如未上传自定义头像，将自动使用Cravatar头像
          </p>
        </div>

        {/* Username field */}
        <div className="mb-5">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            用户名（用于登录）
          </label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type="text"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value.trim() })}
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              placeholder="3-50个字符，仅字母数字下划线"
              pattern="[a-zA-Z0-9_]{3,50}"
            />
          </div>
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            可使用用户名或邮箱登录后台
          </p>
        </div>

        {/* 背景图片/视频：单张固定 / 多张随机 分开设置 */}
        <div className="mb-5">
          <label className="mb-2 block text-xs font-medium text-adm-text-secondary">
            背景图/视频
          </label>

          <div className="mb-3 grid grid-cols-2 gap-1 rounded-lg bg-adm-input p-1">
            <button
              type="button"
              onClick={() => setBackgroundMode("fixed")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                backgroundMode === "fixed"
                  ? "bg-adm-card text-adm-text shadow-sm"
                  : "text-adm-text-secondary hover:text-adm-text"
              }`}
            >
              单张固定
            </button>
            <button
              type="button"
              onClick={() => setBackgroundMode("random")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                backgroundMode === "random"
                  ? "bg-adm-card text-adm-text shadow-sm"
                  : "text-adm-text-secondary hover:text-adm-text"
              }`}
            >
              多张随机
            </button>
          </div>

          {backgroundMode === "fixed" ? (
            <BackgroundImagesEditor
              single
              images={backgroundFixed ? [backgroundFixed] : []}
              onChange={(next) => {
                const nextFixed = next[0] || "";
                // 删除固定背景时，同时从随机列表移除同一个素材，
                // 避免切换回随机模式后删掉的视频/图片又出现。
                if (backgroundFixed && backgroundFixed !== nextFixed) {
                  setBackgroundImages((prev) => prev.filter((url) => url !== backgroundFixed));
                  setBackgroundVideoSources((prev) => {
                    const copy = { ...prev };
                    delete copy[backgroundFixed];
                    return copy;
                  });
                }
                setBackgroundFixed(nextFixed);
              }}
              onVideoSource={(url, source) =>
                setBackgroundVideoSources((prev) => ({ ...prev, [url]: source }))
              }
              token={token || ""}
            />
          ) : (
            <BackgroundImagesEditor
              images={backgroundImages}
              onChange={(next) => {
                const removed = backgroundImages.filter((url) => !next.includes(url));
                if (backgroundFixed && removed.includes(backgroundFixed)) {
                  setBackgroundFixed("");
                }
                if (removed.length > 0) {
                  setBackgroundVideoSources((prev) => {
                    const copy = { ...prev };
                    removed.forEach((url) => delete copy[url]);
                    return copy;
                  });
                }
                setBackgroundImages(next);
              }}
              onVideoSource={(url, source) =>
                setBackgroundVideoSources((prev) => ({ ...prev, [url]: source }))
              }
              token={token || ""}
            />
          )}

          <p className="mt-2 text-xs leading-5 text-adm-text-tertiary">
            {backgroundMode === "fixed"
              ? "固定模式：只显示这一张图片/视频，每次刷新都不变。"
              : "随机模式：每次刷新从下面的素材中随机选一个；切换模式会保留剩余素材，但删除会同时从固定/随机两种模式移除。"}
            视频会静音循环播放，访客点击封面左下角按钮可开启声音。
          </p>
        </div>

        {/* Avatar */}
        <ImageField
          label="自定义头像（可选，优先使用）"
          url={form.avatar}
          onChange={(avatar) => setForm({ ...form, avatar })}
          token={token || ""}
          rounded
        />

        {/* Nickname */}
        <div className="mb-5">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            昵称
          </label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type="text"
              value={form.nickname}
              onChange={(e) => setForm({ ...form, nickname: e.target.value })}
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
            />
          </div>
        </div>

        {/* Bio */}
        <div className="mb-5">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            个性签名
          </label>
          <div className="relative">
            <FileText className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type="text"
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              placeholder="一句话介绍自己..."
            />
          </div>
        </div>

        {/* Website */}
        <div className="mb-6">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            本网站域名
          </label>
          <div className="relative">
            <Globe className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type="text"
              value={form.website}
              onChange={(e) => setForm({ ...form, website: e.target.value })}
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              placeholder="https://example.com"
            />
          </div>
          <p className="mt-1.5 text-xs text-adm-text-tertiary">
            博主的个人网站地址，前台昵称点击可跳转
          </p>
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
              {saving ? "保存中..." : "保存资料"}
            </>
          )}
        </button>
      </form>

      {/* Password change */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-2xl border border-adm-border bg-adm-card p-5 shadow-sm"
      >
        <div className="mb-5 flex items-center gap-2">
          <Lock className="h-4 w-4 text-adm-text-tertiary" />
          <h3 className="text-sm font-semibold text-adm-text">修改密码</h3>
        </div>

        <div className="mb-4">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            原密码
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type={showOldPassword ? "text" : "password"}
              value={password.oldPassword}
              onChange={(e) =>
                setPassword({ ...password, oldPassword: e.target.value })
              }
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-10 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              required
            />
            <button
              type="button"
              onClick={() => setShowOldPassword(!showOldPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-adm-text-tertiary hover:text-adm-text-secondary"
            >
              {showOldPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <div className="mb-4">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            新密码
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type={showNewPassword ? "text" : "password"}
              value={password.newPassword}
              onChange={(e) =>
                setPassword({ ...password, newPassword: e.target.value })
              }
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-10 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              required
              minLength={6}
            />
            <button
              type="button"
              onClick={() => setShowNewPassword(!showNewPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-adm-text-tertiary hover:text-adm-text-secondary"
            >
              {showNewPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <div className="mb-6">
          <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
            确认新密码
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-adm-text-tertiary" />
            <input
              type={showNewPassword ? "text" : "password"}
              value={password.confirmPassword}
              onChange={(e) =>
                setPassword({ ...password, confirmPassword: e.target.value })
              }
              className="w-full rounded-xl border border-adm-border bg-adm-input py-2.5 pl-10 pr-3 text-sm text-adm-text transition-colors focus:border-adm-text-secondary focus:bg-adm-input-focus focus:outline-none focus:ring-1 focus:ring-adm-text-secondary"
              required
              minLength={6}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={changingPassword}
          className="flex items-center gap-2 rounded-xl border border-adm-border bg-adm-card px-5 py-2.5 text-sm font-medium text-adm-text transition-colors hover:bg-adm-card-hover disabled:opacity-50"
        >
          <Lock className="h-4 w-4" />
          {changingPassword ? "修改中..." : "修改密码"}
        </button>
      </form>
      </div>
    </div>
  );
}
