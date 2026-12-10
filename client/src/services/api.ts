import { AuthResponse, DocumentDetails, DocumentListItem, Member } from "../types";

export const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:5000";

export function getToken() {
  return localStorage.getItem("token");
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
    throw new Error(text || res.statusText);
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
    request<void>(`/api/documents/${id}/members/${userId}`, { method: "DELETE" })
};

export const uploadsApi = {
  uploadImage: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const result = await request<{ url: string }>("/api/uploads", { method: "POST", body: form });
    return API_BASE + result.url;
  }
};
