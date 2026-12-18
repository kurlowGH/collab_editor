import { useEffect, useRef } from "react";
import { AiAction } from "../types";
import { ApplyMode, ChatMessage, selectionActions } from "../hooks/useAiChat";

interface Props {
  messages: ChatMessage[];
  busy: boolean;
  canEdit: boolean;
  onApply: (id: number, mode: ApplyMode) => void;
  onDismiss: (id: number) => void;
}

const actionLabels: Record<AiAction, string> = {
  continue: "Продолжение",
  shorten: "Сокращённый текст",
  translate: "Перевод",
  tone: "Текст в новом тоне",
  fix: "Исправленный текст",
  rewrite: "Переписанный текст",
  generate: "Сгенерированный текст"
};

export default function AiChatPanel({ messages, busy, canEdit, onApply, onDismiss }: Props) {
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, busy]);

  const renderActions = (message: ChatMessage) => {
    if (!canEdit) return null;
    if (message.status === "applied") return <div className="msg-status">Вставлено в документ</div>;
    if (message.status === "dismissed") return <div className="msg-status">Отклонено</div>;

    if (message.kind === "summary") {
      return (
        <div className="msg-actions">
          <button onClick={() => onApply(message.id, "end")}>Вставить в конец документа</button>
          <button className="ghost" onClick={() => onDismiss(message.id)}>
            Скрыть
          </button>
        </div>
      );
    }

    const action = message.action;
    if (!action) return null;
    const replaceable = selectionActions.includes(action);
    return (
      <div className="msg-actions">
        {replaceable && <button onClick={() => onApply(message.id, "replace")}>Заменить выделенное</button>}
        {(replaceable || (action === "continue" && message.original)) && (
          <button className="ghost" onClick={() => onApply(message.id, "after")}>
            Вставить после
          </button>
        )}
        {(action === "generate" || (action === "continue" && !message.original)) && (
          <button onClick={() => onApply(message.id, "cursor")}>Вставить в курсор</button>
        )}
        <button className="ghost" onClick={() => onDismiss(message.id)}>
          Отклонить
        </button>
      </div>
    );
  };

  return (
    <div className="panel-body">
      {messages.length === 0 && !busy && (
        <div className="chat-empty">
          Здесь появятся ответы AI.
          <br />
          Выдели текст в документе и нажми «Сократи», «Исправь ошибки» или другое действие внизу экрана. Можно и просто
          написать запрос.
        </div>
      )}

      {messages.map((message) => {
        if (message.role === "user") {
          return (
            <div key={message.id} className="msg user">
              <div className="msg-bubble">
                {message.quote && <div className="msg-quote">«{message.quote}»</div>}
                {message.text}
              </div>
            </div>
          );
        }

        if (message.kind === "error") {
          return (
            <div key={message.id} className="msg ai error">
              <div className="msg-bubble">{message.text}</div>
            </div>
          );
        }

        return (
          <div key={message.id} className="msg ai">
            <div className="msg-bubble">
              <div className="msg-label">
                {message.kind === "summary" ? "Саммари" : message.action ? actionLabels[message.action] : "Ответ"}
              </div>
              {message.text}
              {message.keyPoints && message.keyPoints.length > 0 && (
                <ul className="key-points">
                  {message.keyPoints.map((point, index) => (
                    <li key={index}>{point}</li>
                  ))}
                </ul>
              )}
            </div>
            {renderActions(message)}
          </div>
        );
      })}

      {busy && <div className="typing">AI работает...</div>}
      <div ref={end} />
    </div>
  );
}
