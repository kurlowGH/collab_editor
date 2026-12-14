import { useCallback, useEffect, useState } from "react";
import { versionsApi } from "../services/api";
import { VersionDetails, VersionListItem } from "../types";
import { formatDate } from "../utils/formatDate";
import VersionPreview from "./VersionPreview";

interface Props {
  documentId: number;
  canEdit: boolean;
  onFlush: () => Promise<void>;
  onRestored: () => void;
  onClose: () => void;
}

export default function VersionsPanel({ documentId, canEdit, onFlush, onRestored, onClose }: Props) {
  const [versions, setVersions] = useState<VersionListItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [preview, setPreview] = useState<VersionDetails | null>(null);
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setVersions(await versionsApi.list(documentId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось загрузить версии");
    }
  }, [documentId]);

  useEffect(() => {
    load();
  }, [load]);

  const select = async (id: number) => {
    setSelectedId(id);
    setPreview(null);
    setError("");
    try {
      setPreview(await versionsApi.get(documentId, id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось открыть версию");
    }
  };

  const createVersion = async () => {
    setBusy(true);
    setError("");
    try {
      await onFlush();
      await versionsApi.create(documentId, label);
      setLabel("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось сохранить версию");
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    if (selectedId === null) return;
    if (!confirm("Восстановить эту версию? Текущий текст сохранится в истории.")) return;
    setBusy(true);
    setError("");
    try {
      await onFlush();
      await versionsApi.restore(documentId, selectedId);
      onRestored();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось восстановить версию");
      setBusy(false);
    }
  };

  return (
    <aside className="drawer">
      <div className="drawer-head">
        <h2>История версий</h2>
        <button className="ghost" onClick={onClose}>
          Закрыть
        </button>
      </div>

      {canEdit && (
        <div className="ai-row">
          <input
            placeholder="Название версии (необязательно)"
            value={label}
            maxLength={100}
            onChange={(e) => setLabel(e.target.value)}
          />
          <button onClick={createVersion} disabled={busy}>
            Сохранить
          </button>
        </div>
      )}

      {error && <div className="error">{error}</div>}

      {versions.length === 0 ? (
        <p className="muted">Версий пока нет. Они появятся после первых изменений.</p>
      ) : (
        <ul className="version-list">
          {versions.map((v) => (
            <li key={v.id}>
              <button
                className={`version-item${v.id === selectedId ? " active" : ""}`}
                onClick={() => select(v.id)}
              >
                <span className="version-label">{v.label}</span>
                <span className="version-meta">
                  {formatDate(v.createdAt)} · {v.authorName}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selectedId !== null && (
        <section className="drawer-section">
          <h3>Предпросмотр</h3>
          {preview ? <VersionPreview html={preview.content} /> : <p className="muted">Загрузка...</p>}
          {canEdit && preview && (
            <button onClick={restore} disabled={busy}>
              Восстановить эту версию
            </button>
          )}
        </section>
      )}
    </aside>
  );
}
