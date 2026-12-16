import { useHead } from "@/lib/head";
import { Link, useSearchParams } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Clock, Star, Flag, MessageCircle, XCircle } from "lucide-react";
import { AppHeader, NeedLogin, PageLoader, Spinner } from "@/components/mardikor/AppHeader";
import { Stars } from "@/components/mardikor/Stars";
import { ComplaintDialog, ReviewDialog, type Target } from "@/components/mardikor/FeedbackDialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSession } from "@/lib/session";
import { people, pokePush, q, rpc, sb, type Person } from "@/lib/supabase";
import { fmtDate, formatSum, type Acceptance, type Job } from "@/lib/mardikor";
import type { Complaint, Review } from "@/lib/reviews";

function Status({ a }: { a: Acceptance }) {
  if (a.status === "done") return <Badge className="gap-1"><CheckCircle2 className="h-3.5 w-3.5" />Yakunlandi</Badge>;
  return <Badge variant="secondary" className="gap-1"><Clock className="h-3.5 w-3.5" />Jarayonda</Badge>;
}

type Data = {
  taken: Acceptance[]; posted: Job[]; jobs: Record<string, Job>; byJob: Record<string, Acceptance[]>;
  ppl: Record<string, Person>; myReviews: Record<string, Review>; openComplaints: Set<string>;
};

