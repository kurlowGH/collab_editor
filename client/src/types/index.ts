export interface AuthResponse {
  token: string;
  userId: number;
  name: string;
  email: string;
}

export interface User {
  userId: number;
  name: string;
  email: string;
}

export interface DocumentListItem {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetails {
  id: number;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export type SaveStatus = "saved" | "saving" | "error";
