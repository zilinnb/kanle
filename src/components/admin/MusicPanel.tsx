"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, X, Music, Upload, ImagePlus, Search, CheckCircle2, XCircle, Play, Pause } from "lucide-react";
import type { PostMusic } from "@/lib/mock-data";
import { MUSIC_PLUGIN_LABELS, MUSIC_SOURCE_LABELS } from "@/lib/mock-data";
import { uploadImage, toAbsoluteUrl, toHttps } from "@/lib/upload";
import LyricEditor from "@/components/LyricEditor";
import AdminModal from "./AdminModal";
import { getApiUrl } from "@/lib/api-fetch";

const API_URL = getApiUrl();
const PLATFORM_MAP = MUSIC_PLUGIN_LABELS;

interface MusicPanelProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (music: PostMusic) => void;
  initial?: PostMusic | null;
  token: string;
}

export default function MusicPanel({
  open,
  onClose,
  onConfirm,
  initial,
  token,
}: MusicPanelProps) {
  const [tab, setTab] = useState<"search" | "upload">(
    initial ? "upload" : "search"
  );
  // Search state
  const [plugins, setPlugins] = useState<{ platform: string; name: string }[]>([]);
  const [selectedPlatform, setSelectedPlatform] = useState("");
  const [activePlatform, setActivePlatform] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [loadingMusic, setLoadingMusic] = useState(false);

  // Upload state
  const [name, setName] = useState(initial?.name ?? "");
  const [artist, setArtist] = useState(initial?.artist ?? "");
  const [cover, setCover] = useState(initial?.cover ?? "");
  const [audioMode, setAudioMode] = useState<"file" | "url">(
    initial?.url ? "url" : "file"
  );
  const [audioUrl, setAudioUrl] = useState(initial?.url ?? "");
  const [audioName, setAudioName] = useState(initial?.name ?? "");
  const [lrc, setLrc] = useState(initial?.lrc ?? "");
  const [showLyric, setShowLyric] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [autoplay, setAutoplay] = useState(initial?.autoplay ?? false);

  const [error, setError] = useState("");
  // 搜索结果可用性检查：pending / ok / fail
  const [checkingKey, setCheckingKey] = useState("");
  const [availability, setAvailability] = useState<Record<string, "ok" | "fail">>({});
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [previewingKey, setPreviewingKey] = useState("");
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Fetch music sources
  useEffect(() => {
    if (!open || plugins.length > 0) return;
    fetch(`${API_URL}/music/sources`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data: { platform: string; name: string }[]) => {
        setPlugins(data);
        if (data.length > 0 && !selectedPlatform) {
          setSelectedPlatform(data[0].platform);
        }
      })
      .catch(() => {});
  }, [open, plugins.length, selectedPlatform]);

  // Reset when opening
  useEffect(() => {
    if (open && initial) {
      setName(initial.name ?? "");
      setArtist(initial.artist ?? "");
      setCover(initial.cover ?? "");
      setAudioUrl(initial.url ?? "");
      setAudioName(initial.name ?? "");
      setLrc(initial.lrc ?? "");
      setAutoplay(initial.autoplay ?? false);
      setAudioMode(initial.url ? "url" : "file");
      setTab("upload");
    } else if (open) {
      setName("");
      setArtist("");
      setCover("");
      setAudioUrl("");
      setAudioName("");
      setLrc("");
      setAutoplay(false);
      setAudioMode("file");
      setTab("search");
    }
    setError("");
    setResults([]);
    setActivePlatform("all");
    setKeyword("");
  }, [open, initial]);

  const handleSearch = async () => {
    const kw = keyword.trim();
    if (!kw || plugins.length === 0) return;
    setSearching(true);
    setError("");
    setResults([]);
    setActivePlatform("all");
    try {
      // 不再让用户选择音源插件；后端启用多少插件，就并行搜索多少，
      // 结果按平台分组展示（网易云 / QQ / 酷狗 / 酷我 ...）。
      const settled = await Promise.allSettled(
        plugins.map(async (plugin) => {
          const res = await fetch(
            `${API_URL}/music/search?platform=${encodeURIComponent(plugin.platform)}&keyword=${encodeURIComponent(kw)}&page=1&type=music`,
            { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }
          );
          const data = res.ok ? await res.json() : null;
          return {
            platform: plugin.platform,
            sourceName: plugin.name,
            items: Array.isArray(data?.data) ? data.data : [],
          };
        })
      );
      const merged = settled.flatMap((entry) =>
        entry.status === "fulfilled"
          ? entry.value.items.map((item: any) => ({
              ...item,
              __platform: entry.value.platform,
              __sourceName: entry.value.sourceName,
              __sourceKey: item.source || String(item.id || "").split("|")[0] || item.sourceLabel || entry.value.platform,
              __sourceLabel:
                item.sourceLabel ||
                MUSIC_SOURCE_LABELS[item.source] || MUSIC_SOURCE_LABELS[String(item.id || "").split("|")[0]] ||
                item.source ||
                entry.value.sourceName,
            }))
          : []
      );
      setResults(merged);
      if (merged.length === 0) setError("未找到相关歌曲");
    } catch {
      setError("网络错误");
    } finally {
      setSearching(false);
    }
  };

  const buildPreviewBody = (item: any) => {
    const standardFields = new Set([
      "id", "platform", "title", "artist", "album", "artwork", "url", "lrc", "rawLrc", "duration",
      "__platform", "__sourceName", "__sourceKey", "__sourceLabel",
    ]);
    const platform = item.__platform || selectedPlatform;
    const extra: Record<string, any> = {};
    for (const [k, v] of Object.entries(item)) {
      if (!standardFields.has(k) && v != null && v !== "") {
        extra[k] = v;
      }
    }
    return {
      id: String(item.id),
      platform,
      extra,
      title: item.title,
      artist: item.artist,
      artwork: item.artwork,
      album: item.album,
    };
  };

  const resultKey = (item: any) =>
    `${item.__platform || selectedPlatform}-${String(item.id)}`;

  /** 解析音源地址，返回可用于试听的地址；无地址则视为不可用 */
  const checkSong = async (item: any): Promise<string | null> => {
    const key = resultKey(item);
    if (checkingKey) return null;
    setCheckingKey(key);
    try {
      const res = await fetch(`${API_URL}/music/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(buildPreviewBody(item)),
      });
      if (!res.ok) {
        setAvailability((prev) => ({ ...prev, [key]: "fail" }));
        return null;
      }
      const data = await res.json();
      const url = toHttps(String(data.mp3url || data.url || ""));
      if (!url) {
        setAvailability((prev) => ({ ...prev, [key]: "fail" }));
        return null;
      }
      setPreviewUrls((prev) => ({ ...prev, [key]: url }));
      setAvailability((prev) => ({ ...prev, [key]: "ok" }));
      return url;
    } catch {
      setAvailability((prev) => ({ ...prev, [key]: "fail" }));
      return null;
    } finally {
      setCheckingKey("");
    }
  };

  /** 搜索结果试听 */
  const togglePreview = async (item: any) => {
    const key = resultKey(item);
    let audio = previewAudioRef.current;
    if (!audio) {
      audio = new Audio();
      audio.preload = "auto";
      previewAudioRef.current = audio;
      audio.addEventListener("ended", () => setPreviewingKey(""));
      audio.addEventListener("error", () => {
        setPreviewingKey("");
        setAvailability((prev) => ({ ...prev, [key]: "fail" }));
      });
    }
    if (previewingKey === key && !audio.paused) {
      audio.pause();
      setPreviewingKey("");
      return;
    }
    const url = previewUrls[key] || (await checkSong(item));
    if (!url) return;
    audio.pause();
    audio.src = url;
    audio.currentTime = 0;
    try {
      await audio.play();
      setPreviewingKey(key);
    } catch {
      setPreviewingKey("");
    }
  };

  // 搜索完成后自动检查所有结果（不需要手动点检查）
  const autoCheckedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!open || results.length === 0) return;
    let cancelled = false;
    void (async () => {
      for (const item of results.slice(0, 40)) {
        if (cancelled) return;
        const key = resultKey(item);
        if (autoCheckedRef.current.has(key)) continue;
        autoCheckedRef.current.add(key);
        await checkSong(item);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, open]);

  useEffect(() => {
    return () => {
      previewAudioRef.current?.pause();
      previewAudioRef.current = null;
    };
  }, []);

  const handlePickSong = async (item: any) => {
    setLoadingMusic(true);
    setError("");
    try {
      const standardFields = new Set([
        "id", "platform", "title", "artist", "album", "artwork", "url", "lrc", "rawLrc", "duration",
        "__platform", "__sourceName", "__sourceKey", "__sourceLabel",
      ]);
      const platform = item.__platform || selectedPlatform;
      const extra: Record<string, any> = {};
      for (const [k, v] of Object.entries(item)) {
        if (!standardFields.has(k) && v != null && v !== "") {
          extra[k] = v;
        }
      }
      const res = await fetch(`${API_URL}/music/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          id: String(item.id),
          platform,
          extra,
          title: item.title,
          artist: item.artist,
          artwork: item.artwork,
          album: item.album,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const finalExtra =
          Object.keys(extra).length > 0 ? extra : (data.extra || undefined);
        onConfirm({
          name: item.title || data.name || "音乐",
          artist: item.artist || data.author || "",
          cover: item.artwork || data.cover || "",
          url: data.mp3url || "",
          source: "musicfree",
          platform,
          musicId: String(item.id),
          extra: finalExtra,
          autoplay,
        });
      } else {
        const err = await res.json().catch(() => ({ message: "获取失败" }));
        setError(err.message || "获取歌曲失败");
      }
    } catch {
      setError("网络错误");
    } finally {
      setLoadingMusic(false);
    }
  };

  const handleUploadAudio = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setUploadingAudio(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("audio", file);
      const res = await fetch(`${API_URL}/upload/audio`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        setAudioUrl(data.url);
        setAudioName(file.name);
        if (!name) setName(file.name.replace(/\.[^.]+$/, ""));
      } else {
        const err = await res.json().catch(() => ({}));
        setError(err.message || "上传失败");
      }
    } catch {
      setError("网络错误，上传失败");
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleUploadCover = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setUploadingCover(true);
    setError("");
    try {
      const url = await uploadImage(file, token);
      setCover(url);
    } catch (e: any) {
      setError(e.message || "封面上传失败");
    } finally {
      setUploadingCover(false);
    }
  };

  const handleConfirmUpload = () => {
    const url = audioMode === "file" ? audioUrl : audioUrl.trim();
    if (!url) {
      setError("请上传音频文件或输入音频直链");
      return;
    }
    onConfirm({
      name: name || "未知歌曲",
      artist: artist || "未知艺术家",
      cover,
      url,
      source: "upload",
      lrc: lrc || undefined,
      autoplay,
    });
  };

  const resultGroups = Object.entries(
    results.reduce<Record<string, any[]>>((groups, item) => {
      const platform = item.__sourceKey || item.__platform || selectedPlatform || "unknown";
      (groups[platform] ||= []).push(item);
      return groups;
    }, {})
  );
  const visibleGroups =
    activePlatform === "all"
      ? resultGroups
      : resultGroups.filter(([platform]) => platform === activePlatform);

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={initial ? "编辑音乐" : "添加音乐"}
      footer={
        tab === "upload" ? (
          <>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-adm-border px-4 py-2 text-sm text-adm-text-secondary transition-colors hover:bg-adm-card-hover"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleConfirmUpload}
              disabled={audioMode === "file" ? !audioUrl : !audioUrl.trim()}
              className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-700 disabled:opacity-40 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
            >
              确认
            </button>
          </>
        ) : undefined
      }
    >
      {/* Tabs */}
      <div className="mb-4 flex border-b border-adm-border">
        <button
          type="button"
          onClick={() => setTab("search")}
          className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
            tab === "search"
              ? "border-b-2 border-gray-900 text-adm-text dark:border-white dark:text-gray-200"
              : "text-adm-text-tertiary"
          }`}
        >
          搜索
        </button>
        <button
          type="button"
          onClick={() => setTab("upload")}
          className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
            tab === "upload"
              ? "border-b-2 border-gray-900 text-adm-text dark:border-white dark:text-gray-200"
              : "text-adm-text-tertiary"
          }`}
        >
          上传音乐
        </button>
      </div>

      {/* 自动播放开关（搜索/上传通用） */}
      <div className="mb-3 flex cursor-pointer items-center justify-between rounded-lg bg-adm-input px-3 py-2" onClick={() => setAutoplay((v) => !v)}>
        <span className="text-xs font-medium text-adm-text-secondary">
          进入文章自动播放
        </span>
        <span
          role="switch"
          aria-checked={autoplay}
          className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
            autoplay ? "bg-gray-900 dark:bg-white" : "bg-gray-300 dark:bg-gray-600"
          }`}
        >
          <span
            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
              autoplay ? "translate-x-4" : "translate-x-0.5"
            }`}
          />
        </span>
      </div>

      {/* Body content */}
      <div>
        {error && (
          <p className="mb-3 text-xs text-red-500">{error}</p>
        )}

          {/* Search Tab */}
          {tab === "search" && (
            <div className="flex flex-col gap-3">
              {plugins.length === 0 ? (
                <p className="py-8 text-center text-xs text-adm-text-tertiary">
                  暂无可用音源，请先在后台「音乐管理」安装并启用插件
                </p>
              ) : (
                <>
                  <p className="text-[11px] text-adm-text-tertiary">
                    已加载 {plugins.length} 个音源 · 搜索后按平台分类
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !searching) handleSearch();
                      }}
                      placeholder="搜索歌曲、歌手"
                      className="flex-1 rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text placeholder:text-adm-text-tertiary focus:border-gray-400 focus:outline-none dark:focus:border-gray-500"
                    />
                    <button
                      type="button"
                      onClick={handleSearch}
                      disabled={searching || !keyword.trim()}
                      className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-700 disabled:opacity-40 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
                    >
                      {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                    </button>
                  </div>

                  {/* Results */}
                  <div className="space-y-1">
                    {searching && (
                      <div className="space-y-2">
                        {[...Array(4)].map((_, i) => (
                          <div key={i} className="flex items-center gap-2.5 p-2">
                            <div className="h-10 w-10 shrink-0 animate-pulse rounded bg-adm-input" />
                            <div className="flex-1 space-y-1">
                              <div className="h-3 w-3/4 animate-pulse rounded bg-adm-input" />
                              <div className="h-2.5 w-1/2 animate-pulse rounded bg-adm-input" />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {!searching && resultGroups.length > 0 && (
                      <div className="space-y-4">
                        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                          <button
                            type="button"
                            onClick={() => setActivePlatform("all")}
                            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                              activePlatform === "all"
                                ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                                : "bg-adm-input text-adm-text-secondary hover:bg-adm-card-hover"
                            }`}
                          >
                            全部 {results.length}
                          </button>
                          {resultGroups.map(([platform, items]) => (
                            <button
                              key={platform}
                              type="button"
                              onClick={() => setActivePlatform(platform)}
                              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                                activePlatform === platform
                                  ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                                  : "bg-adm-input text-adm-text-secondary hover:bg-adm-card-hover"
                              }`}
                            >
                              {items[0]?.__sourceLabel || PLATFORM_MAP[platform] || items[0]?.__sourceName || platform} {items.length}
                            </button>
                          ))}
                        </div>
                        {visibleGroups.map(([platform, items]) => (
                          <div key={platform}>
                            <div className="mb-1.5 flex items-center gap-2 px-1">
                              <span className="text-xs font-semibold text-adm-text">
                                {items[0]?.__sourceLabel || PLATFORM_MAP[platform] || items[0]?.__sourceName || platform}
                              </span>
                              <span className="text-[10px] text-adm-text-tertiary">
                                {items.length} 首
                              </span>
                            </div>
                            <div className="space-y-1">
                              {items.map((item, i) => {
                                const key = resultKey(item);
                                const state = availability[key];
                                const checking = checkingKey === key;
                                return (
                                  <div
                                    key={`${platform}-${item.id}-${i}`}
                                    className="flex items-center gap-1 rounded-lg pr-1 transition-colors hover:bg-adm-card-hover"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => handlePickSong(item)}
                                      disabled={loadingMusic}
                                      className="flex min-w-0 flex-1 items-center gap-2.5 p-2 text-left disabled:opacity-50"
                                    >
                                      {item.artwork ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                          src={toHttps(item.artwork)}
                                          alt=""
                                          className="h-10 w-10 shrink-0 rounded object-cover"
                                        />
                                      ) : (
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-adm-input">
                                          <Music className="h-4 w-4 text-adm-text-tertiary" />
                                        </div>
                                      )}
                                      <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm text-adm-text">{item.title}</p>
                                        <p className="truncate text-xs text-adm-text-tertiary">
                                          {item.artist}
                                          {item.album ? ` · ${item.album}` : ""}
                                        </p>
                                      </div>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => togglePreview(item)}
                                      disabled={checking && previewingKey !== key}
                                      title={previewingKey === key ? "暂停试听" : "试听"}
                                      className={`flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                                        previewingKey === key
                                          ? "text-[#07c160] hover:bg-emerald-50 dark:hover:bg-emerald-500/10"
                                          : "text-adm-text-tertiary hover:bg-adm-card-hover hover:text-adm-text-secondary"
                                      }`}
                                    >
                                      {checking && previewingKey !== key ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : previewingKey === key ? (
                                        <Pause className="h-3.5 w-3.5" />
                                      ) : (
                                        <Play className="h-3.5 w-3.5" />
                                      )}
                                      {previewingKey === key ? "暂停" : "试听"}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => checkSong(item)}
                                      disabled={!!checkingKey}
                                      title="检查这首歌是否真的可以播放"
                                      className={`flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                                        state === "ok"
                                          ? "text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
                                          : state === "fail"
                                            ? "text-red-500 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                                            : "text-adm-text-tertiary hover:bg-adm-card-hover hover:text-adm-text-secondary"
                                      }`}
                                    >
                                      {checking ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : state === "ok" ? (
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                      ) : state === "fail" ? (
                                        <XCircle className="h-3.5 w-3.5" />
                                      ) : (
                                        <Search className="h-3.5 w-3.5" />
                                      )}
                                      {checking ? "检查中" : state === "ok" ? "可用" : state === "fail" ? "不可用" : "检查"}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Upload Tab */}
          {tab === "upload" && (
            <div className="space-y-4">
              {/* Cover */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
                  歌曲封面（可选）
                </label>
                {cover ? (
                  <div className="relative inline-block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={toAbsoluteUrl(cover)}
                      alt="封面预览"
                      className="h-24 w-24 rounded-lg object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setCover("")}
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                      aria-label="移除封面"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <label className="block">
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        handleUploadCover(e.target.files);
                        e.target.value = "";
                      }}
                    />
                    <div className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-adm-border transition-colors hover:border-gray-400">
                      {uploadingCover ? (
                        <Loader2 className="h-6 w-6 animate-spin text-adm-text-tertiary" />
                      ) : (
                        <>
                          <ImagePlus className="h-6 w-6 text-adm-text-tertiary" />
                          <span className="mt-1 text-[10px] text-adm-text-tertiary">封面</span>
                        </>
                      )}
                    </div>
                  </label>
                )}
              </div>

              {/* Name */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
                  歌曲名称
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="歌曲名称"
                  className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text placeholder:text-adm-text-tertiary focus:border-gray-400 focus:outline-none dark:focus:border-gray-500"
                />
              </div>

              {/* Artist */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
                  艺术家
                </label>
                <input
                  type="text"
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  placeholder="歌手名"
                  className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text placeholder:text-adm-text-tertiary focus:border-gray-400 focus:outline-none dark:focus:border-gray-500"
                />
              </div>

              {/* Audio source */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-adm-text-secondary">
                  音频来源
                </label>
                <div className="mb-2 flex gap-1 rounded-lg bg-adm-input p-0.5">
                  <button
                    type="button"
                    onClick={() => setAudioMode("file")}
                    className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                      audioMode === "file"
                        ? "bg-white text-adm-text dark:bg-white/10 dark:text-gray-200"
                        : "text-adm-text-tertiary"
                    }`}
                  >
                    上传文件
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudioMode("url")}
                    className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                      audioMode === "url"
                        ? "bg-white text-adm-text dark:bg-white/10 dark:text-gray-200"
                        : "text-adm-text-tertiary"
                    }`}
                  >
                    直链 URL
                  </button>
                </div>

                {audioMode === "file" ? (
                  audioUrl ? (
                    <div className="flex items-center justify-between rounded-lg border border-adm-border bg-adm-input px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <Music className="h-4 w-4 shrink-0 text-adm-text-tertiary" />
                        <span className="truncate text-sm text-adm-text">
                          {audioName || "音频已上传"}
                        </span>
                      </div>
                      <label className="shrink-0 cursor-pointer text-xs text-adm-text-secondary hover:text-adm-text">
                        重新上传
                        <input
                          type="file"
                          accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/aac"
                          className="hidden"
                          onChange={(e) => {
                            handleUploadAudio(e.target.files);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                  ) : (
                    <label className="block">
                      <input
                        type="file"
                        accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/aac"
                        className="hidden"
                        onChange={(e) => {
                          handleUploadAudio(e.target.files);
                          e.target.value = "";
                        }}
                      />
                      <div className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-adm-border py-6 transition-colors hover:border-gray-400">
                        {uploadingAudio ? (
                          <Loader2 className="h-8 w-8 animate-spin text-adm-text-tertiary" />
                        ) : (
                          <>
                            <Upload className="h-7 w-7 text-adm-text-tertiary" />
                            <p className="mt-1.5 text-sm text-adm-text-tertiary">
                              点击上传音乐文件
                            </p>
                            <p className="mt-0.5 text-[11px] text-adm-text-tertiary">
                              支持 MP3/WAV/OGG/AAC，最大 20MB
                            </p>
                          </>
                        )}
                      </div>
                    </label>
                  )
                ) : (
                  <input
                    type="url"
                    value={audioUrl}
                    onChange={(e) => setAudioUrl(e.target.value)}
                    placeholder="https://example.com/song.mp3"
                    className="w-full rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text placeholder:text-adm-text-tertiary focus:border-gray-400 focus:outline-none dark:focus:border-gray-500"
                  />
                )}
              </div>

              {/* Lyrics */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowLyric((v) => !v)}
                  className="flex w-full items-center justify-between rounded-lg bg-adm-input px-3 py-2 text-xs font-medium text-adm-text-secondary transition-colors hover:bg-adm-card-hover"
                >
                  <span className="flex items-center gap-1.5">
                    <Music className="h-3.5 w-3.5" />
                    编辑歌词
                    {lrc && (
                      <span className="rounded-full bg-gray-500/15 px-1.5 py-0.5 text-[10px] text-adm-text-secondary">
                        已编辑
                      </span>
                    )}
                  </span>
                  <span className="text-[10px]">{showLyric ? "收起" : "展开"}</span>
                </button>
                {showLyric && (
                  <div className="mt-2">
                    <LyricEditor
                      audioUrl={audioMode === "file" ? audioUrl : audioUrl.trim()}
                      value={lrc}
                      onChange={setLrc}
                    />
                  </div>
                )}
              </div>
            </div>
          )}
      </div>
    </AdminModal>
  );
}
