"use client";

import { useEffect } from "react";

/**
 * 统计代码在客户端注入，避免把 <script> 直接塞进 SSR 的 body 导致
 * React hydration 文本不匹配。localhost 下直接跳过，避免 51.la 403 污染本地控制台。
 */
export default function AnalyticsInjector({ code }: { code: string }) {
  useEffect(() => {
    if (!code) return;
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") return;

    const template = document.createElement("template");
    template.innerHTML = code;
    const scripts = Array.from(template.content.querySelectorAll("script"));
    const added: HTMLScriptElement[] = [];
    let cancelled = false;

    const appendInline = (text: string) => {
      if (cancelled) return;
      const el = document.createElement("script");
      el.text = text;
      document.body.appendChild(el);
      added.push(el);
    };

    (async () => {
      for (const original of scripts) {
        if (cancelled) return;
        const src = original.getAttribute("src");
        const text = original.textContent || "";
        if (src) {
          await new Promise<void>((resolve) => {
            const el = document.createElement("script");
            el.src = src;
            el.async = false;
            for (const attr of Array.from(original.attributes)) {
              if (attr.name !== "src" && attr.name !== "async") {
                el.setAttribute(attr.name, attr.value);
              }
            }
            el.onload = () => resolve();
            el.onerror = () => resolve();
            document.body.appendChild(el);
            added.push(el);
          });
        } else if (text) {
          appendInline(text);
        }
      }
    })();

    return () => {
      cancelled = true;
      added.forEach((el) => el.remove());
    };
  }, [code]);

  return null;
}
