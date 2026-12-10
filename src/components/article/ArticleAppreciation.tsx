"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ThumbsUp, X } from "lucide-react";
import { getImageUrl } from "@/lib/site-settings-store";
import { useExitAnimation } from "@/lib/use-exit-animation";

interface ArticleAppreciationProps {
  qr: string;
  text: string;
}

/**
 * 文章底部“喜欢作者”赞赏按钮。
 * 样式对齐微信公众号文章底部赞赏入口：珊瑚红按钮 + 下方自定义咖啡文案。
 */
export default function ArticleAppreciation({
  qr,
  text,
}: ArticleAppreciationProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { closing, handleClose } = useExitAnimation(() => setOpen(false), 200);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, handleClose]);

  if (!qr) return null;

  return (
    <>
      <div className="mb-8 mt-10 flex flex-col items-center">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-11 w-auto min-w-[190px] max-w-[280px] items-center justify-center gap-1.5 rounded-[7px] bg-[#fa5151] px-7 text-[15px] font-semibold text-white shadow-[0_2px_8px_rgba(250,81,81,0.14)] transition-[transform,filter] duration-150 hover:brightness-105 active:scale-[0.985] active:brightness-95"
        >
          <ThumbsUp className="h-4 w-4" fill="currentColor" strokeWidth={1.6} />
          喜欢作者
        </button>
        <p className="mt-2.5 text-center text-[12px] leading-5 text-wechat-time md:text-[13px]">
          “ {text || "请我喝杯咖啡吧"} ”
        </p>
      </div>

      {mounted &&
        (open || closing) &&
        createPortal(
          <div
            className={`fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-5 backdrop-blur-[2px] ${
              closing ? "animate-overlay-out" : "animate-overlay-in"
            }`}
            onClick={handleClose}
          >
            <div
              className={`relative w-full max-w-[320px] rounded-2xl bg-wechat-white p-5 pb-6 text-center shadow-2xl dark:bg-[#232328] ${
                closing ? "animate-modal-out" : "animate-modal-in"
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={handleClose}
                aria-label="关闭"
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-wechat-time transition-colors hover:bg-wechat-hover hover:text-wechat-text"
              >
                <X className="h-4 w-4" />
              </button>
              <h3 className="mt-2 text-[16px] font-semibold text-wechat-text dark:text-white">
                喜欢作者
              </h3>
              <p className="mt-1 text-[12px] text-wechat-time">
                微信扫码支持一下
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getImageUrl(qr)}
                alt="赞赏收款码"
                className="mx-auto mt-4 h-[240px] w-[240px] rounded-lg object-contain"
              />
              <p className="mt-4 text-[13px] text-wechat-time">
                “ {text || "请我喝杯咖啡吧"} ”
              </p>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
