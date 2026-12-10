import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import RichHtmlNodeView from "../node-views/RichHtmlNodeView";

/**
 * 富文本块（秀米 / 微信公众号排版粘贴）。
 *
 * 保存为：
 * <div data-rich-html="true" data-rich-html-content="转义后的完整 HTML"></div>
 *
 * 编辑器里用 NodeView 实时渲染真实排版，同时允许直接编辑内部文字；
 * 文章详情页由 sanitizeHtml 展开这个块并统一消毒后显示。
 */
export const RichHtml = Node.create({
  name: "richHtml",
  group: "block",
  atom: true,
  // 富文本整体禁止拖动：拖拽 atom 会在 drop 时复制一份完整文章，造成内容重复
  draggable: false,
  selectable: true,

  addAttributes() {
    return {
      html: {
        default: "",
        parseHTML: (element: HTMLElement) =>
          element.getAttribute("data-rich-html-content") ||
          element.textContent ||
          "",
        renderHTML: (attributes: Record<string, unknown>) => ({
          "data-rich-html-content": attributes.html || "",
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-rich-html]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-rich-html": "true",
        contenteditable: "false",
        class: "rich-html-block",
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(RichHtmlNodeView, {
      // 富文本块内部是原生 contentEditable，ProseMirror 不要拦截点击/输入，
      // 否则用户点进去无法获得光标。
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        return !!target?.closest?.(".rich-html-editable");
      },
      ignoreMutation: () => true,
    });
  },
});
