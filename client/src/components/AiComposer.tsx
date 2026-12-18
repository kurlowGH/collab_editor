import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { SendAction, SendOptions } from "../hooks/useAiChat";

interface Props {
  canEdit: boolean;
  busy: boolean;
  onSend: (action: SendAction, options?: SendOptions) => void;
  onSummary: () => void;
}

const languages = ["английский", "русский", "немецкий", "французский", "испанский", "китайский", "польский"];
const tones = ["официальный", "дружелюбный", "деловой", "простой", "убедительный", "академический"];

export default function AiComposer({ canEdit, busy, onSend, onSummary }: Props) {
  const [text, setText] = useState("");
  const [menu, setMenu] = useState<"language" | "tone" | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const chips = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const handler = (e: MouseEvent) => {
      if (chips.current && !chips.current.contains(e.target as Node)) setMenu(null);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menu]);

  const submit = () => {
    const value = text.trim();
    if (!value || busy || !canEdit) return;
    onSend("auto", { instruction: value });
    setText("");
    if (input.current) input.current.style.height = "auto";
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const grow = (el: HTMLTextAreaElement) => {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  };

  return (
    <div className="composer-wrap">
      <div className="composer">
        <div className="composer-chips" ref={chips}>
          {canEdit && (
            <>
              <button className="chip" disabled={busy} onClick={() => onSend("continue")}>
                Продолжи
              </button>
              <button className="chip" disabled={busy} onClick={() => onSend("shorten")}>
                Сократи
              </button>
              <button className="chip" disabled={busy} onClick={() => onSend("fix")}>
                Исправь ошибки
              </button>
              <button className="chip" disabled={busy} onClick={() => setMenu(menu === "language" ? null : "language")}>
                Переведи ▾
              </button>
              <button className="chip" disabled={busy} onClick={() => setMenu(menu === "tone" ? null : "tone")}>
                Измени тон ▾
              </button>
            </>
          )}
          <button className="chip" disabled={busy} onClick={onSummary}>
            Саммари
          </button>

          {menu === "language" && (
            <div className="chip-menu">
              {languages.map((language) => (
                <button
                  key={language}
                  onClick={() => {
                    setMenu(null);
                    onSend("translate", { language });
                  }}
                >
                  {language}
                </button>
              ))}
            </div>
          )}
          {menu === "tone" && (
            <div className="chip-menu">
              {tones.map((tone) => (
                <button
                  key={tone}
                  onClick={() => {
                    setMenu(null);
                    onSend("tone", { tone });
                  }}
                >
                  {tone}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="composer-row">
          <textarea
            ref={input}
            className="composer-input"
            rows={1}
            value={text}
            disabled={!canEdit}
            placeholder={
              canEdit ? "Попросите AI написать или изменить текст..." : "Наблюдатель может только составить саммари"
            }
            onChange={(e) => {
              setText(e.target.value);
              grow(e.target);
            }}
            onKeyDown={handleKeyDown}
          />
          <button className="send-btn" disabled={!canEdit || busy || !text.trim()} onClick={submit} aria-label="Отправить">
            ↑
          </button>
        </div>
        {canEdit && (
          <div className="composer-hint">
            Выдели текст и выбери действие или напиши запрос. Enter отправляет, Shift+Enter переносит строку.
          </div>
        )}
      </div>
    </div>
  );
}