export default function Mine() {
  useHead("Mening ishlarim — Daywork", "Qabul qilgan ishlaringiz, e’lon qilgan zayavkalaringiz, baholash va shikoyatlar.");
  const { user, ready, refresh } = useSession();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "employer" ? "employer" : "worker";
  const [d, setD] = useState<Data | null>(null);
  const [rate, setRate] = useState<Target | null>(null);
  const [complain, setComplain] = useState<Target | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [acc, posted, revs, comps] = await Promise.all([
        q(sb.from("dw_acceptances").select("*").or(`worker_id.eq.${user.id},employer_id.eq.${user.id}`).order("created_at", { ascending: false }).limit(300)),
        q(sb.from("dw_jobs").select("*").eq("employer_id", user.id).order("created_at", { ascending: false }).limit(100)),
        q(sb.from("dw_reviews").select("*").eq("author_id", user.id)),
        q(sb.from("dw_complaints").select("*").eq("author_id", user.id).eq("status", "new")),
      ]);
      const accs = acc as Acceptance[];
      const jobs: Record<string, Job> = Object.fromEntries((posted as Job[]).map((j) => [j.id, j]));
      const missing = [...new Set(accs.map((a) => a.job_id).filter((id) => !jobs[id]))];
      if (missing.length) for (const j of (await q(sb.from("dw_jobs").select("*").in("id", missing))) as Job[]) jobs[j.id] = j;
      const byJob: Record<string, Acceptance[]> = {};
      for (const a of accs) if (a.employer_id === user.id) (byJob[a.job_id] ??= []).push(a);
      const ppl = await people(accs.flatMap((a) => [a.worker_id, a.employer_id]));
      setD({
        taken: accs.filter((a) => a.worker_id === user.id), posted: posted as Job[], jobs, byJob, ppl,
        myReviews: Object.fromEntries((revs as Review[]).map((r) => [r.acceptance_id, r])),
        openComplaints: new Set((comps as Complaint[]).map((c) => c.acceptance_id)),
      });
    } catch (e) { toast.error((e as Error).message); setD((cur) => cur ?? { taken: [], posted: [], jobs: {}, byJob: {}, ppl: {}, myReviews: {}, openComplaints: new Set() }); }
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  if (!ready) return <PageLoader />;
  if (!user) return <NeedLogin text="Ishlaringizni ko‘rish uchun tizimga kiring." />;

  const confirm = async (a: Acceptance) => {
    try {
      const r = await rpc<string>("dw_confirm_done", { p_acc: a.id });
      pokePush();
      toast.success(r === "done" ? "Ish ikkala tomondan tasdiqlandi va yakunlandi. Endi bir-biringizni baholashingiz mumkin." : "Tasdiqingiz qabul qilindi. Ikkinchi tomon tasdig‘i kutilmoqda.");
      load(); refresh();
    } catch (e) { toast.error((e as Error).message); }
  };
  const closeJob = async (j: Job) => {
    if (!window.confirm("Zayavkani yopasizmi? Yangi ishchilar qabul qila olmaydi.")) return;
    try { await rpc("dw_close_job", { p_job: j.id }); toast.success("Zayavka yopildi."); load(); } catch (e) { toast.error((e as Error).message); }
  };
  const done = () => { setRate(null); setComplain(null); load(); };

  /** Rate / complain controls for one side of an accepted job. */
  const Feedback = ({ a, t }: { a: Acceptance; t: Target }) => {
    const mine = d?.myReviews[a.id];
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-xs">
        {a.status === "done"
          ? mine
            ? <span className="flex items-center gap-1.5 text-muted-foreground">Sizning bahoyingiz: <Stars value={mine.stars} size={14} /></span>
            : <Button size="sm" variant="secondary" onClick={() => setRate(t)}><Star /> {t.toRole === "worker" ? "Ishchini baholash" : "Ish beruvchini baholash"}</Button>
          : <span className="text-muted-foreground">Baholash ish yakunlangach ochiladi.</span>}
        <span className="ml-auto">
          {d?.openComplaints.has(a.id)
            ? <span className="text-muted-foreground">Shikoyat ko‘rib chiqilmoqda</span>
            : <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setComplain(t)}><Flag /> Shikoyat</Button>}
        </span>
      </div>
    );
  };

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-bold">Mening ishlarim</h1>
        <p className="mt-1 text-sm text-muted-foreground">Balans: <b>{formatSum(user.balance)}</b> · Yakunlangan ishlar: <b>{user.completed}</b></p>
        {!d ? <div className="grid place-items-center py-16"><Spinner /></div> : (
          <Tabs value={tab} onValueChange={(v) => setParams(v === "employer" ? { tab: v } : {}, { replace: true })} className="mt-6">
            <TabsList>
              <TabsTrigger value="worker">Qabul qilganlarim ({d.taken.length})</TabsTrigger>
              <TabsTrigger value="employer">Zayavkalarim ({d.posted.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="worker" className="mt-4 space-y-3">
              {d.taken.length === 0 && <p className="py-10 text-center text-muted-foreground">Hali ish qabul qilmagansiz. <Link to="/zayavkalar" className="text-primary underline">Lentaga o‘ting</Link></p>}
              {d.taken.map((a) => {
                const j = d.jobs[a.job_id]; if (!j) return null;
                const emp = d.ppl[a.employer_id];
                const t: Target = { acceptanceId: a.id, jobTitle: j.title, toId: a.employer_id, toName: emp?.name ?? "Ish beruvchi", toRole: "employer" };
                return (
                  <div key={a.id} className="rounded-2xl border bg-card p-5">
                    <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{j.title}</h3><Status a={a} /></div>
                    <p className="mt-1 text-sm text-muted-foreground">{j.district} · {fmtDate(j.date)} · {formatSum(j.pay)}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-muted p-3 text-sm">
                      Ish beruvchi: <Link to={`/u/${a.employer_id}`} className="font-bold hover:underline">{t.toName}</Link>
                      <Button asChild size="sm" className="ml-auto"><Link to={`/chat/${a.id}`}><MessageCircle /> Chat</Link></Button>
                    </div>
                    {a.status === "active" && (
                      <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                        <span>Siz: {a.worker_done ? "✓ tasdiqladingiz" : "kutilmoqda"} · Ish beruvchi: {a.employer_done ? "✓" : "kutilmoqda"}</span>
                        {!a.worker_done && <Button size="sm" onClick={() => confirm(a)}>Ish yakunlandi</Button>}
                      </div>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">Qabul uchun xizmat haqi: {formatSum(a.fee)}</p>
                    <Feedback a={a} t={t} />
                  </div>
                );
              })}
            </TabsContent>

            <TabsContent value="employer" className="mt-4 space-y-3">
              {d.posted.length === 0 && <p className="py-10 text-center text-muted-foreground">Zayavka e’lon qilmagansiz. <Link to="/zayavka-yangi" className="text-primary underline">Yangi zayavka</Link></p>}
              {d.posted.map((j) => {
                const list = d.byJob[j.id] ?? [];
                return (
                  <div key={j.id} className="rounded-2xl border bg-card p-5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-semibold">{j.title}</h3>
                      <div className="flex shrink-0 gap-1.5">
                        {j.status !== "open" && <Badge variant="outline">Yopilgan</Badge>}
                        <Badge variant="secondary">{j.taken} / {j.slots} band</Badge>
                      </div>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{fmtDate(j.date)} · {formatSum(j.pay)} / ishchi · {j.district}</p>
                    <div className="mt-3 space-y-2">
                      {list.length === 0 && <p className="text-sm text-muted-foreground">Hali hech kim qabul qilmadi. Yangi ishchi qabul qilganda sizga xabar keladi.</p>}
                      {list.map((a) => {
                        const w = d.ppl[a.worker_id];
                        const t: Target = { acceptanceId: a.id, jobTitle: j.title, toId: a.worker_id, toName: w?.name ?? "Ishchi", toRole: "worker" };
                        return (
                          <div key={a.id} className="rounded-xl bg-muted p-3 text-sm">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link to={`/u/${a.worker_id}`} className="font-bold hover:underline">{t.toName}</Link>
                              <Status a={a} />
                              <span className="ml-auto flex gap-2">
                                <Button asChild size="sm" variant="secondary"><Link to={`/chat/${a.id}`}><MessageCircle /> Chat</Link></Button>
                                {a.status === "active" && !a.employer_done && <Button size="sm" onClick={() => confirm(a)}>Ish yakunlandi</Button>}
                              </span>
                            </div>
                            <Feedback a={a} t={t} />
                          </div>
                        );
                      })}
                    </div>
                    {j.status === "open" && <Button variant="ghost" size="sm" className="mt-2 text-muted-foreground" onClick={() => closeJob(j)}><XCircle /> Zayavkani yopish</Button>}
                  </div>
                );
              })}
            </TabsContent>
          </Tabs>
        )}
      </main>
      <ReviewDialog target={rate} onClose={() => setRate(null)} onDone={done} />
      <ComplaintDialog target={complain} onClose={() => setComplain(null)} onDone={done} />
    </div>
  );
}
