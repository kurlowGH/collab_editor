import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import { documentsApi, uploadsApi } from "../services/api";
import { SaveStatus } from "../types";
import Header from "../components/Header";
import Toolbar from "../components/Toolbar";

const SAVE_DELAY = 800;

const statusLabels: Record<SaveStatus, string> = {
  saved: "Сохранено",
  saving: "Сохранение...",
  error: "Ошибка сохранения"
};

function DocumentEditor({ id }: { id: number }) {
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const savedTitle = useRef("");
  const timer = useRef<number | null>(null);
  const pending = useRef<string | null>(null);

  const flush = async () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    if (pending.current === null) return;
    const html = pending.current;
    pending.current = null;
    try {
      await documentsApi.saveContent(id, html);
      if (pending.current === null) setStatus("saved");
    } catch {
      setStatus("error");
    }
  };

  const flushRef = useRef(flush);
  flushRef.current = flush;

  const editor = useEditor({
    extensions: [
      StarterKit,
      Image,
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell
    ],
    content: "",
    editable: false,
    onUpdate: ({ editor }) => {
      pending.current = editor.getHTML();
      setStatus("saving");
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        flushRef.current();
      }, SAVE_DELAY);
    }
  });

  useEffect(() => {
    if (!editor) return;
    let cancelled = false;
    documentsApi
      .get(id)
      .then((doc) => {
        if (cancelled) return;
        setTitle(doc.title);
        savedTitle.current = doc.title;
        editor.commands.setContent(doc.content, false);
        editor.setEditable(true);
        setReady(true);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Не удалось открыть документ");
      });
    return () => {
      cancelled = true;
    };
  }, [editor, id]);

  useEffect(() => {
    return () => {
      flushRef.current();
    };
  }, []);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (pending.current !== null) {
        flushRef.current();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  const handleTitleBlur = async () => {
    const value = title.trim();
    if (!value) {
      setTitle(savedTitle.current);
      return;
    }
    if (value === savedTitle.current) return;
    try {
      await documentsApi.rename(id, value);
      savedTitle.current = value;
      setTitle(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось переименовать документ");
    }
  };

  const handleUploadImage = useCallback(
    async (file: File) => {
      try {
        setError("");
        const url = await uploadsApi.uploadImage(file);
        editor?.chain().focus().setImage({ src: url }).run();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Не удалось загрузить изображение");
      }
    },
    [editor]
  );

  return (
    <div className="layout">
      <Header />
      <main className="editor-page">
        <div className="editor-head">
          <Link className="back-link" to="/">
            ← К документам
          </Link>
          <input
            className="title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={handleTitleBlur}
            disabled={!ready}
          />
          <span className={`save-status ${status}`}>{statusLabels[status]}</span>
        </div>
        {error && <div className="error">{error}</div>}
        {editor && <Toolbar editor={editor} onUploadImage={handleUploadImage} />}
        <div className="editor-sheet">
          <EditorContent editor={editor} />
        </div>
      </main>
    </div>
  );
}

export default function DocumentPage() {
  const { id } = useParams();
  const numericId = Number(id);
  if (!Number.isInteger(numericId)) return <p className="muted">Документ не найден</p>;
  return <DocumentEditor key={numericId} id={numericId} />;
}
