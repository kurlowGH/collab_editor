import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useDocuments } from "../context/DocumentsContext";
import { useLayout } from "../components/AppLayout";
import { NameDialog } from "../components/Dialogs";
import { formatDate } from "../utils/formatDate";

export default function HomePage() {
  const { user } = useAuth();
  const { documents, create } = useDocuments();
  const { openSidebar } = useLayout();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);

  const recent = documents.slice(0, 6);

  return (
    <div className="home">
      <button className="icon menu-btn home-top" onClick={openSidebar} aria-label="Меню">
        ☰
      </button>
      <h1>С чего начнём, {user?.name}?</h1>
      <p>Откройте документ в списке слева или создайте новый</p>
      <button onClick={() => setCreating(true)}>＋ Новый документ</button>

      {recent.length > 0 && (
        <div className="home-cards">
          {recent.map((doc) => (
            <Link key={doc.id} className="home-card" to={`/documents/${doc.id}`}>
              <span className="title">{doc.title}</span>
              <span className="meta">{formatDate(doc.updatedAt)}</span>
            </Link>
          ))}
        </div>
      )}

      {creating && (
        <NameDialog
          title="Новый документ"
          initial="Новый документ"
          confirmLabel="Создать"
          onSubmit={async (title) => {
            const doc = await create(title);
            navigate(`/documents/${doc.id}`);
          }}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}
