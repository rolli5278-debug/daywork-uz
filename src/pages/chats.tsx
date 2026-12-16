import { useHead } from "@/lib/head";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { AppHeader, NeedLogin, PageLoader, Spinner } from "@/components/mardikor/AppHeader";
import { Badge } from "@/components/ui/badge";
import { useSession } from "@/lib/session";
import { rpc, sb } from "@/lib/supabase";
import { fmtDateTime } from "@/lib/mardikor";

export type ChatRow = {
  acceptance_id: string; job_id: string; job_title: string; other_id: string; other_name: string;
  i_am: "worker" | "employer"; status: "active" | "done"; last_body: string | null; last_at: string; unread: number;
};

/** All conversations: one per accepted place (worker ↔ employer). */
export default function Chats() {
  useHead("Xabarlar — Daywork", "Ish beruvchi va ishchilar bilan yozishmalar.");
  const { user, ready } = useSession();
  const [rows, setRows] = useState<ChatRow[] | null>(null);

  useEffect(() => {
    if (!user) return;
    const load = () => rpc<ChatRow[]>("dw_my_chats").then(setRows).catch(() => setRows([]));
    load();
    const ch = sb.channel("chats-" + user.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "dw_messages" }, load)
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <PageLoader />;
  if (!user) return <NeedLogin text="Xabarlarni ko‘rish uchun tizimga kiring." />;

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-bold">Xabarlar</h1>
        <p className="mt-1 text-sm text-muted-foreground">Ishchi zayavkani qabul qilganda ish beruvchi bilan chat avtomatik ochiladi.</p>
        {!rows ? <div className="grid place-items-center py-16"><Spinner /></div> : rows.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground">
            <MessageCircle className="mx-auto h-10 w-10 opacity-40" />
            <p className="mt-3">Hali suhbatlar yo‘q.</p>
            <Link to="/zayavkalar" className="mt-2 inline-block text-primary underline">Zayavkalarni ko‘rish</Link>
          </div>
        ) : (
          <ul className="mt-6 divide-y rounded-2xl border bg-card">
            {rows.map((r) => (
              <li key={r.acceptance_id}>
                <Link to={`/chat/${r.acceptance_id}`} className="flex items-center gap-3 p-4 transition hover:bg-muted/60">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-secondary font-display font-bold">{r.other_name.slice(0, 1)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <b className="truncate">{r.other_name}</b>
                      <Badge variant="secondary" className="shrink-0">{r.i_am === "worker" ? "Ish beruvchi" : "Ishchi"}</Badge>
                      {r.status === "done" && <Badge className="shrink-0">Yakunlangan</Badge>}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{r.job_title}</span>
                    <span className={"block truncate text-sm " + (r.unread ? "font-semibold" : "text-muted-foreground")}>{r.last_body ?? "—"}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 text-xs text-muted-foreground">
                    {fmtDateTime(r.last_at)}
                    {r.unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground">{r.unread}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
