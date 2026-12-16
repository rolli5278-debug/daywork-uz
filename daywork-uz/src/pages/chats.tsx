import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, MessageCircle } from "lucide-react";
import { AppHeader } from "@/components/mardikor/AppHeader";
import { chatApi, type ChatItem } from "@/lib/chat";
import { store } from "@/lib/mardikor";
import { useHead } from "@/lib/head";

const when = (t: number | null) => { if (!t) return ""; const d = new Date(t); const today = new Date(); return d.toDateString() === today.toDateString() ? d.toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("uz-UZ", { day: "2-digit", month: "2-digit" }); };

export default function Chats() {
  const nav = useNavigate();
  const [list, setList] = useState<ChatItem[] | null>(null);
  const [err, setErr] = useState("");
  useHead("Chatlar — Daywork", "Ish beruvchi va ishchilar bilan suhbatlar.");
  useEffect(() => {
    if (!store.profile()) { nav("/kirish"); return; }
    const load = () => chatApi.list().then((r) => { setList(r.chats); setErr(""); }).catch((e) => setErr((e as Error).message));
    load(); const t = setInterval(load, 8000); return () => clearInterval(t);
  }, [nav]);
  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="mb-4 hidden font-display text-2xl font-bold sm:block">Chatlar</h1>
        {!list && !err && <p className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></p>}
        {err && <p className="py-6 text-center text-sm text-muted-foreground">{err}</p>}
        {list && list.length === 0 && (
          <div className="rounded-2xl border border-dashed p-8 text-center">
            <MessageCircle className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 font-semibold">Hali suhbat yo‘q</p>
            <p className="mt-1 text-sm text-muted-foreground">Ishchi zayavkani qabul qilganda ish beruvchi bilan chat shu yerda ochiladi.</p>
            <Link to="/zayavkalar" className="mt-4 inline-block text-sm font-semibold text-primary underline">Zayavkalarni ko‘rish</Link>
          </div>
        )}
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {list?.map((c) => (
            <li key={c.id}>
              <Link to={`/chat/${c.id}`} className="flex items-center gap-3 px-4 py-3.5 active:bg-muted">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary/10 font-bold text-primary">{c.otherName.slice(0, 1).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2"><span className="truncate font-semibold">{c.otherName}</span><span className="shrink-0 text-xs text-muted-foreground">{when(c.lastAt)}</span></span>
                  <span className="block truncate text-xs text-muted-foreground">{c.title} · {c.role === "worker" ? "Ish beruvchi" : "Ishchi"}</span>
                  <span className={"block truncate text-sm " + (c.unread ? "font-semibold" : "text-muted-foreground")}>{c.lastBody || "Suhbatni boshlang"}</span>
                </span>
                {c.unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-xs font-bold text-accent-foreground">{c.unread}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
