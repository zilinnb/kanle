"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import Highlight from "@tiptap/extension-highlight";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import { TableKit } from "@tiptap/extension-table";
import { X } from "lucide-react";

import { CustomImage } from "./editor/nodes/custom-image";
import { InlineEmoji } from "./editor/nodes/inline-emoji";
import { MusicEmbed } from "./editor/nodes/music-embed";
import { VideoEmbed } from "./editor/nodes/video-embed";
import { DoubanEmbed } from "./editor/nodes/douban-embed";
import { ArticleEmbed } from "./editor/nodes/article-embed";
import { LinkCardNode } from "./editor/nodes/link-card";
import { RichHtml } from "./editor/nodes/rich-html";
import { Fragment } from "@tiptap/pm/model";
import type { Node as PMNode, ResolvedPos } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import { ImageGroup, countToLayout, layoutMaxImages, type ImageGroupItem, type ImageGroupLayout } from "./editor/nodes/image-group";
import { SlashCommand } from "./editor/slash-command/slash-command";
import { TrailingParagraph } from "./editor/extensions/trailing-paragraph";
import { CodeBlockExit } from "./editor/extensions/code-block-exit";
import { CodeBlock as CustomCodeBlock } from "./editor/nodes/code-block";
import Toolbar from "./editor/Toolbar";
import { EditorContext } from "./editor/editor-context";
import ArticlePicker from "./editor/ArticlePicker";
import { encodePayload, type ArticleEmbedData } from "./editor/embed-utils";

import LinkCardPanel from "./admin/LinkCardPanel";
import MusicPanel from "./admin/MusicPanel";
import VideoPanel from "./admin/VideoPanel";
import DoubanPicker from "./DoubanPicker";
import { uploadImage, toAbsoluteUrl } from "@/lib/upload";
import { markdownToHtml } from "@/lib/markdown";
import { normalizeInlineEmoji } from "@/lib/emoji";
import { sanitizeHtml } from "@/lib/sanitize";
import { localizePastedImages, shouldPasteAsRichHtml } from "@/lib/rich-html";
import {
  clearRichInsertionCaret,
  getRichInsertionCaret,
} from "@/lib/rich-caret";
import { useExitAnimation } from "@/lib/use-exit-animation";
import type { PostMusic, PostVideo, PostDouban, LinkCard } from "@/lib/mock-data";

// Re-export build functions for backwards compatibility (ArticleEditorPage imports these)
export {
  buildMusicEmbedHtml,
  buildVideoEmbedHtml,
  buildDoubanEmbedHtml,
  buildLinkCardHtml,
  buildArticleEmbedHtml,
} from "./editor/embed-utils";

interface ArticleEditorProps {
  value: string;
  onChange: (html: string) => void;
  token: string;
  placeholder?: string;
}

function findAdjacentImageGroup(state: { selection: { $from: ResolvedPos; node?: PMNode; from: number } }): { pos: number; node: PMNode } | null {
  const { selection } = state;

  // Case 1: imageGroup is selected as a NodeSelection
  if (selection.node && (selection as NodeSelection).node?.type?.name === "imageGroup") {
    return { pos: selection.from, node: (selection as NodeSelection).node };
  }

  const $from = selection.$from;

  // Case 2: cursor is in a text block adjacent to an imageGroup sibling
  // Walk up to find block container level (usually depth 1 = doc's direct child)
  for (let d = $from.depth; d >= 1; d--) {
    const index = $from.index(d);
    const parent = $from.node(d);
    const atBlockStart = $from.parentOffset === 0;
    const atBlockEnd = $from.parentOffset === $from.parent.content.size;

    // Previous sibling is imageGroup and cursor is at the start of current block
    if (atBlockStart && index > 0) {
      const prev = parent.child(index - 1);
      if (prev.type.name === "imageGroup") {
        return { pos: $from.before(d) - prev.nodeSize, node: prev };
      }
    }

    // Next sibling is imageGroup and cursor is at the end of current block
    if (atBlockEnd && index < parent.childCount - 1) {
      const next = parent.child(index + 1);
      if (next.type.name === "imageGroup") {
        return { pos: $from.after(d), node: next };
      }
    }
  }

  // Case 3: cursor is between blocks (nodeBefore/nodeAfter are block-level)
  const before = $from.nodeBefore;
  if (before && before.type.name === "imageGroup") {
    return { pos: $from.pos - before.nodeSize, node: before };
  }
  const after = $from.nodeAfter;
  if (after && after.type.name === "imageGroup") {
    return { pos: $from.pos, node: after };
  }

  return null;
}

