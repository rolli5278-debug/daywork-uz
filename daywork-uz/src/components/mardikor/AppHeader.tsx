import { Link, NavLink } from "react-router-dom";
import { useEffect, useState } from "react";
import { Bell, LifeBuoy, MessageCircle, ShieldCheck } from "lucide-react";
import { LogoMark } from "./Logo";
import { useNotify } from "@/lib/notify";
import { store, type User } from "@/lib/mardikor";
import { TelegramButton } from "./TelegramButton";
import { tickets } from "@/lib/support";
import { isMobileUI } from "@/mobile/env";

const Dot = ({ n }: { n: number }) => (n > 0 ? <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-white" aria-label={`${n} ta yangi`}>{n}</span> : null);

const nl = ({ isActive }: { isActive: boolean }) => (isActive ? "hover:text-primary text-primary" : "hover:text-primary");

export function AppHeader() {
  const [p, setP] = useState<User | null>(null);
  const [unread, setUnread] = useState(0);
  const [adminNew, setAdminNew] = useState(0);
  const { unread: notifUnread, chatUnread } = useNotify();
  useEffect(() => {
    const u = store.profile(); setP(u);
    if (u) { setUnread(tickets.unreadForUser(u.id)); if (u.role === "admin") setAdminNew(tickets.unreadForAdmin()); }
  }, []);
  if (isMobileUI()) return null; // the mobile interface has its own top app bar
  return (
    <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
        <Link to="/" className="flex shrink-0 items-center gap-2 font-display text-base font-bold sm:text-lg">
          <LogoMark size={34} />
          <span className="max-[400px]:sr-only">Daywork</span>
        </Link>
        <nav className="flex items-center gap-3 text-sm font-medium sm:gap-4">
          <NavLink to="/zayavkalar" className={nl}>Zayavkalar</NavLink>
          <NavLink to="/reyting" className={(a) => nl(a) + " hidden sm:inline"}>Reyting</NavLink>
          <NavLink to="/yordam" className={(a) => nl(a) + " relative inline-flex items-center gap-1"} aria-label="Yordam">
            <LifeBuoy className="h-4 w-4" /><span className="hidden lg:inline">Yordam</span><Dot n={unread} />
          </NavLink>
          {p && <NavLink to="/chat" className={(a) => nl(a) + " relative inline-flex items-center gap-1"} aria-label="Chat"><MessageCircle className="h-4 w-4" /><span className="hidden lg:inline">Chat</span><Dot n={chatUnread} /></NavLink>}
          {p && <NavLink to="/bildirishnomalar" className={(a) => nl(a) + " relative inline-flex items-center"} aria-label="Bildirishnomalar"><Bell className="h-4 w-4" /><Dot n={notifUnread} /></NavLink>}
          {p && <NavLink to="/balans" className={(a) => nl(a) + " hidden md:inline"}>Balans</NavLink>}
          {p && <NavLink to="/mening" className={(a) => nl(a) + " hidden md:inline"}>Mening ishlarim</NavLink>}
          {p?.role === "admin" && (
            <NavLink to="/admin" className={(a) => nl(a) + " relative inline-flex items-center gap-1"}><ShieldCheck className="h-4 w-4" /><span className="hidden sm:inline">Admin</span><Dot n={adminNew} /></NavLink>
          )}
          <TelegramButton variant="icon" />
          {p ? (
            <Link to="/rol" className="rounded-full bg-secondary px-3 py-1.5 whitespace-nowrap">{p.name.split(" ")[0]}<span className="hidden sm:inline"> · {p.id}</span></Link>
          ) : (
            <Link to="/kirish" className="rounded-full bg-primary px-3 py-2 text-primary-foreground sm:px-4">Kirish</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
