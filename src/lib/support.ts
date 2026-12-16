// Support desk (user → admin tickets) and the FAQ that admins write and publish (stored in Supabase).
export type TicketStatus = "open" | "answered" | "closed";
export type Ticket = {
  id: string; number: number; user_id: string; category: string; subject: string; status: TicketStatus;
  assigned_to: string | null; unread_user: boolean; unread_admin: boolean; created_at: string; updated_at: string;
};
export type TicketMessage = { id: number; ticket_id: string; author_id: string | null; from_admin: boolean; body: string; created_at: string };

export const TICKET_CATEGORIES = ["Hisob va kirish", "Zayavka va ish", "To‘lov va balans", "Baholash va shikoyat", "Taklif", "Boshqa"];
export const MAX_OPEN_TICKETS = 3;
export const MAX_MESSAGE = 1000;
export const STATUS_LABEL: Record<TicketStatus, string> = { open: "Ochiq", answered: "Javob berildi", closed: "Yopilgan" };

export type FaqStatus = "draft" | "published";
export type Faq = {
  id: string; category: string; question: string; answer: string; status: FaqStatus; position: number;
  author_id: string | null; created_at: string; updated_at: string; published_at: string | null;
};
export const FAQ_CATEGORIES = ["Umumiy", "Hisob va xavfsizlik", "Ish beruvchilar uchun", "Ishchilar uchun", "To‘lov va balans", "Reyting va shikoyatlar"];

export const faqLink = (id: string) => `${location.origin}/yordam#${id}`;
