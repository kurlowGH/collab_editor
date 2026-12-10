import { FormEvent, useCallback, useEffect, useState } from "react";
import { documentsApi } from "../services/api";
import { Member } from "../types";

interface Props {
  documentId: number;
  onClose: () => void;
}

const roleLabels: Record<string, string> = {
  owner: "Владелец",
  editor: "Редактор",
  viewer: "Наблюдатель"
};

export default function ShareDialog({ documentId, onClose }: Props) {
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

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await documentsApi.addMember(documentId, email, role);
      setEmail("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось выдать доступ");
    } finally {
      setBusy(false);
    }
  };

  const changeRole = async (member: Member, newRole: string) => {
    setError("");
    try {
      await documentsApi.updateMember(documentId, member.userId, newRole);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось изменить роль");
    }
  };

  const remove = async (member: Member) => {
    setError("");
    try {
      await documentsApi.removeMember(documentId, member.userId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось закрыть доступ");
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Доступ к документу</h2>
          <button className="ghost" onClick={onClose}>
            Закрыть
          </button>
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
            <li key={m.userId} className="member-item">
              <div className="member-info">
                <div className="member-name">{m.name}</div>
                <div className="member-email">{m.email}</div>
              </div>
              {m.role === "owner" ? (
                <span className="member-role">{roleLabels.owner}</span>
              ) : (
                <div className="member-actions">
                  <select value={m.role} onChange={(e) => changeRole(m, e.target.value)}>
                    <option value="editor">Редактор</option>
                    <option value="viewer">Наблюдатель</option>
                  </select>
                  <button className="danger" onClick={() => remove(m)}>
                    Убрать
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
