import { Link } from "react-router-dom";
import { DocumentListItem } from "../types";
import { formatDate } from "../utils/formatDate";

interface Props {
  document: DocumentListItem;
  onRename: (doc: DocumentListItem) => void;
  onDelete: (doc: DocumentListItem) => void;
}

export default function DocumentItem({ document, onRename, onDelete }: Props) {
  return (
    <li className="doc-item">
      <div className="doc-info">
        <Link className="doc-title" to={`/documents/${document.id}`}>
          {document.title}
        </Link>
        <div className="doc-date">Изменён {formatDate(document.updatedAt)}</div>
      </div>
      <div className="doc-actions">
        <button className="ghost" onClick={() => onRename(document)}>
          Переименовать
        </button>
        <button className="danger" onClick={() => onDelete(document)}>
          Удалить
        </button>
      </div>
    </li>
  );
}
