import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Loader2, Phone, Send } from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/mardikor/AppHeader";
import { chatApi, type ChatMessage, type ChatThread } from "@/lib/chat";
import { useNotify } from "@/lib/notify";
import { useHead } from "@/lib/head";
import { store } from "@/lib/mardikor";
import { isMobileUI } from "@/mobile/env";

const hhmm = (t: number) => new Date(t).toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" });

/** One chat: the employer and the worker who accepted the job. New messages are polled every few seconds. */
export default function Chat() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const { refresh } = useNotify();
  const [thread, setThread] = useState<Omit<ChatThread, "messages"> | null>(null);
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const last = useRef(0);
  const bottom = useRef<HTMLDivElement>(null);
  useHead("Chat — Daywork", "Ish beruvchi va ishchi o‘rtasidagi suhbat.");

  const load = useCallback(async () => {
    try {
      const r = await chatApi.open(id, last.current);
      const { messages, ...rest } = r; delete (rest as { ok?: boolean }).ok;
      setThread(rest);
      if (messages.length) { last.current = messages[messages.length - 1].id; setMsgs((m) => [...m, ...messages.filter((x) => !m.some((y) => y.id === x.id))]); refresh(); }
      setError(null);
    } catch (e) { setError((e as Error).message); }
  }, [id, refresh]);

  useEffect(() => { if (!store.profile()) { nav("/kirish"); return; } last.current = 0; setMsgs([]); load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, [id, load, nav]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);

  const send = async () => {
    const v = text.trim();
    if (!v || sending) return;
    setSending(true);
    try {
      const m = await chatApi.send(id, v);
      setText(""); last.current = Math.max(last.current, m.id);
      setMsgs((x) => (x.some((y) => y.id === m.id) ? x : [...x, m]));
    } catch (e) { toast.error((e as Error).message); } finally { setSending(false); }
  };

  const closed = thread?.status === "cancelled";
  const mobile = isMobileUI();
  return (
    <div className="flex min-h-dvh flex-col" style={mobile ? { minHeight: "calc(100dvh - var(--sat) - 3.5rem - var(--sab))" } : undefined}>
      <AppHeader />
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur" style={mobile ? { top: "calc(var(--sat) + 3.5rem)" } : undefined}>
          <div className="min-w-0">
            <p className="truncate font-semibold">{thread?.other.name ?? "Chat"}</p>
            <p className="truncate text-xs text-muted-foreground">{thread ? `${thread.jobTitle} · ${thread.role === "worker" ? "Ish beruvchi" : "Ishchi"}` : "Yuklanmoqda…"}</p>
          </div>
          {thread?.other.phone && <a href={`tel:${thread.other.phone}`} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-3 py-2 text-sm font-semibold text-primary"><Phone className="h-4 w-4" /> Qo‘ng‘iroq</a>}
        </div>

        <div className="flex-1 space-y-2 px-4 py-4">
          {error && !thread && <p className="py-10 text-center text-sm text-muted-foreground">{error} <Link to="/chat" className="text-primary underline">Chatlarga qaytish</Link></p>}
          {!thread && !error && <p className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></p>}
          {msgs.map((m) => m.system ? (
            <p key={m.id} className="mx-auto max-w-xs rounded-full bg-muted px-3 py-1.5 text-center text-xs text-muted-foreground">{m.body}</p>
          ) : (
            <div key={m.id} className={"flex " + (m.mine ? "justify-end" : "justify-start")}>
              <div className={"max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-[15px] " + (m.mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-muted")}>
                {m.body}
                <span className={"mt-0.5 block text-right text-[10px] " + (m.mine ? "text-primary-foreground/70" : "text-muted-foreground")}>{hhmm(m.at)}</span>
              </div>
            </div>
          ))}
          <div ref={bottom} />
        </div>

        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="sticky bottom-0 border-t bg-background px-3 py-2" style={{ paddingBottom: "calc(var(--sab, 0px) + 8px)" }}>
          {closed ? <p className="py-2 text-center text-sm text-muted-foreground">Ish bekor qilingan — yozib bo‘lmaydi.</p> : (
            <div className="flex items-end gap-2">
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={2000} placeholder="Xabar yozing…"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border bg-card px-4 py-2.5 text-[15px] outline-none focus:ring-2 focus:ring-primary/40" />
              <button type="submit" disabled={!text.trim() || sending} aria-label="Yuborish" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50">
                {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
