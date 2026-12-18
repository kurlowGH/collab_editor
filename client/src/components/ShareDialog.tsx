import { FormEvent, useCallback, useEffect, useState } from "react";
import { documentsApi } from "../services/api";
import { Member } from "../types";
import { colorForUser } from "../utils/colors";
import Modal from "./Modal";

interface Props {
  documentId: number;
  online: number[];
  onClose: () => void;
}

export default function ShareDialog({ documentId, online, onClose }: Props) {
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("editor");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setMembers(await documentsApi.members(documentId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось загрузить список");
    }
  }, [documentId]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action: () => Promise<unknown>) => {
    setError("");
    setBusy(true);
    try {
      await action();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось выполнить действие");
    } finally {
      setBusy(false);
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    await run(async () => {
      await documentsApi.addMember(documentId, email, role);
      setEmail("");
    });
  };

  return (
    <Modal title="Доступ к документу" onClose={onClose} wide>
      <div className="role-info">
        <b>Редактор</b> правит текст, переименовывает документ, работает с версиями и AI.
        <br />
        <b>Наблюдатель</b> только читает документ и может попросить саммари.
        <br />
        <b>Заблокировать</b> сразу закрывает доступ и не даёт добавить человека снова, пока вы его не разблокируете.
      </div>

      <form className="share-form" onSubmit={add}>
        <input
          type="email"
          placeholder="Почта пользователя"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="editor">Редактор</option>
          <option value="viewer">Наблюдатель</option>
        </select>
        <button type="submit" disabled={busy}>
          Добавить
        </button>
      </form>

      {error && <div className="error">{error}</div>}

      <ul className="member-list">
        {members.map((m) => (
          <li key={m.userId} className={`member-item${m.isBanned ? " banned" : ""}`}>
            <div className="member-info">
              <span className="avatar" style={{ backgroundColor: colorForUser(m.userId), marginLeft: 0 }}>
                {m.name.trim().charAt(0).toUpperCase()}
              </span>
              <div>
                <div className="member-name">
                  {m.name}
                  {online.includes(m.userId) && <span className="online-dot" title="Сейчас в документе" />}
                  {m.role === "owner" && <span className="badge">Владелец</span>}
                  {m.isBanned && <span className="badge red">Заблокирован</span>}
                </div>
                <div className="member-email">{m.email}</div>
              </div>
            </div>

            {m.role !== "owner" && (
              <div className="member-actions">
                {!m.isBanned && (
                  <select
                    value={m.role}
                    disabled={busy}
                    onChange={(e) => run(() => documentsApi.updateMember(documentId, m.userId, e.target.value))}
                  >
                    <option value="editor">Редактор</option>
                    <option value="viewer">Наблюдатель</option>
                  </select>
                )}
                {m.isBanned ? (
                  <button className="ghost" disabled={busy} onClick={() => run(() => documentsApi.unbanMember(documentId, m.userId))}>
                    Разблокировать
                  </button>
                ) : (
                  <button className="danger" disabled={busy} onClick={() => run(() => documentsApi.banMember(documentId, m.userId))}>
                    Заблокировать
                  </button>
                )}
                <button className="ghost" disabled={busy} onClick={() => run(() => documentsApi.removeMember(documentId, m.userId))}>
                  Убрать
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
