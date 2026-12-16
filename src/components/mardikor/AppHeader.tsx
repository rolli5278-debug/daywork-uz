import { Link, NavLink, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { Bell, BellRing, CheckCheck, LifeBuoy, MessageCircle, ShieldCheck } from "lucide-react";
import { TelegramButton } from "./TelegramButton";
import { Logo } from "./Logo";
import { useSession } from "@/lib/session";
import { fmtDateTime } from "@/lib/mardikor";
import { rpc } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { isMobileUI } from "@/mobile/env";

const Dot = ({ n }: { n: number }) => (n > 0 ? <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-white" aria-label={`${n} ta yangi`}>{n > 99 ? "99+" : n}</span> : null);

const nl = ({ isActive }: { isActive: boolean }) => (isActive ? "hover:text-primary text-primary" : "hover:text-primary");

function NotificationBell() {
  const { notifications, unread, reloadCounts } = useSession();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const go = async (id: number, link: string) => {
    setOpen(false);
    await rpc("dw_mark_notifications_read", { p_ids: [id] }).catch(() => {});
    reloadCounts();
    nav(link);
  };
  const readAll = async () => { await rpc("dw_mark_notifications_read", {}).catch(() => {}); reloadCounts(); };
  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen(!open)} className="relative inline-flex items-center hover:text-primary" aria-label="Bildirishnomalar" aria-expanded={open}>
        {unread > 0 ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}<Dot n={unread} />
      </button>
      {open && (
        <div className="fixed inset-x-3 top-16 z-30 max-h-[70vh] overflow-auto rounded-2xl border bg-popover p-2 text-popover-foreground shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-8 sm:w-96">
          <div className="flex items-center justify-between px-2 py-1.5">
            <b className="text-sm">Bildirishnomalar</b>
            {unread > 0 && <button onClick={readAll} className="inline-flex items-center gap-1 text-xs text-primary hover:underline"><CheckCheck className="h-3.5 w-3.5" />Hammasini o‘qildi</button>}
          </div>
          {notifications.length === 0 && <p className="px-2 py-6 text-center text-sm text-muted-foreground">Hozircha bildirishnoma yo‘q.</p>}
          <ul>
            {notifications.map((n) => (
              <li key={n.id}>
                <button onClick={() => go(n.id, n.link)} className={cn("w-full rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-muted", !n.read_at && "bg-accent/15")}>
                  <span className="flex items-start gap-2">
                    {!n.read_at && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-snug">{n.title}</span>
                      {n.body && <span className="mt-0.5 block truncate text-muted-foreground">{n.body}</span>}
                      <span className="mt-0.5 block text-xs text-muted-foreground">{fmtDateTime(n.created_at)}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Link to="/profil#bildirishnoma" onClick={() => setOpen(false)} className="mt-1 block rounded-xl px-3 py-2 text-center text-xs text-primary hover:bg-muted">Bildirishnoma sozlamalari</Link>
        </div>
      )}
    </div>
  );
}

export function AppHeader() { return isMobileUI() ? null : <WebHeader />; }

function WebHeader() {
  const { user: p, chatUnread, ticketUnread, adminTickets } = useSession();
  return (
    <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
        <Link to="/" className="shrink-0 text-base sm:text-lg" aria-label="Daywork — bosh sahifa">
          <Logo className="max-[400px]:[&>span:last-child]:sr-only" />
        </Link>
        <nav className="flex items-center gap-3 text-sm font-medium sm:gap-4">
          <NavLink to="/zayavkalar" className={nl}>Zayavkalar</NavLink>
          <NavLink to="/reyting" className={(a) => nl(a) + " hidden sm:inline"}>Reyting</NavLink>
          {p && (
            <NavLink to="/chat" className={(a) => nl(a) + " relative inline-flex items-center gap-1"} aria-label="Xabarlar">
              <MessageCircle className="h-4 w-4" /><span className="hidden lg:inline">Chat</span><Dot n={chatUnread} />
            </NavLink>
          )}
          <NavLink to="/yordam" className={(a) => nl(a) + " relative hidden items-center gap-1 min-[420px]:inline-flex"} aria-label="Yordam">
            <LifeBuoy className="h-4 w-4" /><span className="hidden lg:inline">Yordam</span><Dot n={ticketUnread} />
          </NavLink>
          {p && <NavLink to="/balans" className={(a) => nl(a) + " hidden md:inline"}>Balans</NavLink>}
          {p && <NavLink to="/mening" className={(a) => nl(a) + " hidden md:inline"}>Mening ishlarim</NavLink>}
          {p?.role === "admin" && (
            <NavLink to="/admin" className={(a) => nl(a) + " relative inline-flex items-center gap-1"} aria-label="Admin"><ShieldCheck className="h-4 w-4" /><span className="hidden sm:inline">Admin</span><Dot n={adminTickets} /></NavLink>
          )}
          {p && <NotificationBell />}
          <span className="hidden sm:inline-flex"><TelegramButton variant="icon" /></span>
          {p ? (
            <Link to="/rol" className="rounded-full bg-secondary px-3 py-1.5 whitespace-nowrap">{p.name.split(" ")[0]}<span className="hidden sm:inline"> · {p.code}</span></Link>
          ) : (
            <Link to="/kirish" className="rounded-full bg-primary px-3 py-2 text-primary-foreground sm:px-4">Kirish</Link>
          )}
        </nav>
      </div>
    </header>
  );
}

/** Shown to guests on member-only pages. */
export function NeedLogin({ text }: { text: string }) {
  return (
    <div className="min-h-screen"><AppHeader />
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <p className="text-muted-foreground">{text}</p>
        <Link to="/kirish" className="mt-4 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Kirish</Link>
      </main>
    </div>
  );
}

export function Spinner() {
  return <span className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" aria-label="Yuklanmoqda" />;
}

/** Shown while the session or page data loads. */
export function PageLoader() {
  return (
    <div className="min-h-screen"><AppHeader />
      <main className="grid place-items-center py-24"><Spinner /></main>
    </div>
  );
}
