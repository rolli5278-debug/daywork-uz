import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { LocalNotifications } from "@capacitor/local-notifications";
import { App } from "@capacitor/app";
import { store } from "@/lib/mardikor";
import { chatApi, notifApi, type NotificationItem } from "@/lib/chat";
import { isNative } from "@/mobile/env";

type Ctx = { items: NotificationItem[]; unread: number; chatUnread: number; refresh: () => Promise<void>; readAll: () => Promise<void> };
const NotifyCtx = createContext<Ctx>({ items: [], unread: 0, chatUnread: 0, refresh: async () => {}, readAll: async () => {} });
export const useNotify = () => useContext(NotifyCtx);

const POLL_MS = 15_000;
const seenKey = (uid: string) => "mk_notif_seen_" + uid;

/**
 * Polls the server for notifications and unread chat messages while the app is open.
 * New items pop up as a toast in the foreground and as an Android system notification when the app is in
 * the background but still running. (With the app fully closed the server also sends them to the person's
 * Telegram chat — there is no Firebase/FCM push in this build.)
 */
export function NotifyProvider({ children }: { children: ReactNode }) {
  const nav = useNavigate();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [chatUnread, setChatUnread] = useState(0);
  const busy = useRef(false);
  const permAsked = useRef(false);

  const alertNew = useCallback(async (fresh: NotificationItem[]) => {
    const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
    if (isNative() && hidden) {
      try {
        await LocalNotifications.schedule({ notifications: fresh.slice(0, 5).map((n) => ({ id: n.id % 2_000_000_000, title: n.title, body: n.body, extra: { link: n.link }, smallIcon: "ic_stat_icon", schedule: { at: new Date(Date.now() + 300) } })) });
      } catch { /* no permission */ }
      return;
    }
    for (const n of fresh.slice(0, 3)) toast(n.title, { description: n.body || undefined, action: { label: "Ochish", onClick: () => nav(n.link) } });
  }, [nav]);

  const refresh = useCallback(async () => {
    const p = store.profile();
    if (!p) { setItems([]); setUnread(0); setChatUnread(0); return; }
    if (busy.current) return;
    busy.current = true;
    try {
      const [n, c] = await Promise.all([notifApi.list(), chatApi.list()]);
      setItems(n.items); setUnread(n.unread); setChatUnread(c.unread);
      const key = seenKey(p.id);
      const stored = localStorage.getItem(key);
      const maxId = n.items.reduce((m, i) => Math.max(m, i.id), 0);
      if (stored === null) { localStorage.setItem(key, String(maxId)); return; } // first run on this phone: don't replay history
      const last = Number(stored) || 0;
      const fresh = n.items.filter((i) => i.id > last && !i.read).reverse();
      if (maxId > last) localStorage.setItem(key, String(maxId));
      if (fresh.length) await alertNew(fresh);
    } catch { /* offline: try again next tick */ } finally { busy.current = false; }
  }, [alertNew]);

  const readAll = useCallback(async () => { await notifApi.readAll().catch(() => {}); await refresh(); }, [refresh]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, POLL_MS);
    const vis = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("focus", refresh);
    window.addEventListener("mk-profile-changed", refresh);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); window.removeEventListener("focus", refresh); window.removeEventListener("mk-profile-changed", refresh); };
  }, [refresh]);

  // Android: ask for the notification permission once after the person has logged in, and open the right page on tap.
  useEffect(() => {
    if (!isNative()) return;
    const sub = LocalNotifications.addListener("localNotificationActionPerformed", (e) => {
      const link = (e.notification.extra as { link?: string } | undefined)?.link;
      if (link) nav(link);
    });
    const app = App.addListener("appStateChange", (s) => { if (s.isActive) refresh(); });
    return () => { sub.then((s) => s.remove()).catch(() => {}); app.then((s) => s.remove()).catch(() => {}); };
  }, [nav, refresh]);
  useEffect(() => {
    if (!isNative() || !store.profile() || permAsked.current) return;
    permAsked.current = true;
    LocalNotifications.requestPermissions().catch(() => {});
  }, [items]);

  const value = useMemo(() => ({ items, unread, chatUnread, refresh, readAll }), [items, unread, chatUnread, refresh, readAll]);
  return <NotifyCtx.Provider value={value}>{children}</NotifyCtx.Provider>;
}
