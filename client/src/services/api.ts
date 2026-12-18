import {
  AiAction,
  AiSummary,
  AuthResponse,
  DocumentDetails,
  DocumentListItem,
  Member,
  VersionDetails,
  VersionListItem
} from "../types";

export const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:5000";

export function getToken() {
  return localStorage.getItem("token");
}

function parseError(text: string): string {
  if (!text) return "";
  try {
    const data = JSON.parse(text);
    if (typeof data === "string") return data;
    if (data && typeof data === "object") {
      if (data.errors && typeof data.errors === "object") {
        const first = Object.values(data.errors as Record<string, string[]>)[0];
        if (Array.isArray(first) && first.length > 0) return first[0];
      }
      if (typeof data.title === "string") return data.title;
    }
  } catch {
    return text;
  }
  return text;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isForm = options.body instanceof FormData;
  const headers: Record<string, string> = isForm ? {} : { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(API_BASE + path, { ...options, headers });

  if (res.status === 401 && token) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/login";
    throw new Error("Сессия истекла");
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(parseError(text) || res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const authApi = {
  register: (email: string, name: string, password: string) =>
    request<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, name, password })
    }),
  login: (email: string, password: string) =>
    request<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    })
};

export const documentsApi = {
  list: (search: string) =>
    request<DocumentListItem[]>(`/api/documents?search=${encodeURIComponent(search)}`),
  get: (id: number) => request<DocumentDetails>(`/api/documents/${id}`),
  create: (title?: string) =>
    request<DocumentListItem>("/api/documents", {
      method: "POST",
      body: JSON.stringify({ title })
    }),
  rename: (id: number, title: string) =>
    request<DocumentListItem>(`/api/documents/${id}/title`, {
      method: "PUT",
      body: JSON.stringify({ title })
    }),
  saveContent: (id: number, content: string) =>
    request<void>(`/api/documents/${id}/content`, {
      method: "PUT",
      body: JSON.stringify({ content })
    }),
  remove: (id: number) => request<void>(`/api/documents/${id}`, { method: "DELETE" }),
  members: (id: number) => request<Member[]>(`/api/documents/${id}/members`),
  addMember: (id: number, email: string, role: string) =>
    request<Member>(`/api/documents/${id}/members`, {
      method: "POST",
      body: JSON.stringify({ email, role })
    }),
  updateMember: (id: number, userId: number, role: string) =>
    request<Member>(`/api/documents/${id}/members/${userId}`, {
      method: "PUT",
      body: JSON.stringify({ role })
    }),
  removeMember: (id: number, userId: number) =>
    request<void>(`/api/documents/${id}/members/${userId}`, { method: "DELETE" }),
  banMember: (id: number, userId: number) =>
    request<Member>(`/api/documents/${id}/members/${userId}/ban`, { method: "POST" }),
  unbanMember: (id: number, userId: number) =>
    request<Member>(`/api/documents/${id}/members/${userId}/unban`, { method: "POST" })
};

export const uploadsApi = {
  uploadImage: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const result = await request<{ url: string }>("/api/uploads", { method: "POST", body: form });
    return API_BASE + result.url;
  }
};

export const versionsApi = {
  list: (documentId: number) => request<VersionListItem[]>(`/api/documents/${documentId}/versions`),
  get: (documentId: number, versionId: number) =>
    request<VersionDetails>(`/api/documents/${documentId}/versions/${versionId}`),
  create: (documentId: number, label: string) =>
    request<VersionListItem>(`/api/documents/${documentId}/versions`, {
      method: "POST",
      body: JSON.stringify({ label })
    }),
  restore: (documentId: number, versionId: number) =>
    request<DocumentDetails>(`/api/documents/${documentId}/versions/${versionId}/restore`, {
      method: "POST"
    })
};

export interface TransformPayload {
  documentId: number;
  action: AiAction;
  text: string;
  instruction?: string;
  language?: string;
  tone?: string;
  context?: string;
}

export const aiApi = {
  transform: (payload: TransformPayload) =>
    request<{ result: string }>("/api/ai/transform", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  summary: (documentId: number) =>
    request<AiSummary>("/api/ai/summary", {
      method: "POST",
      body: JSON.stringify({ documentId })
    })
};
