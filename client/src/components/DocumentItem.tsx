import { Link } from "react-router-dom";
import { DocumentListItem } from "../types";
import { formatDate } from "../utils/formatDate";

interface Props {
  document: DocumentListItem;
  onRename: (doc: DocumentListItem) => void;
  onDelete: (doc: DocumentListItem) => void;
}

const roleLabels = {
  owner: "Владелец",
  editor: "Редактор",
  viewer: "Наблюдатель"
};

export default function DocumentItem({ document, onRename, onDelete }: Props) {
  const isOwner = document.role === "owner";

  return (
    <li className="doc-item">
      <div className="doc-info">
        <Link className="doc-title" to={`/documents/${document.id}`}>
          {document.title}
        </Link>
        <div className="doc-date">
          Изменён {formatDate(document.updatedAt)}
          {!isOwner && (
            <span className="doc-shared">
              {" "}
              · {roleLabels[document.role]}, владелец {document.ownerName}
            </span>
          )}
        </div>
      </div>
      <div className="doc-actions">
        {document.role !== "viewer" && (
          <button className="ghost" onClick={() => onRename(document)}>
            Переименовать
          </button>
        )}
        {isOwner && (
          <button className="danger" onClick={() => onDelete(document)}>
            Удалить
          </button>
        )}
      </div>
    </li>
  );
}
