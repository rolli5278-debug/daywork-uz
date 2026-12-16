import { useEffect, useRef, useState } from "react";
import { NavLink, Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Bell, ClipboardList, Home, LifeBuoy, MessageCircle, Plus, Search, UserRound, WifiOff } from "lucide-react";
import { LogoMark } from "@/components/mardikor/Logo";
import { useNotify } from "@/lib/notify";
import { AppBarSlot } from "./AppBar";
import { App, haptic, hideSplash, toastShort } from "./native";
import { isNative } from "./env";

const ROOTS = ["/", "/zayavkalar", "/mening", "/chat", "/profil"];
const TITLES: [RegExp, string][] = [
  [/^\/zayavkalar$/, "Zayavkalar"], [/^\/chat$/, "Chatlar"], [/^\/chat\//, "Chat"], [/^\/bildirishnomalar$/, "Bildirishnomalar"], [/^\/mening$/, "Mening ishlarim"], [/^\/balans$/, "Balans"], [/^\/profil$/, "Profil"],
  [/^\/zayavka-yangi$/, "Yangi zayavka"], [/^\/kirish$/, "Kirish"], [/^\/rol$/, "Rolni tanlang"], [/^\/reyting$/, "Reyting"],
  [/^\/yordam$/, "Yordam"], [/^\/yordam\//, "Murojaat"], [/^\/u\//, "Foydalanuvchi"], [/^\/maxfiylik$/, "Maxfiylik siyosati"], [/^\/admin$/, "Admin"],
];
const NAV = [
  { to: "/", label: "Bosh", Icon: Home },
  { to: "/zayavkalar", label: "Zayavkalar", Icon: Search },
  { to: "/mening", label: "Ishlarim", Icon: ClipboardList },
  { to: "/chat", label: "Chat", Icon: MessageCircle },
  { to: "/profil", label: "Profil", Icon: UserRound },
];

function useOnline() {
  const [on, setOn] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const u = () => setOn(true), d = () => setOn(false);
    window.addEventListener("online", u); window.addEventListener("offline", d);
    return () => { window.removeEventListener("online", u); window.removeEventListener("offline", d); };
  }, []);
  return on;
}

/** The mobile frame: top app bar, content, bottom navigation bar, floating button, Android back button. */
export default function MobileShell() {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const online = useOnline();
  const { unread, chatUnread } = useNotify();
  const isRoot = ROOTS.includes(pathname);
  const title = pathname === "/" ? "" : TITLES.find(([r]) => r.test(pathname))?.[1] ?? "Daywork";
  const showFab = pathname === "/zayavkalar" || pathname === "/mening";
  const pathRef = useRef(pathname); pathRef.current = pathname;

  useEffect(() => { hideSplash(); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  // Android hardware/gesture back: sub-page → back; other tab → home; home → press twice to exit.
  useEffect(() => {
    if (!isNative()) return;
    let last = 0;
    const sub = App.addListener("backButton", () => {
      const p = pathRef.current;
      if (!ROOTS.includes(p)) { if (window.history.length > 1) nav(-1); else nav("/"); return; }
      if (p !== "/") { nav("/"); return; }
      const now = Date.now();
      if (now - last < 2000) App.exitApp(); else { last = now; toastShort("Chiqish uchun yana bir marta bosing"); }
    });
    return () => { sub.then((s) => s.remove()).catch(() => {}); };
  }, [nav]);

  return (
    <div className="mobile-ui min-h-dvh bg-background">
      <header className="fixed inset-x-0 top-0 z-40 bg-primary text-primary-foreground shadow-sm" style={{ paddingTop: "var(--sat)" }}>
        <div className="flex h-14 items-center gap-1 px-2">
          {isRoot ? (
            pathname === "/" ? (
              <Link to="/" className="flex items-center gap-2 pl-2 font-display text-lg font-bold">
                <LogoMark size={32} />Daywork
              </Link>
            ) : <h1 className="pl-3 text-xl font-semibold">{title}</h1>
          ) : (
            <>
              <button aria-label="Orqaga" className="grid h-12 w-12 place-items-center rounded-full active:bg-white/15" onClick={() => { haptic(); if (window.history.length > 1) nav(-1); else nav("/"); }}>
                <ArrowLeft className="h-6 w-6" />
              </button>
              <h1 className="truncate text-lg font-semibold">{title}</h1>
            </>
          )}
          <div className="ml-auto flex items-center">
            <div ref={setSlot} className="flex items-center" />
            <Link to="/bildirishnomalar" aria-label="Bildirishnomalar" onClick={() => haptic()} className="relative grid h-12 w-12 place-items-center rounded-full active:bg-white/15">
              <Bell className="h-5 w-5" />
              {unread > 0 && <span className="absolute right-2 top-2 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold leading-none text-accent-foreground">{unread > 99 ? "99+" : unread}</span>}
            </Link>
            <Link to="/yordam" aria-label="Yordam" className="grid h-12 w-12 place-items-center rounded-full active:bg-white/15"><LifeBuoy className="h-5 w-5" /></Link>
          </div>
        </div>
        {!online && (
          <div role="status" className="flex items-center justify-center gap-2 bg-amber-400 px-3 py-1.5 text-xs font-semibold text-amber-950">
            <WifiOff className="h-3.5 w-3.5" /> Internet aloqasi yo‘q — ulanganingizda yangilanadi
          </div>
        )}
      </header>

      <AppBarSlot.Provider value={slot}>
        <div style={{ paddingTop: "calc(var(--sat) + 3.5rem)", paddingBottom: isRoot ? "calc(var(--nav-h) + var(--sab))" : "var(--sab)" }}>
          <Outlet />
        </div>
      </AppBarSlot.Provider>

      {showFab && (
        <Link
          to="/zayavka-yangi"
          onClick={() => haptic()}
          className="fixed right-4 z-30 flex h-14 items-center gap-2 rounded-2xl bg-accent px-5 font-semibold text-accent-foreground shadow-lg shadow-black/20 active:scale-95"
          style={{ bottom: "calc(var(--nav-h) + var(--sab) + 16px)" }}
        >
          <Plus className="h-6 w-6" /> Zayavka
        </Link>
      )}

      {isRoot && (
        <nav aria-label="Asosiy menyu" className="fixed inset-x-0 bottom-0 z-40 border-t bg-card" style={{ paddingBottom: "var(--sab)" }}>
          <ul className="mx-auto flex h-[var(--nav-h)] max-w-md items-stretch justify-between px-1">
            {NAV.map(({ to, label, Icon }) => (
              <li key={to} className="flex-1">
                <NavLink to={to} end={to === "/"} onClick={() => haptic()} className="group flex h-full flex-col items-center justify-center gap-1">
                  {({ isActive }) => (
                    <>
                      <span className={"grid h-8 w-16 place-items-center rounded-full transition-colors " + (isActive ? "bg-primary/15 text-primary" : "text-muted-foreground group-active:bg-muted")}>
                        <span className="relative"><Icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.4 : 2} />
                          {to === "/chat" && chatUnread > 0 && <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold leading-none text-accent-foreground">{chatUnread > 99 ? "99+" : chatUnread}</span>}
                        </span>
                      </span>
                      <span className={"text-[11px] leading-none " + (isActive ? "font-bold text-primary" : "font-medium text-muted-foreground")}>{label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
