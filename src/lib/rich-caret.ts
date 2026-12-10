import type { Editor } from "@tiptap/react";

export interface RichInsertionCaret {
  editor: Editor;
  nodePos: number;
  beforeHtml: string;
  afterHtml: string;
  contentEl: HTMLElement;
  updatedAt: number;
}

let current: RichInsertionCaret | null = null;

export function setRichInsertionCaret(caret: RichInsertionCaret): void {
  current = caret;
}

export function getRichInsertionCaret(editor: Editor): RichInsertionCaret | null {
  if (!current) return null;
  if (current.editor !== editor) return null;
  if (Date.now() - current.updatedAt > 2 * 60 * 1000) return null;
  if (!current.contentEl?.isConnected) return null;
  return current;
}

export function clearRichInsertionCaret(editor?: Editor): void {
  if (editor && current?.editor !== editor) return;
  current = null;
}
