import { useHead } from "@/lib/head";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Phone, CheckCircle2, Clock, Star, Flag, XCircle, MapPin } from "lucide-react";
import { AppHeader } from "@/components/mardikor/AppHeader";
import { Stars } from "@/components/mardikor/Stars";
import { ComplaintDialog, ReviewDialog, type Target } from "@/components/mardikor/FeedbackDialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MapLinks, PinsMap, type MapPinData } from "@/components/mardikor/Map";
import { txStore, cancelAcceptance, cancelMsLeft, commissionFor, confirmSide, employerIdFor, formatCountdown, formatSum, seedPhone, store, takenCount, users, type Acceptance, type GeoPoint, type Job, type User } from "@/lib/mardikor";
import { complaintStore, reviewStore } from "@/lib/reviews";

function Status({ a }: { a: Acceptance }) {
  if (a.status === "cancelled") return <Badge variant="outline" className="gap-1 text-destructive"><XCircle className="h-3.5 w-3.5" />Bekor qilindi</Badge>;
  if (a.status === "done") return <Badge className="gap-1"><CheckCircle2 className="h-3.5 w-3.5" />Yakunlandi</Badge>;
  return <Badge variant="secondary" className="gap-1"><Clock className="h-3.5 w-3.5" />Jarayonda</Badge>;
}

/** Rate / complain controls for one side of an accepted job. */
function Feedback({ t, done, onRate, onComplain }: { t: Target; done: boolean; onRate: (t: Target) => void; onComplain: (t: Target) => void }) {
  const mine = reviewStore.mine(t.acceptanceId, t.fromId);
  const open = complaintStore.all().find((c) => c.acceptanceId === t.acceptanceId && c.fromId === t.fromId && c.status === "new");
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-xs">
      {done && (mine
        ? <span className="flex items-center gap-1.5 text-muted-foreground">Sizning bahoyingiz: <Stars value={mine.stars} size={14} /></span>
        : <Button size="sm" variant="secondary" onClick={() => onRate(t)}><Star /> {t.toRole === "worker" ? "Ishchini baholash" : "Ish beruvchini baholash"}</Button>)}
      {!done && <span className="text-muted-foreground">Baholash ish yakunlangach ochiladi.</span>}
      <span className="ml-auto">
        {open
          ? <span className="text-muted-foreground">Shikoyat ko‘rib chiqilmoqda</span>
          : <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => onComplain(t)}><Flag /> Shikoyat</Button>}
      </span>
    </div>
  );
}

/** "Bekor qilish" button that is visible only during the first 10 minutes, with a live countdown. */
function CancelButton({ a, now, onClick }: { a: Acceptance; now: number; onClick: () => void }) {
  const left = cancelMsLeft(a, now);
  if (left <= 0) return null;
  return (
    <Button size="sm" variant="outline" className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={onClick}>
      <XCircle /> Bekor qilish · {formatCountdown(left)}
    </Button>
  );
}

/** Map of the work place and the other side, plus "open in Yandex/Google" buttons. */
function MeetMap({ pins, target, from }: { pins: (MapPinData | null)[]; target?: GeoPoint; from?: GeoPoint }) {
  const list = pins.filter((x): x is MapPinData => !!x);
  if (list.length === 0) return <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5" />Joylashuv belgilanmagan.</p>;
  return (
    <div className="mt-3 space-y-2">
      <PinsMap pins={list} />
      {target && <MapLinks to={target} from={from} />}
    </div>
  );
}

