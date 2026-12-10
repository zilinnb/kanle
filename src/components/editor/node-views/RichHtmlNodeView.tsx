"use client";

import { useCallback, useEffect, useRef } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { sanitizeHtml } from "@/lib/sanitize";
import {
  clearRichInsertionCaret,
  setRichInsertionCaret,
} from "@/lib/rich-caret";

/**
 * 富文本块在编辑器内的可编辑预览。
 *
 * 外层由 ProseMirror 作为 atom 管理，内层 contentEditable 负责直接增删文字。
 * 编辑结果会写回 node.attrs.html（保存时仍是完整 HTML），
 * 这样秀米/公众号排版不用被 ProseMirror 拆散，同时又能直接改字。
 */
export default function RichHtmlNodeView({
  node,
  editor,
  getPos,
  updateAttributes,
  selected,
}: NodeViewProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const syncedHtmlRef = useRef("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const rawHtml = String(node.attrs.html || node.textContent || "");

  // 外部内容变化（例如重新加载文章）时刷新预览；
  // 用户正在输入时不要覆盖光标。
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    if (rawHtml === syncedHtmlRef.current) return;
    // 插入图片/表格/影单时，富文本块会在光标处拆成前后两段；
    // 即使仍聚焦也要按新 node attrs 重绘，否则旧 DOM 会残留整段文字造成重复。
    el.innerHTML = sanitizeHtml(rawHtml);
    syncedHtmlRef.current = rawHtml;
  }, [rawHtml]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const syncToEditor = useCallback(() => {
    const el = contentRef.current;
    if (!el) return;
    const html = el.innerHTML;
    if (html === syncedHtmlRef.current) return;
    syncedHtmlRef.current = html;
    updateAttributes({ html });
  }, [updateAttributes]);

  const scheduleSync = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(syncToEditor, 320);
  }, [syncToEditor]);

  /**
   * 秀米富文本内部不会走 Tiptap 的 inputRules；
   * 这里补上常用 Markdown 行首快捷语法（标题/列表/引用/代码块）。
   */
  const applyMarkdownShortcut = useCallback((): boolean => {
    const el = contentRef.current;
    const selection = window.getSelection();
    if (!el || !selection || selection.rangeCount === 0) return false;
    const anchor = selection.anchorNode;
    if (!anchor || !el.contains(anchor)) return false;
    const anchorEl =
      anchor.nodeType === Node.ELEMENT_NODE
        ? (anchor as HTMLElement)
        : anchor.parentElement;
    if (!anchorEl) return false;

    let block: HTMLElement | null = anchorEl;
    while (block && block !== el) {
      if (
        ["P", "DIV", "SECTION", "ARTICLE", "BLOCKQUOTE", "LI"].includes(
          block.tagName
        )
      ) {
        break;
      }
      block = block.parentElement;
    }
    if (!block || block === el) return false;

    // 只处理行级块；如果块里还有别的段落/列表，说明是整段秀米容器，不能整体替换
    if (block.querySelector("p,div,section,article,blockquote,ul,ol,li,pre,h1,h2,h3,h4,h5,h6,table")) {
      return false;
    }
    const text = block.textContent || "";

    let match: RegExpMatchArray | null = null;
    let replacement: HTMLElement | null = null;

    if ((match = text.match(/^(#{1,3})\s*([\s\S]*)$/))) {
      replacement = document.createElement(`h${match[1].length}`);
      replacement.textContent = match[2];
    } else if ((match = text.match(/^>\s*([\s\S]*)$/))) {
      replacement = document.createElement("blockquote");
      const p = document.createElement("p");
      p.textContent = match[1];
      replacement.appendChild(p);
    } else if ((match = text.match(/^[-+*]\s*([\s\S]*)$/))) {
      replacement = document.createElement("ul");
      const li = document.createElement("li");
      li.textContent = match[1];
      replacement.appendChild(li);
    } else if ((match = text.match(/^(\d+)\.\s*([\s\S]*)$/))) {
      replacement = document.createElement("ol");
      replacement.setAttribute("start", match[1]);
      const li = document.createElement("li");
      li.textContent = match[2];
      replacement.appendChild(li);
    } else if (text === "```" || text.match(/^```[a-zA-Z]*\s*$/)) {
      replacement = document.createElement("pre");
      replacement.className = "macos-code-block";
      const code = document.createElement("code");
      replacement.appendChild(code);
    }

    if (!replacement) return false;
    block.replaceWith(replacement);

    const caret = document.createRange();
    const target =
      replacement.tagName === "PRE"
        ? replacement.querySelector("code") || replacement
        : replacement.querySelector("li, p") || replacement;
    caret.selectNodeContents(target);
    caret.collapse(false);
    selection.removeAllRanges();
    selection.addRange(caret);
    scheduleSync();
    return true;
  }, [scheduleSync]);

  // 记录富文本内部的光标位置，供“在光标处插入视频/音乐/图片”使用
  const captureCaret = useCallback(() => {
    const el = contentRef.current;
    const selection = window.getSelection();
    if (!el || !selection || selection.rangeCount === 0) return false;
    const anchor = selection.anchorNode;
    if (!anchor || !el.contains(anchor)) return false;
    const range = selection.getRangeAt(0);
    const pos = getPos();
    if (typeof pos !== "number") return;

    const beforeRange = document.createRange();
    const afterRange = document.createRange();
    try {
      beforeRange.selectNodeContents(el);
      beforeRange.setEnd(range.startContainer, range.startOffset);
      afterRange.selectNodeContents(el);
      afterRange.setStart(range.startContainer, range.startOffset);
    } catch {
      return;
    }
    const serialize = (fragment: DocumentFragment) => {
      const div = document.createElement("div");
      div.appendChild(fragment);
      return div.innerHTML;
    };

    setRichInsertionCaret({
      editor,
      nodePos: pos,
      beforeHtml: serialize(beforeRange.cloneContents()),
      afterHtml: serialize(afterRange.cloneContents()),
      contentEl: el,
      updatedAt: Date.now(),
    });
  }, [editor, getPos]);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const onSelectionChange = () => {
      const selection = window.getSelection();
      const anchor = selection?.anchorNode;
      if (anchor && el.contains(anchor)) {
        captureCaret();
        return;
      }
      // 光标移动到普通正文（富文本块之外）时，作废旧的光标位置
      const anchorEl =
        anchor && anchor.nodeType === Node.ELEMENT_NODE
          ? (anchor as HTMLElement)
          : anchor?.parentElement || null;
      if (anchorEl?.closest(".ProseMirror")) {
        clearRichInsertionCaret(editor);
      }
    };

    document.addEventListener("selectionchange", onSelectionChange);
    el.addEventListener("keyup", captureCaret);
    el.addEventListener("mouseup", captureCaret);
    el.addEventListener("input", captureCaret);
    return () => {
      document.removeEventListener("selectionchange", onSelectionChange);
      el.removeEventListener("keyup", captureCaret);
      el.removeEventListener("mouseup", captureCaret);
      el.removeEventListener("input", captureCaret);
      clearRichInsertionCaret(editor);
    };
  }, [captureCaret, editor]);

  return (
    <NodeViewWrapper
      as="div"
      className={`rich-html-node ${selected ? "is-selected" : ""}`}
      contentEditable={false}
      data-rich-html-node
    >
      <div
        ref={contentRef}
        className="article-rich-html rich-html-preview rich-html-editable"
        contentEditable
        suppressContentEditableWarning
        draggable={false}
        onDragStart={(e) => {
          // 禁止把富文本内部选中的文字拖到别处，避免复制出多余内容
          e.preventDefault();
        }}
        spellCheck={false}
        onMouseDown={(e) => {
          e.stopPropagation();
          // ProseMirror 的 NodeView 点击可能先 preventDefault，手动把焦点交给可编辑区
          requestAnimationFrame(() => contentRef.current?.focus());
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          requestAnimationFrame(() => contentRef.current?.focus());
        }}
        onKeyDown={(e) => {
          if (e.key !== " " || (e.nativeEvent as KeyboardEvent).isComposing) return;
          // 在富文本内部按空格时先判断行首 Markdown 标记，避免中文输入法吞掉 input 事件
          if (applyMarkdownShortcut()) e.preventDefault();
        }}
        onInput={(e) => {
          if (!(e.nativeEvent as InputEvent).isComposing) {
            applyMarkdownShortcut();
          }
          scheduleSync();
        }}
        onBlur={syncToEditor}
        title="可直接编辑这里的文字"
      />
    </NodeViewWrapper>
  );
}
