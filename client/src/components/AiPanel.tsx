import { useState } from "react";
import { Editor } from "@tiptap/react";
import { aiApi } from "../services/api";
import { AiAction, AiSummary } from "../types";
import { escapeHtml, textToHtml } from "../utils/aiText";

interface Props {
  editor: Editor;
  documentId: number;
  canEdit: boolean;
  onFlush: () => Promise<void>;
  onClose: () => void;
}

interface AiResult {
  action: AiAction;
  text: string;
  from: number;
  to: number;
  original: string;
}

const languages = ["английский", "русский", "немецкий", "французский", "испанский", "китайский", "польский"];
const tones = ["официальный", "дружелюбный", "деловой", "простой", "убедительный", "академический"];

const actionLabels: Record<AiAction, string> = {
  continue: "Продолжение",
  shorten: "Сокращённый текст",
  translate: "Перевод",
  tone: "Текст в новом тоне",
  fix: "Исправленный текст",
  rewrite: "Переписанный текст",
  generate: "Сгенерированный текст"
};

const needsSelection: AiAction[] = ["shorten", "translate", "tone", "fix", "rewrite"];

export default function AiPanel({ editor, documentId, canEdit, onFlush, onClose }: Props) {
  const [instruction, setInstruction] = useState("");
  const [language, setLanguage] = useState(languages[0]);
  const [tone, setTone] = useState(tones[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AiResult | null>(null);
  const [summary, setSummary] = useState<AiSummary | null>(null);

  const readSelection = () => {
    const { from, to, empty } = editor.state.selection;
    const text = empty ? "" : editor.state.doc.textBetween(from, to, "\n\n", " ");
    return { from, to, text };
  };

  const run = async (action: AiAction) => {
    if (busy) return;
    const selection = readSelection();

    if (needsSelection.includes(action) && !selection.text.trim()) {
      setError("Выдели фрагмент текста в документе");
      return;
    }
    if ((action === "rewrite" || action === "generate") && !instruction.trim()) {
      setError("Напиши запрос в поле ниже");
      return;
    }

    setBusy(true);
    setError("");
    setResult(null);
    try {
      const context = editor.state.doc.textBetween(0, selection.from, "\n\n", " ").slice(-6000);
      const response = await aiApi.transform({
        documentId,
        action,
        text: selection.text,
        instruction: instruction.trim(),
        language,
        tone,
        context
      });
      setResult({
        action,
        text: response.result,
        from: selection.from,
        to: selection.to,
        original: selection.text
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось получить ответ от AI");
    } finally {
      setBusy(false);
    }
  };

  const textAt = (from: number, to: number) => {
    const size = editor.state.doc.content.size;
    return editor.state.doc.textBetween(Math.min(from, size), Math.min(to, size), "\n\n", " ");
  };

  const apply = (mode: "replace" | "after" | "cursor") => {
    if (!result) return;
    const html = textToHtml(result.text);

    if (mode === "cursor") {
      const position = editor.state.selection.to;
      editor.chain().focus().insertContentAt(position, html).run();
      setResult(null);
      return;
    }

    if (textAt(result.from, result.to) !== result.original) {
      setError("Текст в документе изменился. Выдели фрагмент заново и повтори действие.");
      return;
    }

    if (mode === "replace") {
      editor.chain().focus().insertContentAt({ from: result.from, to: result.to }, html).run();
    } else {
      editor.chain().focus().insertContentAt(result.to, html).run();
    }
    setResult(null);
  };

  const runSummary = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onFlush();
      setSummary(await aiApi.summary(documentId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось составить саммари");
    } finally {
      setBusy(false);
    }
  };

  const insertSummary = () => {
    if (!summary) return;
    let html = "<h2>Краткое содержание</h2>";
    if (summary.summary) html += textToHtml(summary.summary);
    if (summary.keyPoints.length > 0) {
      html += `<ul>${summary.keyPoints.map((p) => `<li><p>${escapeHtml(p)}</p></li>`).join("")}</ul>`;
    }
    editor.chain().focus().insertContentAt(editor.state.doc.content.size, html).run();
  };

  return (
    <aside className="drawer">
      <div className="drawer-head">
        <h2>AI-помощник</h2>
        <button className="ghost" onClick={onClose}>
          Закрыть
        </button>
      </div>

      {canEdit && (
        <>
          <section className="drawer-section">
            <h3>Выделенный фрагмент</h3>
            <div className="ai-actions">
              <button className="ghost" disabled={busy} onClick={() => run("continue")}>
                Продолжи
              </button>
              <button className="ghost" disabled={busy} onClick={() => run("shorten")}>
                Сократи
              </button>
              <button className="ghost" disabled={busy} onClick={() => run("fix")}>
                Исправь ошибки
              </button>
            </div>
            <div className="ai-row">
              <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                {languages.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <button className="ghost" disabled={busy} onClick={() => run("translate")}>
                Переведи
              </button>
            </div>
            <div className="ai-row">
              <select value={tone} onChange={(e) => setTone(e.target.value)}>
                {tones.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <button className="ghost" disabled={busy} onClick={() => run("tone")}>
                Измени тон
              </button>
            </div>
          </section>

          <section className="drawer-section">
            <h3>Свой запрос</h3>
            <textarea
              value={instruction}
              maxLength={1000}
              placeholder="Например: напиши введение о пользе чтения"
              onChange={(e) => setInstruction(e.target.value)}
            />
            <div className="ai-row">
              <button disabled={busy} onClick={() => run("generate")}>
                Сгенерировать
              </button>
              <button className="ghost" disabled={busy} onClick={() => run("rewrite")}>
                Переписать выделенное
              </button>
            </div>
          </section>
        </>
      )}

      {busy && <p className="muted">AI работает...</p>}
      {error && <div className="error">{error}</div>}

      {result && (
        <section className="ai-result">
          <div className="ai-result-label">{actionLabels[result.action]}</div>
          <div className="ai-result-text">{result.text}</div>
          <div className="ai-result-actions">
            {needsSelection.includes(result.action) && <button onClick={() => apply("replace")}>Заменить выделенное</button>}
            {(needsSelection.includes(result.action) || (result.action === "continue" && result.original)) && (
              <button className="ghost" onClick={() => apply("after")}>
                Вставить после
              </button>
            )}
            {(result.action === "generate" || (result.action === "continue" && !result.original)) && (
              <button onClick={() => apply("cursor")}>Вставить в курсор</button>
            )}
            <button className="ghost" onClick={() => setResult(null)}>
              Отклонить
            </button>
          </div>
        </section>
      )}

      <section className="drawer-section">
        <h3>Саммари документа</h3>
        <button disabled={busy} onClick={runSummary}>
          Составить саммари
        </button>
        {summary && (
          <div className="ai-result">
            {summary.summary && <div className="ai-result-text">{summary.summary}</div>}
            {summary.keyPoints.length > 0 && (
              <ul className="key-points">
                {summary.keyPoints.map((point, index) => (
                  <li key={index}>{point}</li>
                ))}
              </ul>
            )}
            {canEdit && (
              <div className="ai-result-actions">
                <button className="ghost" onClick={insertSummary}>
                  Вставить в конец документа
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </aside>
  );
}
