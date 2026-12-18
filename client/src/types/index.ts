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

export type Role = "owner" | "editor" | "viewer";

export interface DocumentListItem {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
  role: Role;
  ownerName: string;
}

export interface DocumentDetails {
  id: number;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  role: Role;
}

export interface Member {
  userId: number;
  name: string;
  email: string;
  role: Role;
  isBanned: boolean;
}

export interface Participant {
  userId: number;
  name: string;
  color: string;
  isMe: boolean;
}

export type SaveStatus = "saved" | "saving" | "error";

export interface VersionListItem {
  id: number;
  label: string;
  createdAt: string;
  authorName: string;
}

export interface VersionDetails extends VersionListItem {
  title: string;
  content: string;
}

export type AiAction = "continue" | "shorten" | "translate" | "tone" | "fix" | "rewrite" | "generate";

export interface AiSummary {
  summary: string;
  keyPoints: string[];
}
