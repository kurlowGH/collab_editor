import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCursor from "@tiptap/extension-collaboration-cursor";
import { documentsApi, getToken, uploadsApi } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useParticipants } from "../hooks/useParticipants";
import { CollabProvider, ConnectionStatus } from "../collab/CollabProvider";
import { colorForUser } from "../utils/colors";
import { DocumentDetails, Role, SaveStatus } from "../types";
import Toolbar from "../components/Toolbar";
import Participants from "../components/Participants";
import ShareDialog from "../components/ShareDialog";
import AiComposer from "../components/AiComposer";
import AiChatPanel from "../components/AiChatPanel";
import { useLayout } from "../components/AppLayout";
import { useDocuments } from "../context/DocumentsContext";
import { SendAction, SendOptions, useAiChat } from "../hooks/useAiChat";
import VersionsPanel from "../components/VersionsPanel";

const SAVE_DELAY = 800;
const Y_SYNC_META = "y-sync$";

const saveLabels: Record<SaveStatus, string> = {
  saved: "Сохранено",
  saving: "Сохранение...",
  error: "Ошибка сохранения"
};

const connectionLabels: Record<ConnectionStatus, string> = {
  connecting: "Подключение...",
  connected: "Онлайн",
  disconnected: "Нет соединения"
};

interface EditorProps {
  id: number;
  info: DocumentDetails;
  collab: CollabProvider;
}

