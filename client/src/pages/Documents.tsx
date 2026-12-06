import { useCallback, useEffect, useState } from "react";
import { documentsApi } from "../services/api";
import { DocumentListItem } from "../types";
import { useDebounce } from "../hooks/useDebounce";
import Header from "../components/Header";
import DocumentItem from "../components/DocumentItem";

export default function Documents() {
  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const debouncedSearch = useDebounce(search, 300);

  const load = useCallback(async (term: string) => {
    try {
      setError("");
      setDocuments(await documentsApi.list(term));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось загрузить документы");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(debouncedSearch);
  }, [debouncedSearch, load]);

  const handleCreate = async () => {
    const title = prompt("Название документа", "Новый документ");
    if (title === null) return;
    try {
      await documentsApi.create(title);
      await load(debouncedSearch);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось создать документ");
    }
  };

  const handleRename = async (doc: DocumentListItem) => {
    const title = prompt("Новое название", doc.title);
    if (!title || !title.trim() || title === doc.title) return;
    try {
      await documentsApi.rename(doc.id, title);
      await load(debouncedSearch);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось переименовать документ");
    }
  };

  const handleDelete = async (doc: DocumentListItem) => {
    if (!confirm(`Удалить документ «${doc.title}»?`)) return;
    try {
      await documentsApi.remove(doc.id);
      await load(debouncedSearch);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось удалить документ");
    }
  };

  return (
    <div className="layout">
      <Header />
      <main className="content">
        <div className="toolbar">
          <input
            className="search"
            placeholder="Поиск по названию"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button onClick={handleCreate}>Создать документ</button>
        </div>
        {error && <div className="error">{error}</div>}
        {loading ? (
          <p className="muted">Загрузка...</p>
        ) : documents.length === 0 ? (
          <p className="muted">{search ? "Ничего не найдено" : "Документов пока нет"}</p>
        ) : (
          <ul className="doc-list">
            {documents.map((doc) => (
              <DocumentItem key={doc.id} document={doc} onRename={handleRename} onDelete={handleDelete} />
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
