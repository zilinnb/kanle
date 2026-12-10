"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Info, X } from "lucide-react";
import { useSiteSettings } from "@/lib/site-settings-store";

function normalizeHost(value: string): string {
  const raw = (value || "").trim();
  if (!raw) return "";
  try {
    const url = raw.includes("://") ? new URL(raw) : new URL(`https://${raw}`);
    return url.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * 站外链接确认弹窗。
 * 只拦截真正的外部域名；本站域名及其子域名（如 *.kanle.net）直接放行。
 */
export default function ExternalLinkGuard() {
  const siteDomain = useSiteSettings((s) => s.domain);
  const [pendingUrl, setPendingUrl] = useState("");
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeModal = useCallback(() => {
    if (closing) return;
    setClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setOpen(false);
      setClosing(false);
      setPendingUrl("");
    }, 220);
  }, [closing]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href") || "";
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        /^(mailto:|tel:|javascript:|blob:|data:)/i.test(rawHref)
      ) {
        return;
      }

      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") return;

      const currentHost = window.location.hostname.toLowerCase();
      const allowedBases = new Set<string>([
        currentHost.replace(/^www\./, ""),
        "localhost",
        "127.0.0.1",
      ]);
      const envHost = normalizeHost(process.env.NEXT_PUBLIC_SITE_URL || "");
      if (envHost) allowedBases.add(envHost);
      const configuredHost = normalizeHost(siteDomain);
      if (configuredHost) allowedBases.add(configuredHost);

      const targetHost = url.hostname.toLowerCase().replace(/^www\./, "");
      const allowed = Array.from(allowedBases).some((base) => {
        if (!base) return false;
        if (/^\d+\.\d+\.\d+\.\d+$/.test(base)) {
          return targetHost === base || currentHost === base;
        }
        return targetHost === base || targetHost.endsWith(`.${base}`);
      });
      if (allowed) return;

      event.preventDefault();
      event.stopPropagation();
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      setClosing(false);
      setPendingUrl(url.href);
      setOpen(true);
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [siteDomain]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, closeModal]);

  if (!open) return null;

  const openLink = () => {
    if (!pendingUrl) return;
    // 用户点击后立即打开新标签，避免被浏览器拦截
    window.open(pendingUrl, "_blank", "noopener,noreferrer");
    closeModal();
  };

  return (
    <div
      className={`external-link-backdrop fixed inset-0 z-[10050] flex items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center sm:px-5 ${
        closing ? "external-link-backdrop-out" : "external-link-backdrop-in"
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="即将离开本站"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeModal();
      }}
    >
      <div
        className={`external-link-panel relative flex w-full max-w-none flex-col rounded-t-[22px] bg-white px-6 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] pt-3 text-center shadow-2xl dark:bg-[#2a2a30] sm:max-w-[380px] sm:rounded-2xl sm:pb-5 sm:pt-6 ${
          closing ? "external-link-panel-out" : "external-link-panel-in"
        }`}
      >
        {/* 手机端拖动条 */}
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-black/10 dark:bg-white/15 sm:hidden" />

        <button
          type="button"
          onClick={closeModal}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-wechat-time transition-colors hover:bg-black/5 hover:text-wechat-text dark:hover:bg-white/10"
          aria-label="关闭"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mx-auto mt-1 flex h-14 w-14 items-center justify-center rounded-full bg-[#1296db] text-white sm:mt-0">
          <Info className="h-8 w-8" />
        </div>

        <h3 className="mt-4 text-[17px] font-semibold text-wechat-text dark:text-gray-100">
          将要访问
        </h3>

        <p className="mt-3 break-all text-[13px] leading-[1.6] text-wechat-time">
          {pendingUrl}
        </p>

        <p className="mt-2 text-[13px] leading-[1.7] text-wechat-text/80 dark:text-gray-300">
          您即将跳转上面这个链接，请确认是否继续访问。
        </p>

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={closeModal}
            className="h-10 flex-1 rounded-lg bg-wechat-bubble text-[14px] text-wechat-text transition-opacity hover:opacity-80 dark:bg-white/10 dark:text-gray-200"
          >
            取消
          </button>
          <button
            type="button"
            onClick={openLink}
            className="h-10 flex-1 rounded-lg bg-wechat-nickname text-[14px] font-medium text-white transition-opacity hover:opacity-90"
          >
            继续访问
          </button>
        </div>
      </div>
    </div>
  );
}
