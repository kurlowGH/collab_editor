import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useDocuments } from "../context/DocumentsContext";
import { DocumentListItem } from "../types";
import { ConfirmDialog, NameDialog } from "./Dialogs";

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ open, onClose }: Props) {
  const { user, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { documents, loading, error, search, setSearch, create, rename, remove } = useDocuments();
  const navigate = useNavigate();
  const location = useLocation();

  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<DocumentListItem | null>(null);
  const [deleting, setDeleting] = useState<DocumentListItem | null>(null);

  const mine = documents.filter((d) => d.role === "owner");
  const shared = documents.filter((d) => d.role !== "owner");

  const renderItem = (doc: DocumentListItem) => {
    const active = location.pathname === `/documents/${doc.id}`;
    const tooltip = doc.role === "owner" ? doc.title : `${doc.title} (владелец ${doc.ownerName})`;
    return (
      <div key={doc.id} className={`sidebar-item${active ? " active" : ""}`}>
        <Link className="sidebar-link" to={`/documents/${doc.id}`} onClick={onClose} title={tooltip}>
          {doc.title}
        </Link>
        <div className="sidebar-item-actions">
          {doc.role !== "viewer" && (
            <button className="icon" title="Переименовать" onClick={() => setRenaming(doc)}>
              ✎
            </button>
          )}
          {doc.role === "owner" && (
            <button className="icon" title="Удалить" onClick={() => setDeleting(doc)}>
              🗑
            </button>
          )}
        </div>
      </div>
    );
  };

  const handleCreate = async (title: string) => {
    const doc = await create(title);
    navigate(`/documents/${doc.id}`);
    onClose();
  };

  const handleDelete = async () => {
    if (!deleting) return;
    const id = deleting.id;
    await remove(id);
    if (location.pathname === `/documents/${id}`) navigate("/");
  };

  return (
    <>
      <aside className={`sidebar${open ? " open" : ""}`}>
        <div className="sidebar-brand">Collab Editor</div>
        <button className="new-doc-btn" onClick={() => setCreating(true)}>
          <span>＋</span> Новый документ
        </button>
        <input
          className="sidebar-search"
          placeholder="Поиск документов"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="sidebar-list">
          {error && <div className="error">{error}</div>}
          {loading && <div className="sidebar-section">Загрузка...</div>}
          {!loading && documents.length === 0 && (
            <div className="sidebar-section">{search ? "Ничего не найдено" : "Документов пока нет"}</div>
          )}
          {mine.length > 0 && <div className="sidebar-section">Мои документы</div>}
          {mine.map(renderItem)}
          {shared.length > 0 && <div className="sidebar-section">Доступные мне</div>}
          {shared.map(renderItem)}
        </div>
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <span className="user-avatar">{user?.name.trim().charAt(0).toUpperCase()}</span>
            <span className="name">{user?.name}</span>
          </div>
          <button
            className="icon"
            onClick={toggleTheme}
            title={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
          >
            {theme === "dark" ? "☀" : "☾"}
          </button>
          <button className="ghost" onClick={signOut}>
            Выйти
          </button>
        </div>
      </aside>

      {creating && (
        <NameDialog
          title="Новый документ"
          initial="Новый документ"
          confirmLabel="Создать"
          onSubmit={handleCreate}
          onClose={() => setCreating(false)}
        />
      )}
      {renaming && (
        <NameDialog
          title="Переименовать документ"
          initial={renaming.title}
          confirmLabel="Сохранить"
          onSubmit={(title) => rename(renaming.id, title)}
          onClose={() => setRenaming(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Удалить документ?"
          text={`Документ «${deleting.title}» будет удалён вместе с историей версий. Это действие нельзя отменить.`}
          confirmLabel="Удалить"
          onConfirm={handleDelete}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
