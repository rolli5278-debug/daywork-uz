// Signed-in user + live counters (notifications, unread chats, support) for the whole app.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { sb } from "./supabase";
import { appInForeground, isNative, nativeNotify } from "./native";
import type { Profile } from "./mardikor";

export type Notification = { id: number; kind: string; title: string; body: string; link: string; created_at: string; read_at: string | null };

type Ctx = {
  ready: boolean;
  user: Profile | null;
  refresh: () => Promise<void>;
  notifications: Notification[];
  unread: number;
  chatUnread: number;
  ticketUnread: number;
  adminTickets: number;
  reloadCounts: () => void;
};
const SessionCtx = createContext<Ctx>({
  ready: false, user: null, refresh: async () => {}, notifications: [], unread: 0, chatUnread: 0, ticketUnread: 0, adminTickets: 0, reloadCounts: () => {},
});

export function SessionProvider({ children, onNavigate }: { children: ReactNode; onNavigate: (to: string) => void }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<Profile | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [chatUnread, setChatUnread] = useState(0);
  const [ticketUnread, setTicketUnread] = useState(0);
  const [adminTickets, setAdminTickets] = useState(0);
  const uid = user?.id;
  const nav = useRef(onNavigate);
  nav.current = onNavigate;

  const load = useCallback(async () => {
    const { data } = await sb.auth.getSession();
    const id = data.session?.user.id;
    if (!id) { setUser(null); setReady(true); return; }
    const { data: p } = await sb.from("dw_profiles").select("*").eq("id", id).maybeSingle();
    if (p?.blocked) {
      await sb.auth.signOut();
      toast.error("Hisobingiz administrator tomonidan bloklangan.");
      setUser(null);
    } else setUser((p as Profile) ?? null);
    setReady(true);
  }, []);

  useEffect(() => {
    load();
    const { data } = sb.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") setTimeout(load, 0);
    });
    return () => data.subscription.unsubscribe();
  }, [load]);

  const reloadCounts = useCallback(async () => {
    if (!uid) { setNotifications([]); setChatUnread(0); setTicketUnread(0); setAdminTickets(0); return; }
    const [n, c, t] = await Promise.all([
      sb.from("dw_notifications").select("id,kind,title,body,link,created_at,read_at").order("id", { ascending: false }).limit(30),
      sb.rpc("dw_my_chats"),
      sb.from("dw_tickets").select("id,user_id,unread_user,unread_admin,status"),
    ]);
    setNotifications((n.data as Notification[]) ?? []);
    setChatUnread(((c.data as { unread: number }[]) ?? []).reduce((s, x) => s + (x.unread > 0 ? 1 : 0), 0));
    const tickets = (t.data as { user_id: string; unread_user: boolean; unread_admin: boolean; status: string }[]) ?? [];
    setTicketUnread(tickets.filter((x) => x.user_id === uid && x.unread_user).length);
    setAdminTickets(tickets.filter((x) => x.unread_admin && x.status !== "closed").length);
  }, [uid]);

  useEffect(() => { reloadCounts(); }, [reloadCounts]);

  // Live: new notifications for me → toast + counters.
  useEffect(() => {
    if (!uid) return;
    const ch = sb.channel("me-" + uid)
      .on("postgres_changes", { event: "*", schema: "public", table: "dw_notifications", filter: `user_id=eq.${uid}` }, (pl) => {
        reloadCounts();
        const n = pl.new as Notification;
        if (pl.eventType !== "INSERT" && pl.eventType !== "UPDATE") return;
        if (n.read_at) return;
        // Do not toast a chat message while that chat is open.
        if (location.pathname === n.link) return;
        if (pl.eventType === "UPDATE" && n.kind !== "message") return;
        if (isNative() && !appInForeground()) { nativeNotify(n).catch(() => {}); return; }
        toast(n.title, { description: n.body, action: { label: "Ochish", onClick: () => nav.current(n.link) } });
      })
      .subscribe();
    // The profile (balance, role, blocked) can change on the server too.
    const iv = setInterval(() => { load(); }, 60_000);
    return () => { sb.removeChannel(ch); clearInterval(iv); };
  }, [uid, reloadCounts, load]);

  const value = useMemo<Ctx>(() => ({
    ready, user, refresh: load, notifications, unread: notifications.filter((n) => !n.read_at).length,
    chatUnread, ticketUnread, adminTickets, reloadCounts,
  }), [ready, user, load, notifications, chatUnread, ticketUnread, adminTickets, reloadCounts]);
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export const useSession = () => useContext(SessionCtx);
