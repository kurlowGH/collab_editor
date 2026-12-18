import { useCallback, useRef, useState } from "react";
import { Editor } from "@tiptap/react";
import { aiApi } from "../services/api";
import { AiAction } from "../types";
import { escapeHtml, textToHtml } from "../utils/aiText";

export type SendAction = AiAction | "auto";
export type ApplyMode = "replace" | "after" | "cursor" | "end";

export interface SendOptions {
  instruction?: string;
  language?: string;
  tone?: string;
}

export interface ChatMessage {
  id: number;
  role: "user" | "ai";
  kind: "text" | "result" | "summary" | "error";
  text: string;
  quote?: string;
  action?: AiAction;
  from?: number;
  to?: number;
  original?: string;
  keyPoints?: string[];
  status?: "pending" | "applied" | "dismissed";
}

export const selectionActions: AiAction[] = ["shorten", "translate", "tone", "fix", "rewrite"];

function describe(action: AiAction, options: SendOptions) {
  switch (action) {
    case "continue":
      return "Продолжи текст";
    case "shorten":
      return "Сократи выделенное";
    case "fix":
      return "Исправь ошибки";
    case "translate":
      return `Переведи на ${options.language ?? "английский"}`;
    case "tone":
      return `Измени тон: ${options.tone ?? "деловой"}`;
    default:
      return options.instruction ?? "";
  }
}

function shorten(text: string) {
  return text.length > 90 ? `${text.slice(0, 90)}…` : text;
}

export function useAiChat(editor: Editor | null, documentId: number, onFlush: () => Promise<void>) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const counter = useRef(0);

  const push = useCallback((message: Omit<ChatMessage, "id">) => {
    counter.current += 1;
    const id = counter.current;
    setMessages((prev) => [...prev, { ...message, id }]);
    return id;
  }, []);

  const patch = useCallback((id: number, changes: Partial<ChatMessage>) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...changes } : m)));
  }, []);

  const fail = useCallback(
    (text: string) => {
      push({ role: "ai", kind: "error", text });
    },
    [push]
  );

  const send = useCallback(
    async (requested: SendAction, options: SendOptions = {}) => {
      if (!editor || busy) return;

      const { from, to, empty } = editor.state.selection;
      const selected = empty ? "" : editor.state.doc.textBetween(from, to, "\n\n", " ");
      const action: AiAction = requested === "auto" ? (selected.trim() ? "rewrite" : "generate") : requested;
      const instruction = (options.instruction ?? "").trim();
      const quote = selected.trim() ? shorten(selected.trim()) : undefined;

      push({ role: "user", kind: "text", text: describe(action, options), quote });

      if (selectionActions.includes(action) && !selected.trim()) {
        fail("Выдели фрагмент текста в документе, и я с ним поработаю.");
        return;
      }
      if ((action === "rewrite" || action === "generate") && !instruction) {
        fail("Напиши, что нужно сделать.");
        return;
      }

      setBusy(true);
      try {
        const context = editor.state.doc.textBetween(0, from, "\n\n", " ").slice(-6000);
        const response = await aiApi.transform({
          documentId,
          action,
          text: selected,
          instruction,
          language: options.language,
          tone: options.tone,
          context
        });
        push({
          role: "ai",
          kind: "result",
          action,
          text: response.result,
          from,
          to,
          original: selected,
          status: "pending"
        });
      } catch (err) {
        fail(err instanceof Error ? err.message : "Не удалось получить ответ от AI");
      } finally {
        setBusy(false);
      }
    },
    [editor, busy, documentId, push, fail]
  );

  const summarize = useCallback(async () => {
    if (busy) return;
    push({ role: "user", kind: "text", text: "Составь саммари документа" });
    setBusy(true);
    try {
      await onFlush();
      const result = await aiApi.summary(documentId);
      push({
        role: "ai",
        kind: "summary",
        text: result.summary,
        keyPoints: result.keyPoints,
        status: "pending"
      });
    } catch (err) {
      fail(err instanceof Error ? err.message : "Не удалось составить саммари");
    } finally {
      setBusy(false);
    }
  }, [busy, documentId, onFlush, push, fail]);

  const apply = useCallback(
    (id: number, mode: ApplyMode) => {
      if (!editor) return;
      const message = messages.find((m) => m.id === id);
      if (!message) return;

      if (message.kind === "summary") {
        let html = "<h2>Краткое содержание</h2>";
        if (message.text) html += textToHtml(message.text);
        if (message.keyPoints && message.keyPoints.length > 0) {
          html += `<ul>${message.keyPoints.map((p) => `<li><p>${escapeHtml(p)}</p></li>`).join("")}</ul>`;
        }
        editor.chain().focus().insertContentAt(editor.state.doc.content.size, html).run();
        patch(id, { status: "applied" });
        return;
      }

      const html = textToHtml(message.text);

      if (mode === "cursor") {
        editor.chain().focus().insertContentAt(editor.state.selection.to, html).run();
        patch(id, { status: "applied" });
        return;
      }

      const size = editor.state.doc.content.size;
      const from = Math.min(message.from ?? 0, size);
      const to = Math.min(message.to ?? 0, size);
      const current = editor.state.doc.textBetween(from, to, "\n\n", " ");
      if (current !== (message.original ?? "")) {
        fail("Текст в документе изменился. Выдели фрагмент заново и повтори действие.");
        return;
      }

      if (mode === "replace") {
        editor.chain().focus().insertContentAt({ from, to }, html).run();
      } else {
        editor.chain().focus().insertContentAt(to, html).run();
      }
      patch(id, { status: "applied" });
    },
    [editor, messages, patch, fail]
  );

  const dismiss = useCallback((id: number) => patch(id, { status: "dismissed" }), [patch]);

  return { messages, busy, send, summarize, apply, dismiss };
}
