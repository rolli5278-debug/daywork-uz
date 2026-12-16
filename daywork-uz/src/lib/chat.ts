// Chat between the employer and a worker who accepted the job, plus in-app notifications.
// Everything goes through the shared "market" function; messages are polled (no realtime channel there).
import { call } from "@/lib/market";

export type ChatItem = { id: string; title: string; status: "active" | "done" | "cancelled"; unread: number; lastBody: string; lastAt: number | null; role: "worker" | "employer"; otherName: string };
export type ChatMessage = { id: number; mine: boolean; system: boolean; body: string; at: number };
export type ChatThread = { me: string; role: "worker" | "employer"; status: "active" | "done" | "cancelled"; jobTitle: string; other: { id: string; name: string; phone: string }; messages: ChatMessage[] };
export type NotificationItem = { id: number; kind: string; title: string; body: string; link: string; at: number; read: boolean };

export const chatApi = {
  list: () => call<{ chats: ChatItem[]; unread: number }>("chats"),
  open: (acceptanceId: string, after = 0) => call<ChatThread & { ok: true }>("messages", { acceptance_id: acceptanceId, after }),
  send: (acceptanceId: string, text: string) => call<{ message: ChatMessage }>("send_message", { acceptance_id: acceptanceId, text }).then((r) => r.message),
};
export const notifApi = {
  list: () => call<{ items: NotificationItem[]; unread: number }>("notifications"),
  readAll: () => call("mark_read"),
};