export default function ArticleEditor({
  value,
  onChange,
  token,
  placeholder = "开始写作...",
}: ArticleEditorProps) {
  const [sourceMode, setSourceMode] = useState(false);
  const [sourceContent, setSourceContent] = useState(value);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const initializedRef = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Refs for use in editorProps (which are defined before editor is created)
  const tokenRef = useRef(token);
  tokenRef.current = token;

  // Panel states
  const [showLinkCardPanel, setShowLinkCardPanel] = useState(false);
  const [showMusicPanel, setShowMusicPanel] = useState(false);
  const [showVideoPanel, setShowVideoPanel] = useState(false);
  const [showDoubanPicker, setShowDoubanPicker] = useState(false);
  const [showArticlePicker, setShowArticlePicker] = useState(false);
  const [showMdImport, setShowMdImport] = useState(false);
  const [mdText, setMdText] = useState("");

  const { closing: mdClosing, handleClose: handleMdClose } = useExitAnimation(() => {
    setShowMdImport(false);
    setMdText("");
  }, 220);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        codeBlock: false,
      }),
      CustomCodeBlock,
      Underline,
      Link.extend({
        parseHTML() {
          return [{ tag: "a[href]:not(.link-card)" }];
        },
      }).configure({
        openOnClick: false,
        HTMLAttributes: {
          target: "_blank",
          rel: "noopener noreferrer",
        },
      }),
      CustomImage,
      InlineEmoji,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TableKit.configure({
        table: {
          HTMLAttributes: { class: "article-table" },
          resizable: false,
          renderWrapper: true,
          allowTableNodeSelection: true,
        },
      }),
      Placeholder.configure({
        placeholder: ({ node }) => {
          if (node.type.name === "codeBlock") return "输入代码... 按 Ctrl+Enter 退出";
          return placeholder;
        },
      }),
      MusicEmbed,
      VideoEmbed,
      DoubanEmbed,
      ArticleEmbed,
      LinkCardNode,
      RichHtml,
      ImageGroup,
      SlashCommand,
      TrailingParagraph,
      CodeBlockExit,
    ],
    content: normalizeInlineEmoji(value || ""),
    immediatelyRender: false,
    onUpdate: ({ editor }) => {
      onChangeRef.current(editor.getHTML());
    },
    editorProps: {
      handlePaste: (view, event: ClipboardEvent) => {
        const clipboardData = event.clipboardData;
        if (!clipboardData) return false;

        const items = clipboardData.items;
        const imageFiles: File[] = [];
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.type.startsWith("image/")) {
            const file = item.getAsFile();
            if (file) imageFiles.push(file);
          }
        }

        // 秀米 / 135 / 微信公众号的整篇复杂排版：
        // 作为独立的富文本块原样保留，避免 Tiptap 拆散 section 和样式。
        // 粘贴时把第三方图片转存到本站媒体库，避免原图床失效。
        if (imageFiles.length === 0) {
          const pasteHtml = clipboardData.getData("text/html");
          if (pasteHtml && shouldPasteAsRichHtml(pasteHtml)) {
            event.preventDefault();
            const tk = tokenRef.current;
            setUploading(true);
            void (async () => {
              try {
                const localized = tk
                  ? await localizePastedImages(pasteHtml, tk)
                  : pasteHtml;
                const safeHtml = sanitizeHtml(localized);
                if (!safeHtml.trim()) return;
                const { state } = view;
                const richNode = state.schema.nodes.richHtml.create({
                  html: safeHtml,
                });
                view.dispatch(
                  state.tr.replaceSelectionWith(richNode).scrollIntoView()
                );
              } finally {
                setUploading(false);
              }
            })();
            return true;
          }
          return false;
        }

        event.preventDefault();
        const tk = tokenRef.current;
        if (!tk) return true;

        setUploading(true);
        (async () => {
          try {
            const uploaded: ImageGroupItem[] = [];
            for (const file of imageFiles) {
              try {
                const url = await uploadImage(file, tk);
                uploaded.push({ src: url, alt: "" });
              } catch (err) {
                console.error("图片上传失败:", err);
              }
            }
            if (uploaded.length > 0) {
              const { state } = view;
              const adjacent = findAdjacentImageGroup(state);

              if (adjacent) {
                const existingImages: ImageGroupItem[] = adjacent.node.attrs.images || [];
                const layout: ImageGroupLayout = adjacent.node.attrs.layout || "triple";
                const maxImages = layoutMaxImages(layout);
                const remaining = maxImages - existingImages.length;
                if (remaining > 0) {
                  const toAdd = uploaded.slice(0, remaining);
                  const tr = state.tr.setNodeMarkup(adjacent.pos, undefined, {
                    ...adjacent.node.attrs,
                    images: [...existingImages, ...toAdd],
                  });
                  view.dispatch(tr);
                  return;
                }
              }

              const limited = uploaded.slice(0, 9);
              const layout = countToLayout(limited.length);
              const node = state.schema.nodes.imageGroup.create({
                images: limited,
                layout,
              });
              view.dispatch(state.tr.replaceSelectionWith(node));
            }
          } finally {
            setUploading(false);
          }
        })();
        return true;
      },
      handleDrop: (view, event: DragEvent) => {
        const dataTransfer = event.dataTransfer;
        if (!dataTransfer) return false;

        const files = dataTransfer.files;
        const imageFiles: File[] = [];
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          if (file.type.startsWith("image/")) {
            imageFiles.push(file);
          }
        }

        if (imageFiles.length === 0) return false;

        event.preventDefault();
        const tk = tokenRef.current;
        if (!tk) return true;

        setUploading(true);
        (async () => {
          try {
            const uploaded: ImageGroupItem[] = [];
            for (const file of imageFiles) {
              try {
                const url = await uploadImage(file, tk);
                uploaded.push({ src: url, alt: "" });
              } catch (err) {
                console.error("图片上传失败:", err);
              }
            }
            if (uploaded.length > 0) {
              const { state } = view;
              const dropPos = view.posAtCoords({ left: event.clientX, top: event.clientY });
              const $from = dropPos ? state.doc.resolve(dropPos.pos) : state.selection.$from;
              const adjacent = findAdjacentImageGroup({ selection: { $from, from: $from.pos } });

              if (adjacent) {
                const existingImages: ImageGroupItem[] = adjacent.node.attrs.images || [];
                const layout: ImageGroupLayout = adjacent.node.attrs.layout || "triple";
                const maxImages = layoutMaxImages(layout);
                const remaining = maxImages - existingImages.length;
                if (remaining > 0) {
                  const toAdd = uploaded.slice(0, remaining);
                  const tr = state.tr.setNodeMarkup(adjacent.pos, undefined, {
                    ...adjacent.node.attrs,
                    images: [...existingImages, ...toAdd],
                  });
                  view.dispatch(tr);
                  return;
                }
              }

              const limited = uploaded.slice(0, 9);
              const layout = countToLayout(limited.length);
              const node = state.schema.nodes.imageGroup.create({
                images: limited,
                layout,
              });
              view.dispatch(state.tr.replaceSelectionWith(node));
            }
          } finally {
            setUploading(false);
          }
        })();
        return true;
      },
    },
  });

  /**
   * 富文本块是可编辑的 atom；当光标还停留在被选中的富文本块上时，
   * 直接 insertContent 会把整个富文本块替换掉，导致文章消失。
   * 这里统一把插入位置改到富文本块之后，并补一个空段落。
   */
  const insertContentSafely = useCallback(
    (content: unknown) => {
      if (!editor) return;
      const { state, schema } = editor;
      const payload = content as any;

      const contentNode = (() => {
        if (payload?.type === "text") {
          const marks = (payload.marks || [])
            .map((mark: any) => schema.marks[mark.type]?.create(mark.attrs))
            .filter(Boolean);
          return schema.nodes.paragraph.create(
            null,
            schema.text(String(payload.text || ""), marks)
          );
        }
        return schema.nodeFromJSON(payload);
      })();

      // 光标位于富文本块内部：把富文本在光标处拆成前后两段，
      // 视频/音乐/图片插在中间，文章其余内容完整保留。
      const caret = getRichInsertionCaret(editor);
      if (caret) {
        const currentNode = state.doc.nodeAt(caret.nodePos);
        if (currentNode?.type.name === "richHtml") {
          const children: PMNode[] = [];
          if (caret.beforeHtml.trim()) {
            children.push(schema.nodes.richHtml.create({ html: caret.beforeHtml }));
          }
          children.push(contentNode);
          if (caret.afterHtml.trim()) {
            children.push(schema.nodes.richHtml.create({ html: caret.afterHtml }));
          } else {
            children.push(schema.nodes.paragraph.create());
          }
          const tr = state.tr.replaceWith(
            caret.nodePos,
            caret.nodePos + currentNode.nodeSize,
            Fragment.fromArray(children)
          );
          editor.view.dispatch(tr.scrollIntoView());
          clearRichInsertionCaret(editor);
          return;
        }
      }

      const selection = state.selection;
      // 选中任何块级节点时，不覆盖它，而是插到它后面
      if (selection instanceof NodeSelection) {
        editor
          .chain()
          .insertContentAt(selection.to, [contentNode.toJSON(), { type: "paragraph" }])
          .focus()
          .run();
        return;
      }
      editor.chain().focus().insertContent(contentNode.toJSON()).run();
    },
    [editor]
  );

  /**
   * 光标在秀米富文本内部时，表格/代码块必须走 insertContentSafely，
   * 先按光标把富文本拆成前后两段，再插入真正的 Tiptap 块节点。
   */
  const handleInsertRichBlock = useCallback(
    (kind: "table" | "codeBlock"): boolean => {
      if (!editor || !getRichInsertionCaret(editor)) return false;
      if (kind === "table") {
        const cell = (type: "tableHeader" | "tableCell") => ({
          type,
          content: [{ type: "paragraph" }],
        });
        const rows = Array.from({ length: 3 }, (_, r) => ({
          type: "tableRow",
          content: Array.from({ length: 3 }, () => cell(r === 0 ? "tableHeader" : "tableCell")),
        }));
        insertContentSafely({ type: "table", content: rows });
        return true;
      }
      insertContentSafely({
        type: "codeBlock",
        attrs: { language: "plaintext" },
        content: [],
      });
      return true;
    },
    [editor, insertContentSafely]
  );

  // Sync external value changes to editor (e.g., when loading article for editing)
  useEffect(() => {
    if (!editor) return;
    if (!initializedRef.current && value) {
      editor.commands.setContent(normalizeInlineEmoji(value));
      initializedRef.current = true;
    }
  }, [editor, value]);

  // Set up slash command storage callbacks
  useEffect(() => {
    if (!editor) return;
    const slashStorage = (editor.storage as Record<string, any>).slashCommand as {
      openImagePicker?: () => void;
      openLinkPanel?: () => void;
      openLinkCardPanel?: () => void;
      openMusicPanel?: () => void;
      openVideoPanel?: () => void;
      openDoubanPicker?: () => void;
      openArticlePicker?: () => void;
    };
    slashStorage.openImagePicker = () => {
      if (fileInputRef.current) fileInputRef.current.click();
    };
    slashStorage.openLinkPanel = () => {
      if (!editor) return;
      const url = window.prompt("输入链接 URL:");
      if (!url) return;
      const finalUrl = url.startsWith("http") ? url : `https://${url}`;
      if (editor.state.selection.empty) {
        insertContentSafely({
          type: "text",
          text: finalUrl,
          marks: [{ type: "link", attrs: { href: finalUrl, target: "_blank", rel: "noopener noreferrer" } }],
        });
      } else {
        editor.chain().focus().setLink({ href: finalUrl, target: "_blank", rel: "noopener noreferrer" }).run();
      }
    };
    slashStorage.openLinkCardPanel = () => setShowLinkCardPanel(true);
    slashStorage.openMusicPanel = () => setShowMusicPanel(true);
    slashStorage.openVideoPanel = () => setShowVideoPanel(true);
    slashStorage.openDoubanPicker = () => setShowDoubanPicker(true);
    slashStorage.openArticlePicker = () => setShowArticlePicker(true);
  }, [editor]);

  // Source mode toggle
  const handleToggleSourceMode = useCallback(() => {
    if (!editor) return;
    if (!sourceMode) {
      setSourceContent(editor.getHTML());
      setSourceMode(true);
    } else {
      editor.commands.setContent(sourceContent);
      onChangeRef.current(sourceContent);
      setSourceMode(false);
    }
  }, [editor, sourceMode, sourceContent]);

  const handleSourceChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setSourceContent(e.target.value);
      onChangeRef.current(e.target.value);
    },
    []
  );

  // Image upload
  const handleImageUpload = useCallback(
    async (file: File) => {
      if (!editor || !token) return;
      setUploading(true);
      try {
        const url = await uploadImage(file, token);
        insertContentSafely({
          type: "image",
          attrs: { src: url, alt: "" },
        });
        // Apply style via setAttributes (CustomImage supports style attr)
        // The style is applied through the image node's style attribute
      } catch (err) {
        alert(err instanceof Error ? err.message : "图片上传失败");
      } finally {
        setUploading(false);
      }
    },
    [editor, token]
  );

  // Insert image group
  const handleInsertImageGroup = useCallback(() => {
    if (!editor) return;
    insertContentSafely({
      type: "imageGroup",
      attrs: { images: [], layout: "triple" },
    });
  }, [editor]);

  const onFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleImageUpload(file);
      e.target.value = "";
    },
    [handleImageUpload]
  );

  // Markdown import
  const handleMdImport = useCallback(() => {
    if (!editor) return;
    const html = markdownToHtml(mdText);
    editor.commands.setContent(html);
    onChangeRef.current(html);
    handleMdClose();
  }, [editor, mdText, handleMdClose]);

  // Panel confirm handlers
  const handleMusicConfirm = useCallback(
    (music: PostMusic) => {
      if (!editor) return;
      insertContentSafely({
        type: "musicEmbed",
        attrs: { payload: encodePayload(music) },
      });
      setShowMusicPanel(false);
    },
    [editor]
  );

  const handleVideoConfirm = useCallback(
    (video: PostVideo) => {
      if (!editor) return;
      insertContentSafely({
        type: "videoEmbed",
        attrs: { payload: encodePayload(video) },
      });
      setShowVideoPanel(false);
    },
    [editor]
  );

  const handleDoubanSelect = useCallback(
    (item: PostDouban) => {
      if (!editor) return;
      insertContentSafely({
        type: "doubanEmbed",
        attrs: { payload: encodePayload(item) },
      });
      setShowDoubanPicker(false);
    },
    [editor]
  );

  const handleArticleSelect = useCallback(
    (article: ArticleEmbedData) => {
      if (!editor) return;
      insertContentSafely({
        type: "articleEmbed",
        attrs: { payload: encodePayload(article) },
      });
      setShowArticlePicker(false);
    },
    [editor]
  );

  const handleLinkCardConfirm = useCallback(
    (card: LinkCard) => {
      if (!editor) return;
      insertContentSafely({
        type: "linkCard",
        attrs: {
          href: card.url,
          title: card.title || card.url,
          description: card.description || "",
          image: card.image ? toAbsoluteUrl(card.image) : "",
          siteName: card.siteName || "",
        },
      });
      setShowLinkCardPanel(false);
    },
    [editor]
  );

  return (
    <EditorContext.Provider value={{ token }}>
      <div className="article-editor overflow-clip rounded-xl border border-gray-200 bg-white lg:overflow-visible dark:border-white/10 dark:bg-[#1e1e22]">
        <Toolbar
          editor={editor}
          sourceMode={sourceMode}
          uploading={uploading}
          onToggleSourceMode={handleToggleSourceMode}
          onOpenMarkdownImport={() => setShowMdImport(true)}
          onOpenLinkCard={() => setShowLinkCardPanel(true)}
          onOpenMusic={() => setShowMusicPanel(true)}
          onOpenVideo={() => setShowVideoPanel(true)}
          onOpenDouban={() => setShowDoubanPicker(true)}
          onOpenArticle={() => setShowArticlePicker(true)}
          onOpenImagePicker={() => fileInputRef.current?.click()}
          onInsertImageGroup={handleInsertImageGroup}
          onInsertRichBlock={handleInsertRichBlock}
        />

        {/* Editor area / Source mode */}
        {sourceMode ? (
          <textarea
            value={sourceContent}
            onChange={handleSourceChange}
            className="h-[600px] w-full resize-y bg-white px-4 py-3 font-mono text-sm leading-6 text-gray-800 focus:outline-none dark:bg-[#1e1e22] dark:text-gray-200"
            placeholder="<p>HTML 源码...</p>"
            spellCheck={false}
          />
        ) : (
          <EditorContent
            editor={editor}
            className="article-editor-area"
          />
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          onChange={onFileChange}
          className="hidden"
        />

        {/* Markdown import modal */}
        {(showMdImport || mdClosing) && (
          <div
            className={`fixed inset-0 z-[300] flex items-center justify-center bg-black/40 p-4 ${
              mdClosing ? "animate-overlay-out" : "animate-overlay-in"
            }`}
            onClick={handleMdClose}
          >
            <div
              className={`w-full max-w-2xl rounded-xl bg-white p-5 shadow-xl dark:bg-[#2a2a30] ${
                mdClosing ? "animate-modal-out" : "animate-modal-in"
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">导入 Markdown</h3>
                <button type="button" onClick={handleMdClose} className="rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mb-2 text-sm text-gray-500 dark:text-gray-400">
                粘贴 Markdown 文本，将转换为富文本插入编辑器（替换当前内容）：
              </p>
              <textarea
                value={mdText}
                onChange={(e) => setMdText(e.target.value)}
                placeholder={"# 标题\n\n正文内容...\n\n- 列表项\n- 列表项\n\n> 引用\n\n```code\n```"}
                className="h-64 w-full resize-y rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 font-mono text-sm text-gray-800 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-gray-200"
                autoFocus
              />
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={handleMdClose}
                  className="rounded-lg px-4 py-2 text-sm text-gray-500 transition-colors hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/10"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleMdImport}
                  disabled={!mdText.trim() || mdClosing}
                  className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-700 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200 dark:disabled:bg-white/5 dark:disabled:text-gray-600"
                >
                  导入
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Panels */}
        <LinkCardPanel
          open={showLinkCardPanel}
          onClose={() => setShowLinkCardPanel(false)}
          onConfirm={handleLinkCardConfirm}
          token={token}
        />

        <MusicPanel
          open={showMusicPanel}
          onClose={() => setShowMusicPanel(false)}
          onConfirm={handleMusicConfirm}
          token={token}
        />

        <VideoPanel
          open={showVideoPanel}
          onClose={() => setShowVideoPanel(false)}
          onConfirm={handleVideoConfirm}
          token={token}
        />

        <DoubanPicker
          open={showDoubanPicker}
          onClose={() => setShowDoubanPicker(false)}
          onSelect={handleDoubanSelect}
        />

        <ArticlePicker
          open={showArticlePicker}
          onClose={() => setShowArticlePicker(false)}
          onSelect={handleArticleSelect}
        />
      </div>
    </EditorContext.Provider>
  );
}
