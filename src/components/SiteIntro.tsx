"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

const TYPE_INTERVAL = 68;
const REPLY_HOLD = 950;

type IntroStep = "typing" | "reply" | "reveal" | "done";

function firstFive(text: string): string {
  const clean = (text || "")
    .replace(/^[：:\s]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  return `${Array.from(clean).slice(0, 5).join("") || "内容"}...`;
}

type IntroMessage = { text: string; underlineFrom?: number };

/** 根据当前完整页面生成消息文案 */
function buildIntroText(): IntroMessage {
  const path = window.location.pathname;
  if (path === "/") return { text: "打开朋友圈" };
  if (path.startsWith("/archives")) return { text: "打开归档" };

  const hash = decodeURIComponent(window.location.hash || "");
  if (hash.startsWith("#comment-")) {
    const commentEl = document.getElementById(hash.slice(1));
    const contentEl = commentEl?.querySelector<HTMLElement>("[data-comment-content]");
    return { text: `打开${firstFive((contentEl?.textContent || "").trim())}评论` };
  }

  const title = (document.title || "").trim();
  if (path.startsWith("/articles/") || path.startsWith("/moments/")) {
    // “打开”两个字正常显示，后面的标题/内容用虚线下划线
    return { text: `打开${firstFive(title)}`, underlineFrom: 2 };
  }
  return { text: `打开${firstFive(title)}` };
}

/**
 * 完整加载页面时的对话进入动画：
 * 用户消息根据当前页面打字输出，AI 只回复一个呼吸点，然后从点展开页面。
 * 仅完整刷新/直接打开时出现，客户端路由（骨架屏）不触发。
 */
export default function SiteIntro() {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin") ?? false;
  const [step, setStep] = useState<IntroStep>("typing");
  const [typed, setTyped] = useState("");
  const [introText, setIntroText] = useState("");
  const [underlineFrom, setUnderlineFrom] = useState<number | null>(null);
  const [pageReady, setPageReady] = useState(false);
  const dotRef = useRef<HTMLSpanElement>(null);

  // 生成当前页面对应的消息；评论内容需要等 DOM 出现。
  useEffect(() => {
    if (isAdmin) {
      document.documentElement.classList.remove("site-intro-active", "site-intro-revealing");
      setStep("done");
      return;
    }

    // 只有完整加载/刷新时 head 内联脚本才会加 site-intro-active。
    // Ajax 导航若让根组件重新挂载，class 已被移除，不会再播放。
    if (!document.documentElement.classList.contains("site-intro-active")) {
      setStep("done");
      return;
    }

    let cancelled = false;
    let resolveTimer: ReturnType<typeof setTimeout> | null = null;
    const startedAt = performance.now();

    const resolve = () => {
      if (cancelled) return;
      const message = buildIntroText();
      setIntroText(message.text);
      setUnderlineFrom(message.underlineFrom ?? null);
      // 评论锚点/动态标题可能在首屏后才出现；在前 900ms 内持续校正。
      if (performance.now() - startedAt < 2400) {
        resolveTimer = setTimeout(resolve, 120);
      }
    };

    // 等一帧，确保 App Router 的 hash 和首屏 DOM 已就绪
    resolveTimer = setTimeout(resolve, 80);
    return () => {
      cancelled = true;
      if (resolveTimer) clearTimeout(resolveTimer);
    };
  }, [isAdmin]);

  // 打字机只打字，不产生 AI 文本
  useEffect(() => {
    if (!introText) return;
    let index = 0;
    let replyTimer: ReturnType<typeof setTimeout> | null = null;
    setTyped("");
    setStep("typing");

    const typeTimer = setInterval(() => {
      index += 1;
      setTyped(Array.from(introText).slice(0, index).join(""));
      if (index >= Array.from(introText).length) {
        clearInterval(typeTimer);
        replyTimer = setTimeout(() => setStep("reply"), 420);
      }
    }, TYPE_INTERVAL);

    return () => {
      clearInterval(typeTimer);
      if (replyTimer) clearTimeout(replyTimer);
    };
  }, [introText]);

  // 等页面真正加载完成，避免展开后还是骨架
  useEffect(() => {
    if (isAdmin) return;
    if (document.readyState === "complete") {
      setPageReady(true);
      return;
    }
    const onLoad = () => setPageReady(true);
    window.addEventListener("load", onLoad, { once: true });
    const fallback = setTimeout(() => setPageReady(true), 3000);
    return () => {
      window.removeEventListener("load", onLoad);
      clearTimeout(fallback);
    };
  }, [isAdmin]);

  useEffect(() => {
    if (step !== "reply" || !pageReady) return;
    const root = document.documentElement;
    const dot = dotRef.current;
    if (dot) {
      const rect = dot.getBoundingClientRect();
      root.style.setProperty("--site-intro-x", `${rect.left + rect.width / 2}px`);
      root.style.setProperty("--site-intro-y", `${rect.top + rect.height / 2}px`);
    }

    const timer = setTimeout(() => {
      root.classList.add("site-intro-revealing");
      setStep("reveal");
    }, REPLY_HOLD);
    return () => clearTimeout(timer);
  }, [step, pageReady]);

  useEffect(() => {
    if (step !== "reveal") return;
    const timer = setTimeout(() => {
      const root = document.documentElement;
      root.classList.remove("site-intro-active", "site-intro-revealing");
      root.style.removeProperty("--site-intro-x");
      root.style.removeProperty("--site-intro-y");
      setStep("done");
    }, 2300);
    return () => clearTimeout(timer);
  }, [step]);

  if (isAdmin || step === "done") return null;
  const revealing = step === "reveal";
  const typedChars = Array.from(typed);
  const underlineIndex = underlineFrom ?? 0;
  const richTyped =
    underlineFrom !== null && typedChars.length > underlineIndex ? (
      <>
        <span>{typedChars.slice(0, underlineIndex).join("")}</span>
        <span className="site-intro-underline">
          {typedChars.slice(underlineIndex).join("")}
        </span>
      </>
    ) : (
      <span>{typed}</span>
    );

  return (
    <div aria-hidden="true" className={`site-intro ${revealing ? "site-intro--reveal" : ""}`}>
      <div className="site-intro-mask" />

      <div className="site-intro-chat">
        <div className="site-intro-row site-intro-row--user">
          <div className="site-intro-bubble site-intro-bubble--user">
            {richTyped}
            {step === "typing" && <span className="site-intro-cursor" />}
          </div>
        </div>

        {(step === "reply" || step === "reveal") && (
          <div className="site-intro-row site-intro-row--ai">
            <div className="site-intro-bubble site-intro-bubble--ai">
              <span ref={dotRef} className="site-intro-dot" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
