import { useHead } from "@/lib/head";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, BookPlus, Lock, Send, ShieldCheck, UserCheck } from "lucide-react";
import { AppHeader, NeedLogin, PageLoader } from "@/components/mardikor/AppHeader";
import { TicketStatusBadge } from "@/components/mardikor/TicketStatusBadge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { fmtDateTime } from "@/lib/mardikor";
import { MAX_MESSAGE, type Ticket, type TicketMessage } from "@/lib/support";
import { useSession } from "@/lib/session";
import { people, pokePush, q, rpc, sb, type Person } from "@/lib/supabase";
import { cn } from "@/lib/utils";


/** One support ticket conversation. Visible to its author and to admins only. */
export default function Murojaat() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const { user: me, ready, reloadCounts } = useSession();
  const [t, setT] = useState<Ticket | null>(null);
  const [msgs, setMsgs] = useState<TicketMessage[]>([]);
  const [ppl, setPpl] = useState<Record<string, Person>>({});
  const [text, setText] = useState("");
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useHead(t ? `#${t.number} ${t.subject} — Daywork` : "Murojaat — Daywork", "Administrator bilan yozishma.");

  const load = useCallback(async () => {
    try {
      const x = (await q(sb.from("dw_tickets").select("*").eq("id", id).maybeSingle())) as Ticket | null;
      if (!x) { setState("missing"); return; }
      const m = (await q(sb.from("dw_ticket_messages").select("*").eq("ticket_id", id).order("id"))) as TicketMessage[];
      setT(x); setMsgs(m); setState("ok");
      setPpl(await people([x.user_id, x.assigned_to ?? "", ...m.map((y) => y.author_id ?? "")]));
      rpc("dw_ticket_read", { p_ticket: id }).then(reloadCounts).catch(() => {});
    } catch { setState("missing"); }
  }, [id, reloadCounts]);
  useEffect(() => { if (me) load(); }, [me?.id, load]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!me || state !== "ok") return;
    const ch = sb.channel("ticket-" + id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "dw_ticket_messages", filter: `ticket_id=eq.${id}` }, () => load())
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [id, me?.id, state, load]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);

  if (!ready) return <PageLoader />;
  if (!me) return <NeedLogin text="Murojaatni ko‘rish uchun tizimga kiring." />;
  if (state === "loading") return <PageLoader />;
  if (!t) return (
    <div className="min-h-screen"><AppHeader />
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Murojaat topilmadi</h1>
        <p className="mt-2 text-muted-foreground">Bunday murojaat yo‘q yoki uni ko‘rishga ruxsatingiz yo‘q.</p>
        <Link to="/yordam" className="mt-4 inline-block text-primary underline">Yordam markaziga qaytish</Link>
      </main>
    </div>
  );

  const admin = me.role === "admin";
  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try { await fn(); if (ok) toast.success(ok); await load(); return true; }
    catch (e) { toast.error((e as Error).message); return false; }
    finally { setBusy(false); }
  };
  const send = async () => { if (await act(() => rpc("dw_ticket_reply", { p_ticket: id, p_text: text }))) { setText(""); pokePush(); } };
  const status = (st: Ticket["status"]) => act(() => rpc("dw_ticket_status", { p_ticket: id, p_status: st }), st === "closed" ? "Murojaat yopildi" : "Murojaat qayta ochildi");
  const toFaq = () => {
    const q = msgs[0]?.body ?? t.subject;
    const a = [...msgs].reverse().find((m) => m.from_admin)?.body ?? "";
    nav("/profil#faq", { state: { faqPrefill: { question: t.subject.endsWith("?") ? t.subject : q.slice(0, 200), answer: a } } });
  };

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Link to={admin ? "/admin" : "/yordam"} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" />{admin ? "Admin panel" : "Yordam markazi"}
        </Link>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">#{t.number} · {t.category}</p>
            <h1 className="mt-1 text-2xl font-bold">{t.subject}</h1>
            {admin && (
              <p className="mt-1 text-sm text-muted-foreground">
                Muallif: <Link to={`/u/${t.user_id}`} className="font-medium text-foreground hover:underline">{ppl[t.user_id]?.name ?? "—"}</Link> ({ppl[t.user_id]?.code})
                {t.assigned_to && ppl[t.assigned_to] && <> · Mas’ul: <b className="text-foreground">{ppl[t.assigned_to]!.name}</b></>}
              </p>
            )}
          </div>
          <TicketStatusBadge status={t.status} />
        </div>

        {admin && (
          <div className="mt-4 flex flex-wrap gap-2">
            {t.assigned_to !== me.id && <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(() => rpc("dw_ticket_assign", { p_ticket: id }), "Murojaat sizga biriktirildi")}><UserCheck /> O‘zimga olish</Button>}
            <Button size="sm" variant="secondary" onClick={toFaq}><BookPlus /> FAQ’ga aylantirish</Button>
          </div>
        )}

        <div className="mt-6 space-y-3 rounded-3xl border bg-card p-4 sm:p-6">
          {msgs.map((m) => {
            const mineMsg = m.author_id === me.id;
            return (
              <div key={m.id} className={cn("flex", mineMsg ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[85%] rounded-2xl px-4 py-3 text-sm", mineMsg ? "bg-primary text-primary-foreground" : m.from_admin ? "bg-accent/30" : "bg-muted")}>
                  <div className={cn("mb-1 flex items-center gap-1 text-xs font-semibold", mineMsg ? "opacity-80" : "text-muted-foreground")}>
                    {m.from_admin && <ShieldCheck className="h-3.5 w-3.5" />}{mineMsg ? "Siz" : m.from_admin ? (admin ? ppl[m.author_id ?? ""]?.name ?? "Administrator" : "Administrator") : ppl[m.author_id ?? ""]?.name ?? "Foydalanuvchi"} · {fmtDateTime(m.created_at)}
                  </div>
                  <p className="whitespace-pre-line break-words">{m.body}</p>
                </div>
              </div>
            );
          })}
          <div ref={end} />
        </div>

        {t.status === "closed" ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-muted p-4 text-sm">
            <span className="flex items-center gap-2"><Lock className="h-4 w-4" />Murojaat yopilgan.</span>
            {admin ? <Button size="sm" disabled={busy} onClick={() => status("open")}>Qayta ochish</Button>
              : <Link to="/yordam#murojaat" className="text-primary hover:underline">Yangi murojaat yuborish</Link>}
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            <Textarea rows={3} maxLength={MAX_MESSAGE} value={text} onChange={(e) => setText(e.target.value)}
              placeholder={admin ? "Foydalanuvchiga javob yozing…" : "Xabar yozing…"}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && text.trim()) send(); }} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="ghost" size="sm" onClick={() => status("closed")}><Lock /> {admin ? "Murojaatni yopish" : "Muammo hal bo‘ldi — yopish"}</Button>
              <Button disabled={busy || text.trim().length < 2} onClick={send}><Send /> Yuborish</Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