function DocumentEditor({ id, info, collab }: EditorProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { openSidebar } = useLayout();
  const { reload } = useDocuments();
  const userId = user?.userId ?? 0;
  const userName = user?.name ?? "Гость";

  const [title, setTitle] = useState(info.title);
  const [role, setRole] = useState<Role>(info.role);
  const [synced, setSynced] = useState(false);
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [error, setError] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [panel, setPanel] = useState<"ai" | "versions" | null>(null);

  const savedTitle = useRef(info.title);
  const timer = useRef<number | null>(null);
  const pending = useRef<string | null>(null);
  const roleRef = useRef(role);
  roleRef.current = role;
  const syncedRef = useRef(synced);
  syncedRef.current = synced;

  const canEdit = role !== "viewer";
  const participants = useParticipants(collab.awareness, userId);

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
      if (pending.current === null) setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
    }
  };

  const flushRef = useRef(flush);
  flushRef.current = flush;

  const reloadAfterRestore = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    pending.current = null;
    window.location.reload();
  }, []);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({ history: false }),
        Image,
        Table.configure({ resizable: true }),
        TableRow,
        TableHeader,
        TableCell,
        Collaboration.configure({ document: collab.doc }),
        CollaborationCursor.configure({
          provider: collab,
          user: { name: userName, color: colorForUser(userId) }
        })
      ],
      editable: false,
      onUpdate: ({ editor, transaction }) => {
        const meta = transaction.getMeta(Y_SYNC_META);
        if (meta && meta.isChangeOrigin) return;
        if (roleRef.current === "viewer" || !syncedRef.current) return;
        pending.current = editor.getHTML();
        setSaveStatus("saving");
        if (timer.current !== null) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
          flushRef.current();
        }, SAVE_DELAY);
      }
    },
    [collab]
  );

  const chat = useAiChat(editor, id, () => flushRef.current());

  useEffect(() => {
    let leaveTimer: number | null = null;

    const onStatus = () => setConnection(collab.status);
    const onSynced = () => setSynced(collab.synced);
    const onRole = () => {
      if (collab.role) setRole(collab.role);
    };
    const onClosed = () => {
      if (collab.lastCloseCode === 4002) {
        reloadAfterRestore();
        return;
      }
      if (collab.lastCloseCode === 4403 || collab.lastCloseCode === 4404) {
        setError(
          collab.lastCloseCode === 4404 ? "Документ удалён" : "Доступ к документу закрыт"
        );
        leaveTimer = window.setTimeout(() => navigate("/"), 1500);
      }
    };

    collab.on("status", onStatus);
    collab.on("synced", onSynced);
    collab.on("role", onRole);
    collab.on("closed", onClosed);
    onStatus();
    onSynced();
    onRole();
    collab.connect();

    return () => {
      collab.off("status", onStatus);
      collab.off("synced", onSynced);
      collab.off("role", onRole);
      collab.off("closed", onClosed);
      if (leaveTimer !== null) window.clearTimeout(leaveTimer);
    };
  }, [collab, navigate, reloadAfterRestore]);

  useEffect(() => {
    if (editor) editor.setEditable(canEdit && synced, false);
  }, [editor, canEdit, synced]);

  const trySeed = useCallback(() => {
    if (!editor || !collab.seedRequested || !collab.synced) return;
    collab.seedRequested = false;
    if (info.content && editor.isEmpty) {
      editor.commands.setContent(info.content, false);
    }
  }, [editor, collab, info.content]);

  useEffect(() => {
    trySeed();
    collab.on("seed", trySeed);
    return () => collab.off("seed", trySeed);
  }, [collab, trySeed]);

  useEffect(() => {
    trySeed();
  }, [synced, trySeed]);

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
      await reload();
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

  const openPanel = (next: "ai" | "versions") => setPanel(panel === next ? null : next);

  const sendToAi = (action: SendAction, options?: SendOptions) => {
    setPanel("ai");
    chat.send(action, options);
  };

  const summarize = () => {
    setPanel("ai");
    chat.summarize();
  };

  return (
    <div className="doc-page">
      <div className="doc-main">
        <div className="doc-topbar">
          <button className="icon menu-btn" onClick={openSidebar} aria-label="Меню">
            ☰
          </button>
          <input
            className="title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={handleTitleBlur}
            disabled={!canEdit}
          />
          <Participants participants={participants} />
          <div className="status-group">
            <span className={`conn-status ${connection}`}>{connectionLabels[connection]}</span>
            {canEdit && <span className={`save-status ${saveStatus}`}>{saveLabels[saveStatus]}</span>}
          </div>
          <div className="head-buttons">
            <button className="ghost" onClick={() => openPanel("versions")}>
              Версии
            </button>
            <button className="ghost" onClick={() => openPanel("ai")}>
              AI-чат
            </button>
            {role === "owner" && <button onClick={() => setShareOpen(true)}>Доступ</button>}
          </div>
        </div>

        <div className="doc-scroll">
          <div className="doc-inner">
            {!canEdit && <div className="readonly-note">Режим просмотра: редактирование недоступно</div>}
            {error && <div className="error">{error}</div>}
            {editor && canEdit && <Toolbar editor={editor} onUploadImage={handleUploadImage} />}
            <div className="editor-sheet">
              <EditorContent editor={editor} />
            </div>
          </div>
        </div>

        <AiComposer canEdit={canEdit} busy={chat.busy} onSend={sendToAi} onSummary={summarize} />
      </div>

      {panel && (
        <aside className="side-panel">
          <div className="panel-tabs">
            <button className={`tab${panel === "ai" ? " active" : ""}`} onClick={() => setPanel("ai")}>
              AI-чат
            </button>
            <button className={`tab${panel === "versions" ? " active" : ""}`} onClick={() => setPanel("versions")}>
              Версии
            </button>
            <span className="spacer" />
            <button className="icon" onClick={() => setPanel(null)} aria-label="Закрыть панель">
              ✕
            </button>
          </div>
          {panel === "ai" ? (
            <AiChatPanel
              messages={chat.messages}
              busy={chat.busy}
              canEdit={canEdit}
              onApply={chat.apply}
              onDismiss={chat.dismiss}
            />
          ) : (
            <VersionsPanel
              documentId={id}
              canEdit={canEdit}
              onFlush={() => flushRef.current()}
              onRestored={reloadAfterRestore}
            />
          )}
        </aside>
      )}

      {shareOpen && (
        <ShareDialog
          documentId={id}
          online={participants.map((p) => p.userId)}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  const { openSidebar } = useLayout();
  return (
    <div className="home">
      <button className="icon menu-btn home-top" onClick={openSidebar} aria-label="Меню">
        ☰
      </button>
      {children}
    </div>
  );
}

function DocumentLoader({ id }: { id: number }) {
  const { user } = useAuth();
  const [info, setInfo] = useState<DocumentDetails | null>(null);
  const [collab, setCollab] = useState<CollabProvider | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    documentsApi
      .get(id)
      .then((doc) => {
        if (!cancelled) setInfo(doc);
      })
      .catch(() => {
        if (!cancelled) setError("Не удалось открыть документ. Возможно, у вас нет доступа.");
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    const provider = new CollabProvider(id, getToken() ?? "");
    if (user) {
      provider.awareness.setLocalStateField("userId", user.userId);
      provider.awareness.setLocalStateField("user", {
        name: user.name,
        color: colorForUser(user.userId)
      });
    }
    setCollab(provider);
    return () => provider.destroy();
  }, [id, user]);

  if (error) {
    return (
      <Notice>
        <div className="error">{error}</div>
        <Link to="/">На главную</Link>
      </Notice>
    );
  }

  if (!info || !collab) {
    return (
      <Notice>
        <p className="muted">Загрузка...</p>
      </Notice>
    );
  }

  return <DocumentEditor id={id} info={info} collab={collab} />;
}

export default function DocumentPage() {
  const { id } = useParams();
  const numericId = Number(id);
  if (!Number.isInteger(numericId)) return <p className="muted">Документ не найден</p>;
  return <DocumentLoader key={numericId} id={numericId} />;
}
