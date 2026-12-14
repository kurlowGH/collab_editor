import * as Y from "yjs";
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates
} from "y-protocols/awareness";
import { API_BASE } from "../services/api";

const MSG_UPDATE = 0;
const MSG_AWARENESS = 1;
const MSG_SYNCED = 4;
const MSG_SEED = 6;
const MSG_SNAPSHOT = 7;
const MSG_PEER = 9;
const MSG_ROLE = 10;

const SNAPSHOT_THRESHOLD = 100;
const FLUSH_DELAY = 30;

export type ConnectionStatus = "connecting" | "connected" | "disconnected";
export type CollabRole = "viewer" | "editor" | "owner";
export type CollabEvent = "status" | "synced" | "role" | "closed" | "seed";

type Listener = () => void;

const ROLES: CollabRole[] = ["viewer", "editor", "owner"];

export class CollabProvider {
  readonly doc = new Y.Doc();
  readonly awareness = new Awareness(this.doc);

  status: ConnectionStatus = "connecting";
  synced = false;
  role: CollabRole | null = null;
  lastCloseCode: number | null = null;
  seedRequested = false;

  private readonly url: string;
  private readonly token: string;
  private ws: WebSocket | null = null;
  private listeners = new Map<CollabEvent, Set<Listener>>();
  private started = false;
  private destroyed = false;
  private stopped = false;
  private dirty = false;
  private attempts = 0;
  private reconnectTimer: number | null = null;
  private flushTimer: number | null = null;
  private buffer: Uint8Array[] = [];

  constructor(documentId: number, token: string) {
    this.url = `${API_BASE.replace(/^http/, "ws")}/ws/documents/${documentId}`;
    this.token = token;
    this.doc.on("update", this.handleDocUpdate);
    this.awareness.on("update", this.handleAwarenessUpdate);
  }

  get canEdit() {
    return this.role === "editor" || this.role === "owner";
  }

  on(event: CollabEvent, listener: Listener) {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener);
  }

  off(event: CollabEvent, listener: Listener) {
    this.listeners.get(event)?.delete(listener);
  }

  connect() {
    if (this.started || this.destroyed) return;
    this.started = true;
    this.open();
  }

  destroy() {
    if (this.destroyed) return;
    this.flush();
    this.awareness.setLocalState(null);
    this.destroyed = true;
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    if (this.flushTimer !== null) window.clearTimeout(this.flushTimer);
    const ws = this.ws;
    this.ws = null;
    if (ws) ws.close(1000);
    this.awareness.destroy();
    this.doc.destroy();
    this.listeners.clear();
  }

  private emit(event: CollabEvent) {
    this.listeners.get(event)?.forEach((listener) => listener());
  }

  private setStatus(status: ConnectionStatus) {
    this.status = status;
    this.emit("status");
  }

  private open() {
    if (this.destroyed || this.stopped) return;
    this.setStatus("connecting");

    const ws = new WebSocket(`${this.url}?access_token=${encodeURIComponent(this.token)}`);
    ws.binaryType = "arraybuffer";
    this.ws = ws;

    ws.onopen = () => {
      this.attempts = 0;
      this.setStatus("connected");
      this.send(MSG_AWARENESS, encodeAwarenessUpdate(this.awareness, [this.doc.clientID]));
    };
    ws.onmessage = (event) => this.handleMessage(new Uint8Array(event.data as ArrayBuffer));
    ws.onclose = (event) => this.handleClose(event.code, ws);
    ws.onerror = () => {};
  }

  private handleClose(code: number, ws: WebSocket) {
    if (this.ws !== ws) return;
    this.ws = null;
    this.synced = false;
    this.lastCloseCode = code;

    const others = Array.from(this.awareness.getStates().keys()).filter((id) => id !== this.doc.clientID);
    if (others.length > 0) removeAwarenessStates(this.awareness, others, this);

    this.setStatus("disconnected");
    this.emit("synced");
    this.emit("closed");

    if (code === 4403 || code === 4404 || code === 4002) {
      this.stopped = true;
      return;
    }

    const delay = code === 4001 ? 0 : Math.min(1000 * 2 ** this.attempts, 8000);
    this.attempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.open();
    }, delay);
  }

  private handleMessage(data: Uint8Array) {
    if (data.length === 0) return;
    const type = data[0];
    const body = data.subarray(1);

    switch (type) {
      case MSG_UPDATE:
        Y.applyUpdate(this.doc, body, this);
        break;
      case MSG_AWARENESS:
        applyAwarenessUpdate(this.awareness, body, this);
        break;
      case MSG_ROLE:
        this.role = ROLES[body[0]] ?? "viewer";
        this.emit("role");
        break;
      case MSG_SYNCED: {
        const view = new DataView(body.buffer, body.byteOffset, body.byteLength);
        this.handleSynced(view.getInt32(0), view.getBigInt64(4));
        break;
      }
      case MSG_SEED:
        this.seedRequested = true;
        this.emit("seed");
        break;
      case MSG_PEER:
        this.send(
          MSG_AWARENESS,
          encodeAwarenessUpdate(this.awareness, Array.from(this.awareness.getStates().keys()))
        );
        break;
    }
  }

  private handleSynced(count: number, maxId: bigint) {
    this.synced = true;
    this.emit("synced");
    if (!this.canEdit) return;

    if (this.dirty) {
      this.dirty = false;
      this.send(MSG_UPDATE, Y.encodeStateAsUpdate(this.doc));
      return;
    }

    if (count > SNAPSHOT_THRESHOLD) {
      const state = Y.encodeStateAsUpdate(this.doc);
      const payload = new Uint8Array(8 + state.length);
      new DataView(payload.buffer).setBigInt64(0, maxId);
      payload.set(state, 8);
      this.send(MSG_SNAPSHOT, payload);
    }
  }

  private handleDocUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === this) return;
    if (!this.canEdit) return;
    if (!this.synced || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.dirty = true;
      return;
    }
    this.buffer.push(update);
    if (this.flushTimer === null) {
      this.flushTimer = window.setTimeout(() => this.flush(), FLUSH_DELAY);
    }
  };

  private handleAwarenessUpdate = (
    changes: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown
  ) => {
    if (origin === this) return;
    const changed = changes.added.concat(changes.updated, changes.removed);
    if (changed.length === 0) return;
    this.send(MSG_AWARENESS, encodeAwarenessUpdate(this.awareness, changed));
  };

  private flush() {
    if (this.flushTimer !== null) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.buffer.length === 0) return;
    const merged = this.buffer.length === 1 ? this.buffer[0] : Y.mergeUpdates(this.buffer);
    this.buffer = [];
    if (!this.send(MSG_UPDATE, merged)) this.dirty = true;
  }

  private send(type: number, payload?: Uint8Array) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    const message = new Uint8Array(1 + (payload ? payload.length : 0));
    message[0] = type;
    if (payload) message.set(payload, 1);
    this.ws.send(message);
    return true;
  }
}