export default function Mine() {
  useHead("Mening ishlarim — Daywork.uz", "Qabul qilgan ishlaringiz, e’lon qilgan zayavkalaringiz, baholash va shikoyatlar.");
  const [p, setP] = useState<User | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [acc, setAcc] = useState<Acceptance[]>([]);
  const [rate, setRate] = useState<Target | null>(null);
  const [complain, setComplain] = useState<Target | null>(null);
  const [, refresh] = useState(0);
  const [askCancel, setAskCancel] = useState<{ a: Acceptance; by: "employer" | "worker" } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { setP(store.profile()); setJobs(store.jobs()); setAcc(store.acceptances()); }, []);
  // Tick once a second while any cancel countdown is running.
  const ticking = acc.some((a) => cancelMsLeft(a, now) > 0);
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ticking]);

  const doCancel = () => {
    if (!askCancel) return;
    const { a, by } = askCancel;
    setAskCancel(null);
    const next = cancelAcceptance(a, by, Date.now());
    if (!next) { toast.error("10 daqiqa o‘tib ketdi, endi bekor qilib bo‘lmaydi."); return; }
    const all = acc.map((x) => (x.id === a.id ? next : x));
    store.saveAcceptances(all); setAcc(all);
    if (next.feeRefunded && a.fee) {
      // Employer cancelled: the worker gets the 1% fee back.
      if (p && p.id === a.workerId) { const np = { ...p, balance: p.balance + a.fee }; store.saveProfile(np); setP(np); }
      else { const w = users.byId(a.workerId); if (w) users.update(w.id, { balance: w.balance + a.fee }); }
      const job = jobs.find((j) => j.id === a.jobId);
      txStore.add({ kind: "refund", amount: a.fee, note: `Xizmat haqi qaytarildi (ish beruvchi bekor qildi): ${job?.title ?? ""}` });
    }
    toast.success(by === "employer" ? "Bekor qilindi. Ishchiga xizmat haqi qaytarildi, o‘rin yana bo‘shadi." : "Bekor qilindi. O‘rin boshqa ishchilar uchun bo‘shadi.");
  };

  const confirm = (a: Acceptance, side: "employer" | "worker") => {
    const next = confirmSide(a, side);
    const all = acc.map((x) => (x.id === a.id ? next : x));
    store.saveAcceptances(all); setAcc(all);
    if (next.status === "done") {
      const job = jobs.find((j) => j.id === a.jobId);
      // The 1% fee was already taken when the job was accepted; here we only count the job.
      if (side === "worker" && p && job) {
        const np = { ...p, completed: p.completed + 1 };
        store.saveProfile(np); setP(np);
      }
      toast.success("Ish ikkala tomondan tasdiqlandi va yakunlandi. Endi bir-biringizni baholashingiz mumkin.");
    } else toast.success("Tasdiqingiz qabul qilindi. Ikkinchi tomon tasdig‘i kutilmoqda.");
  };

  const demoWorker = (job: Job) => {
    if (takenCount(job, acc) >= job.slots) { toast.error("Barcha o‘rinlar band."); return; }
    const n = Math.floor(Math.random() * 900 + 100);
    const base = job.location ?? p?.location;
    const workerLocation = base ? { lat: +(base.lat + (Math.random() - 0.5) * 0.04).toFixed(6), lng: +(base.lng + (Math.random() - 0.5) * 0.04).toFixed(6) } : undefined;
    const all = [...acc, { id: crypto.randomUUID(), jobId: job.id, workerId: "DEMO" + n, workerName: "Demo ishchi " + n, workerPhone: "+998 93 555 0" + n, employerDone: false, workerDone: false, status: "active" as const, at: Date.now(), workerLocation }];
    store.saveAcceptances(all); setAcc(all);
  };

  if (!p) return (
    <div className="min-h-screen"><AppHeader />
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <p className="text-muted-foreground">Ishlaringizni ko‘rish uchun tizimga kiring.</p>
        <Button asChild className="mt-4"><Link to="/kirish">Kirish</Link></Button>
      </main>
    </div>
  );

  const taken = acc.filter((a) => a.workerId === p.id);
  const posted = jobs.filter((j) => j.employerId === p.id);
  const done = () => { setRate(null); setComplain(null); refresh((n) => n + 1); };

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-bold">Mening ishlarim</h1>
        <p className="mt-1 text-sm text-muted-foreground">Balans: <b>{formatSum(p.balance)}</b> · Yakunlangan ishlar: <b>{p.completed}</b></p>
        <Tabs defaultValue="worker" className="mt-6">
          <TabsList>
            <TabsTrigger value="worker">Qabul qilganlarim ({taken.length})</TabsTrigger>
            <TabsTrigger value="employer">Zayavkalarim ({posted.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="worker" className="mt-4 space-y-3">
            {taken.length === 0 && <p className="py-10 text-center text-muted-foreground">Hali ish qabul qilmagansiz. <Link to="/zayavkalar" className="text-primary underline">Lentaga o‘ting</Link></p>}
            {taken.map((a) => { const j = jobs.find((x) => x.id === a.jobId); if (!j) return null;
              const t: Target = { acceptanceId: a.id, jobId: j.id, jobTitle: j.title, fromId: p.id, fromName: p.name, toId: employerIdFor(j), toName: j.employer, toRole: "employer" };
              return (
              <div key={a.id} className="rounded-2xl border bg-card p-5">
                <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{j.title}</h3><Status a={a} /></div>
                <p className="mt-1 text-sm text-muted-foreground">{j.district} · {j.date} · {formatSum(j.pay)}</p>
                {a.status === "cancelled" ? (
                  <p className="mt-3 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
                    {a.cancelledBy === "worker" ? "Siz bu ishni bekor qildingiz." : "Ish beruvchi bu ishni bekor qildi."}
                    {a.fee ? (a.feeRefunded ? ` Xizmat haqi (${formatSum(a.fee)}) balansingizga qaytarildi.` : ` Xizmat haqi (${formatSum(a.fee)}) qaytarilmadi.`) : ""}
                  </p>
                ) : (<>
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-muted p-3 text-sm">
                  <Phone className="h-4 w-4 text-primary" /> Ish beruvchi: <Link to={`/u/${t.toId}`} className="font-bold hover:underline">{j.employer}</Link>
                  <a href={"tel:" + seedPhone(j).replace(/\s/g, "")} className="ml-auto font-semibold text-primary">{seedPhone(j)}</a>
                </div>
                <MeetMap
                  pins={[
                    j.location ? { point: j.location, label: "Ish joyi", kind: "job" } : null,
                    (a.workerLocation ?? p.location) ? { point: (a.workerLocation ?? p.location)!, label: "Siz", kind: "me" } : null,
                  ]}
                  target={j.location}
                  from={a.workerLocation ?? p.location}
                />
                {a.status === "active" && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
                    <span>Siz: {a.workerDone ? "✓ tasdiqladingiz" : "kutilmoqda"} · Ish beruvchi: {a.employerDone ? "✓" : "kutilmoqda"}</span>
                    <span className="flex flex-wrap gap-2">
                      <CancelButton a={a} now={now} onClick={() => setAskCancel({ a, by: "worker" })} />
                      {!a.workerDone && <Button size="sm" onClick={() => confirm(a, "worker")}>Ish yakunlandi</Button>}
                    </span>
                  </div>
                )}
                <p className="mt-3 text-xs text-muted-foreground">Xizmat haqi (1%): {formatSum(a.fee ?? commissionFor(j.pay))} — qabul qilganda balansdan yechilgan.</p>
                <Feedback t={t} done={a.status === "done"} onRate={setRate} onComplain={setComplain} />
                </>)}
              </div>
            ); })}
          </TabsContent>

          <TabsContent value="employer" className="mt-4 space-y-3">
            {posted.length === 0 && <p className="py-10 text-center text-muted-foreground">Zayavka e’lon qilmagansiz. <Link to="/zayavka-yangi" className="text-primary underline">Yangi zayavka</Link></p>}
            {posted.map((j) => { const list = acc.filter((a) => a.jobId === j.id); return (
              <div key={j.id} className="rounded-2xl border bg-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-semibold">{j.title}</h3>
                  <Badge variant="secondary">{takenCount(j, acc)} / {j.slots} band</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{j.date} · {formatSum(j.pay)} / ishchi</p>
                <div className="mt-3 space-y-2">
                  {list.length === 0 && <p className="text-sm text-muted-foreground">Hali hech kim qabul qilmadi.</p>}
                  {list.map((a) => {
                    const t: Target = { acceptanceId: a.id, jobId: j.id, jobTitle: j.title, fromId: p.id, fromName: p.name, toId: a.workerId, toName: a.workerName, toRole: "worker" };
                    return (
                    <div key={a.id} className={"rounded-xl bg-muted p-3 text-sm" + (a.status === "cancelled" ? " opacity-60" : "")}>
                      <div className="flex flex-wrap items-center gap-3">
                        <Link to={`/u/${a.workerId}`} className="font-bold hover:underline">{a.workerName}</Link>
                        {a.status !== "cancelled" && <a href={"tel:" + a.workerPhone.replace(/\s/g, "")} className="text-primary">{a.workerPhone}</a>}
                        <span className="ml-auto"><Status a={a} /></span>
                      </div>
                      {a.status === "cancelled" ? (
                        <p className="mt-2 text-xs text-muted-foreground">{a.cancelledBy === "employer" ? "Siz bekor qildingiz." : "Ishchi bekor qildi."} O‘rin yana bo‘shadi.</p>
                      ) : (<>
                        <MeetMap
                          pins={[
                            j.location ? { point: j.location, label: "Ish joyi (siz)", kind: "job" } : null,
                            a.workerLocation ? { point: a.workerLocation, label: "Ishchi", kind: "worker" } : null,
                          ]}
                          target={a.workerLocation}
                          from={j.location}
                        />
                        {a.status === "active" && (
                          <div className="mt-3 flex flex-wrap justify-end gap-2">
                            <CancelButton a={a} now={now} onClick={() => setAskCancel({ a, by: "employer" })} />
                            {!a.employerDone && <Button size="sm" onClick={() => confirm(a, "employer")}>Ish yakunlandi</Button>}
                          </div>
                        )}
                        <Feedback t={t} done={a.status === "done"} onRate={setRate} onComplain={setComplain} />
                      </>)}
                    </div>
                  ); })}
                </div>
                <Button variant="ghost" size="sm" className="mt-2" onClick={() => demoWorker(j)}>+ Demo ishchi qabul qilsin</Button>
              </div>
            ); })}
          </TabsContent>
        </Tabs>
      </main>
      <Dialog open={!!askCancel} onOpenChange={(o) => !o && setAskCancel(null)}>
        {askCancel && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Ishni bekor qilasizmi?</DialogTitle>
              <DialogDescription>
                {askCancel.by === "worker"
                  ? "O‘rin boshqa ishchilarga bo‘shaydi. Ish beruvchi kontakti sizga ochilgani uchun 1% xizmat haqi qaytarilmaydi."
                  : "Ishchi bu ishdan chiqariladi va o‘rin yana bo‘shaydi. Ishchiga 1% xizmat haqi qaytariladi."}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={() => setAskCancel(null)}>Yo‘q, qoldirish</Button>
              <Button variant="destructive" onClick={doCancel}><XCircle /> Ha, bekor qilish</Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
      <ReviewDialog target={rate} onClose={() => setRate(null)} onDone={done} />
      <ComplaintDialog target={complain} onClose={() => setComplain(null)} onDone={done} />
    </div>
  );
}
