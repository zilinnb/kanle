"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { useScrollActionsVisible } from "@/lib/use-scroll-actions-visible";

function SummaryBody({ summary }: { summary: string }) {
  return (
    <div className="space-y-2 text-[13px] leading-6 text-wechat-text-secondary">
      {summary.split(/\n+/).filter(Boolean).map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </div>
  );
}

export default function ArticleAISummary({ summary }: { summary: string }) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [forcedVisible, setForcedVisible] = useState(false);
  const forceHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visible = useScrollActionsVisible();

  useEffect(() => {
    return () => {
      if (forceHideTimer.current) clearTimeout(forceHideTimer.current);
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  if (!summary) return null;

  // 和夜间/白天按钮一致：操作后强制保持一段时间可见
  const keepButtonVisible = () => {
    setForcedVisible(true);
    if (forceHideTimer.current) clearTimeout(forceHideTimer.current);
    forceHideTimer.current = setTimeout(() => setForcedVisible(false), 3200);
  };

  const closeSheet = () => {
    if (closing) return;
    keepButtonVisible();
    setClosing(true);
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      setOpen(false);
      setClosing(false);
      keepButtonVisible();
    }, 230);
  };

  const openSheet = () => {
    if (open || closing) {
      closeSheet();
      return;
    }
    keepButtonVisible();
    setClosing(false);
    setOpen(true);
  };

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={openSheet}
        aria-label={open || closing ? "关闭 AI 概括" : "查看 AI 概括"}
        className={`misc-btn dock-bead z-40 transition-[opacity,transform] duration-[420ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] will-change-transform ${
          visible || open || closing || forcedVisible
            ? "translate-y-0 scale-100 opacity-100 dock-revealed"
            : "pointer-events-none translate-y-2 scale-90 opacity-0"
        }`}
        style={{
          position: "fixed",
          right: 12,
          bottom: "calc(env(safe-area-inset-bottom, 0px) + 8.25rem)",
        }}
      >
        <Sparkles className="h-5 w-5" />
      </button>

      {(open || closing) && (
        <div
          className={`fixed inset-0 z-[70] flex items-end bg-black/45 ${
            closing
              ? "animate-[kanle-sheet-fade-out_0.22s_ease-in]"
              : "animate-[kanle-sheet-fade_0.2s_ease-out]"
          }`}
          onClick={closeSheet}
        >
          <div
            className={`max-h-[70vh] w-full overflow-y-auto rounded-t-2xl bg-wechat-white p-5 pb-8 ${
              closing
                ? "animate-[kanle-sheet-down_0.22s_ease-in]"
                : "animate-[kanle-sheet-up_0.28s_cubic-bezier(0.22,1,0.36,1)]"
            }`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-wechat-text">
                <Sparkles className="h-4 w-4 text-wechat-nickname" />
                AI 概括
              </h3>
              <button
                type="button"
                onClick={closeSheet}
                className="rounded-full p-1.5 text-wechat-time hover:bg-wechat-hover"
                aria-label="关闭"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <SummaryBody summary={summary} />
          </div>
        </div>
      )}
    </div>
  );
}
