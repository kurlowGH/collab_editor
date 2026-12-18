import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { documentsApi } from "../services/api";
import { DocumentListItem } from "../types";
import { useDebounce } from "../hooks/useDebounce";

interface DocumentsContextValue {
  documents: DocumentListItem[];
  loading: boolean;
  error: string;
  search: string;
  setSearch: (value: string) => void;
  reload: () => Promise<void>;
  create: (title: string) => Promise<DocumentListItem>;
  rename: (id: number, title: string) => Promise<void>;
  remove: (id: number) => Promise<void>;
}

const DocumentsContext = createContext<DocumentsContextValue | null>(null);

export function DocumentsProvider({ children }: { children: ReactNode }) {
  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search, 300);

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
    load(debounced);
  }, [debounced, load]);

  const reload = useCallback(() => load(debounced), [load, debounced]);

  const create = useCallback(
    async (title: string) => {
      const doc = await documentsApi.create(title);
      await load(debounced);
      return doc;
    },
    [load, debounced]
  );

  const rename = useCallback(
    async (id: number, title: string) => {
      await documentsApi.rename(id, title);
      await load(debounced);
    },
    [load, debounced]
  );

  const remove = useCallback(
    async (id: number) => {
      await documentsApi.remove(id);
      await load(debounced);
    },
    [load, debounced]
  );

  const value = useMemo(
    () => ({ documents, loading, error, search, setSearch, reload, create, rename, remove }),
    [documents, loading, error, search, reload, create, rename, remove]
  );

  return <DocumentsContext.Provider value={value}>{children}</DocumentsContext.Provider>;
}

export function useDocuments() {
  const ctx = useContext(DocumentsContext);
  if (!ctx) throw new Error("useDocuments must be used inside DocumentsProvider");
  return ctx;
}
