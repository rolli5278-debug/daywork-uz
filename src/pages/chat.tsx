import { useHead } from "@/lib/head";
import { Link, useParams } from "react-router-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Loader2, Phone, Send } from "lucide-react";
import { AppHeader, NeedLogin, PageLoader, Spinner } from "@/components/mardikor/AppHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/lib/session";
import { pokePush, q, rpc, sb } from "@/lib/supabase";
import { fmtDate, fmtDateTime, formatPhone, formatSum, type Acceptance, type Job } from "@/lib/mardikor";
import { cn } from "@/lib/utils";

type Msg = { id: number; acceptance_id: string; sender_id: string | null; body: string; created_at: string; read_at: string | null };
type Contact = { id: string; name: string; phone: string; code: string };

/** Worker ↔ employer conversation for one accepted place. Live via Supabase Realtime. */
export default function Chat() {
  const { id = "" } = useParams();
  const { user, ready, reloadCounts } = useSession();
  const [acc, setAcc] = useState<Acceptance | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [other, setOther] = useState<Contact | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useHead(job ? `${other?.name ?? "Chat"} · ${job.title} — Daywork` : "Chat — Daywork", "Ish bo‘yicha yozishma.");

  const markRead = useCallback(() => { rpc("dw_mark_chat_read", { p_acc: id }).then(reloadCounts).catch(() => {}); }, [id, reloadCounts]);

  const load = useCallback(async () => {
    try {
      const a = (await q(sb.from("dw_acceptances").select("*").eq("id", id).maybeSingle())) as Acceptance | null;
      if (!a) { setState("missing"); return; }
      const [j, c, m] = await Promise.all([
        q(sb.from("dw_jobs").select("*").eq("id", a.job_id).single()),
        rpc<Contact>("dw_contact", { p_acc: id }),
        q(sb.from("dw_messages").select("*").eq("acceptance_id", id).order("id").limit(500)),
      ]);
      setAcc(a); setJob(j as unknown as Job); setOther(c); setMsgs(m as Msg[]); setState("ok");
      markRead();
    } catch { setState("missing"); }
  }, [id, markRead]);

  useEffect(() => { if (user) load(); }, [user?.id, load]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live updates: new messages in this chat.
  useEffect(() => {
    if (!user || state !== "ok") return;
    const ch = sb.channel("chat-" + id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "dw_messages", filter: `acceptance_id=eq.${id}` }, (pl) => {
        const m = pl.new as Msg;
        setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
        if (m.sender_id !== user.id) markRead();
      })
      .subscribe();
    // Fallback in case the live connection drops (e.g. phone went to sleep).
    const iv = setInterval(async () => {
      const { data } = await sb.from("dw_messages").select("*").eq("acceptance_id", id).order("id").limit(500);
      if (data) setMsgs((cur) => (data.length !== cur.length ? (data as Msg[]) : cur));
    }, 15000);
    return () => { sb.removeChannel(ch); clearInterval(iv); };
  }, [id, user?.id, state, markRead]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);

  if (!ready) return <PageLoader />;
  if (!user) return <NeedLogin text="Chatni ko‘rish uchun tizimga kiring." />;
  if (state === "loading") return <PageLoader />;
  if (state === "missing" || !acc || !job || !other) return (
    <div className="min-h-screen"><AppHeader />
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Suhbat topilmadi</h1>
        <p className="mt-2 text-muted-foreground">Bunday suhbat yo‘q yoki uni ko‘rishga ruxsatingiz yo‘q.</p>
        <Link to="/chat" className="mt-4 inline-block text-primary underline">Barcha xabarlar</Link>
      </main>
    </div>
  );

  const iAmWorker = acc.worker_id === user.id;
  const myDone = iAmWorker ? acc.worker_done : acc.employer_done;
  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      const mid = await rpc<number>("dw_send_message", { p_acc: id, p_body: body });
      setMsgs((cur) => (cur.some((x) => x.id === mid) ? cur : [...cur, { id: mid, acceptance_id: id, sender_id: user.id, body, created_at: new Date().toISOString(), read_at: null }]));
      setText("");
      pokePush();
    } catch (e) { toast.error((e as Error).message); } finally { setSending(false); }
  };
  const confirmDone = async () => {
    try {
      const r = await rpc<string>("dw_confirm_done", { p_acc: id });
      pokePush();
      toast.success(r === "done" ? "Ish yakunlandi. Endi “Mening ishlarim”da baho qoldirishingiz mumkin." : "Tasdiqingiz qabul qilindi. Ikkinchi tomon tasdig‘i kutilmoqda.");
      load();
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader />
      <div className="border-b bg-card">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3 px-4 py-3">
          <Link to="/chat" className="text-muted-foreground hover:text-foreground" aria-label="Orqaga"><ArrowLeft className="h-5 w-5" /></Link>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Link to={`/u/${other.id}`} className="truncate font-semibold hover:underline">{other.name}</Link>
              <Badge variant="secondary">{iAmWorker ? "Ish beruvchi" : "Ishchi"}</Badge>
              {acc.status === "done" && <Badge>Yakunlangan</Badge>}
            </div>
            <p className="truncate text-xs text-muted-foreground">{job.title} · {fmtDate(job.date)} · {formatSum(job.pay)}</p>
          </div>
          <Button asChild size="sm" variant="secondary"><a href={"tel:" + other.phone} aria-label={"Qo‘ng‘iroq: " + formatPhone(other.phone)}><Phone /> <span className="hidden sm:inline">{formatPhone(other.phone)}</span></a></Button>
          {acc.status === "active" && !myDone && <Button size="sm" onClick={confirmDone} aria-label="Ish yakunlandi"><CheckCircle2 /> <span className="hidden min-[400px]:inline">Yakunlandi</span><span className="sr-only min-[400px]:hidden">Ish yakunlandi</span></Button>}
        </div>
      </div>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-2 px-4 py-4">
          {msgs.length === 0 && <div className="grid place-items-center py-10"><Spinner /></div>}
          {msgs.map((m) => {
            if (!m.sender_id) return <p key={m.id} className="mx-auto max-w-sm rounded-full bg-muted px-4 py-1.5 text-center text-xs text-muted-foreground">{m.body}</p>;
            const mine = m.sender_id === user.id;
            return (
              <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[80%] rounded-2xl px-4 py-2 text-sm shadow-sm", mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-card")}>
                  <p className="whitespace-pre-line break-words">{m.body}</p>
                  <p className={cn("mt-0.5 text-right text-[11px]", mine ? "opacity-70" : "text-muted-foreground")}>{fmtDateTime(m.created_at)}{mine && (m.read_at ? " · o‘qildi" : "")}</p>
                </div>
              </div>
            );
          })}
          {acc.status === "active" && myDone && <p className="text-center text-xs text-muted-foreground">Siz ish yakunlanganini tasdiqladingiz. Ikkinchi tomon tasdig‘i kutilmoqda.</p>}
          <div ref={end} />
        </div>
      </main>

      <div className="border-t bg-background">
        <form className="mx-auto flex max-w-3xl items-end gap-2 px-4 py-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <Textarea rows={1} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Xabar yozing…" aria-label="Xabar"
            className="max-h-32 min-h-11 resize-none"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
          <Button type="submit" size="icon" className="h-11 w-11 shrink-0" disabled={!text.trim() || sending} aria-label="Yuborish">
            {sending ? <Loader2 className="animate-spin" /> : <Send />}
          </Button>
        </form>
      </div>
    </div>
  );
}
