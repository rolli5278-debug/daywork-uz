import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, Briefcase, CheckCheck, CheckCircle2, MessageCircle, XCircle } from "lucide-react";
import { AppHeader } from "@/components/mardikor/AppHeader";
import { useNotify } from "@/lib/notify";
import { store } from "@/lib/mardikor";
import { useHead } from "@/lib/head";

const iconFor = (k: string) => k === "message" ? MessageCircle : k === "new_job" || k === "accepted" ? Briefcase : k === "confirmed" ? CheckCircle2 : k === "cancelled" ? XCircle : Bell;
const fmt = (t: number) => new Date(t).toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function Bildirishnomalar() {
  const nav = useNavigate();
  const { items, unread, readAll, refresh } = useNotify();
  useHead("Bildirishnomalar — Daywork", "Yangi ishlar, qabul qilingan zayavkalar va xabarlar.");
  useEffect(() => { if (!store.profile()) nav("/kirish"); else refresh(); }, [nav, refresh]);
  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-bold">Bildirishnomalar</h1>
          {unread > 0 && <button onClick={readAll} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary"><CheckCheck className="h-4 w-4" /> Hammasini o‘qildi</button>}
        </div>
        {items.length === 0 && <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Hozircha bildirishnoma yo‘q. Hududingizda yangi ish chiqqanda shu yerda ko‘rasiz. Ilova yopiq bo‘lsa, xabar Telegram botingizga ham keladi (telefoningiz botga ulangan bo‘lsa).</p>}
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {items.map((n) => { const Icon = iconFor(n.kind); return (
            <li key={n.id}>
              <Link to={n.link} className={"flex items-start gap-3 px-4 py-3.5 active:bg-muted " + (!n.read ? "bg-accent/10" : "")}>
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Icon className="h-[18px] w-[18px]" /></span>
                <span className="min-w-0 flex-1">
                  <span className={"block leading-snug " + (!n.read ? "font-bold" : "font-medium")}>{n.title}</span>
                  {n.body && <span className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">{n.body}</span>}
                  <span className="mt-0.5 block text-xs text-muted-foreground">{fmt(n.at)}</span>
                </span>
                {!n.read && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />}
              </Link>
            </li>
          ); })}
        </ul>
      </main>
    </div>
  );
}
