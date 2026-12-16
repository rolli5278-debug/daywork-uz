import { useHead } from "@/lib/head";
import { Link } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Phone, CheckCircle2, Clock, Star, Flag, XCircle, MapPin, Radio, Loader2, Lock } from "lucide-react";
import { AppHeader } from "@/components/mardikor/AppHeader";
import { Stars } from "@/components/mardikor/Stars";
import { ComplaintDialog, ReviewDialog, type Target } from "@/components/mardikor/FeedbackDialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ResponsiveSheet } from "@/components/ui/sheet";
import { PullToRefresh } from "@/mobile/PullToRefresh";
import { MapLinks, PinsMap, type MapPinData } from "@/components/mardikor/Map";
import { cancelMsLeft, formatCountdown, formatSum, store, type GeoPoint, type User } from "@/lib/mardikor";
import { ago, market, syncFees, useLiveShare, type MAcceptance, type Mine as MineData } from "@/lib/market";
import { complaintStore, reviewStore } from "@/lib/reviews";

const POLL_MS = 10_000;

function Status({ a }: { a: MAcceptance }) {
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

/** "Bekor qilish" button visible only in the first 10 minutes, with a live countdown. */
function CancelButton({ a, now, onClick }: { a: MAcceptance; now: number; onClick: () => void }) {
  const left = cancelMsLeft(a, now);
  if (left <= 0) return null;
  return (
    <Button size="sm" variant="outline" className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={onClick}>
      <XCircle /> Bekor qilish · {formatCountdown(left)}
    </Button>
  );
}

/** Map of the work place and both people, plus "open in Yandex/Google" buttons. */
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

/** Live location switch, shown while the user has an active job. */
function LiveShareCard({ share, now }: { share: ReturnType<typeof useLiveShare>; now: number }) {
  return (
    <section className={"mt-6 rounded-2xl border p-4 " + (share.on ? "border-primary/40 bg-primary/5" : "bg-card")}>
      <div className="flex flex-wrap items-center gap-3">
        <Radio className={"h-5 w-5 " + (share.on ? "animate-pulse text-primary" : "text-muted-foreground")} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{share.on ? "Jonli joylashuv ulashilmoqda" : "Jonli joylashuv"}</p>
          <p className="text-xs text-muted-foreground">
            {share.on
              ? share.last ? `Oxirgi yangilanish: ${ago(share.last.at, now)}${share.last.accuracy ? ` · ±${share.last.accuracy} m` : ""}` : "Joylashuv aniqlanmoqda…"
              : "Yoqsangiz, ish beruvchi yoki ishchi sizni xaritada real vaqtda ko‘radi. Sahifa ochiq turganda ishlaydi."}
          </p>
          {share.error && <p className="mt-1 text-xs text-destructive">{share.error}</p>}
        </div>
        {share.on
          ? <Button size="sm" variant="outline" onClick={share.stop}>To‘xtatish</Button>
          : <Button size="sm" onClick={share.start}><Radio /> Ulashish</Button>}
      </div>
    </section>
  );
}

const livePin = (p: { lat: number; lng: number } | null | undefined, label: string, kind: MapPinData["kind"]): MapPinData | null =>
  p ? { point: { lat: p.lat, lng: p.lng }, label, kind } : null;

export default function Mine() {
  useHead("Mening ishlarim — Daywork", "Qabul qilgan ishlaringiz, e’lon qilgan zayavkalaringiz, xarita va bekor qilish.");
  const [p, setP] = useState<User | null>(null);
  const [data, setData] = useState<MineData | null>(null);
  const [offset, setOffset] = useState(0); // serverNow - Date.now(), so countdowns match the server
  const [rate, setRate] = useState<Target | null>(null);
  const [complain, setComplain] = useState<Target | null>(null);
  const [, refresh] = useState(0);
  const [askCancel, setAskCancel] = useState<{ a: MAcceptance; by: "employer" | "worker" } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [tick, setTick] = useState(() => Date.now());
  const share = useLiveShare();

  const load = useCallback(async () => {
    try {
      const d = await market.mine();
      setOffset(d.serverNow - Date.now());
      setData(d);
      // Take / return the fees for acceptances we have not booked yet (e.g. employer cancelled).
      if (syncFees(d.taken) !== 0) setP(store.profile());
    } catch (e) { toast.error((e as Error).message); }
  }, []);

  useEffect(() => {
    const u = store.profile(); setP(u);
    if (!u) return;
    load();
    // Refresh regularly so new acceptances, cancellations and live positions show up.
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, POLL_MS);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => { clearInterval(t); window.removeEventListener("focus", onFocus); };
  }, [load]);

  const now = tick + offset;
  const all = data ? [...data.taken, ...data.posted.flatMap((j) => j.acceptances)] : [];
  const ticking = all.some((a) => cancelMsLeft(a, now) > 0) || share.on;
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ticking]);

  const confirm = async (a: MAcceptance, side: "employer" | "worker") => {
    setBusy(a.id);
    try {
      const next = await market.confirm(a.id);
      if (next.status === "done") {
        if (side === "worker" && p) { const np = { ...p, completed: p.completed + 1 }; store.saveProfile(np); setP(np); }
        toast.success("Ish ikkala tomondan tasdiqlandi va yakunlandi. Endi bir-biringizni baholashingiz mumkin.");
      } else toast.success("Tasdiqingiz qabul qilindi. Ikkinchi tomon tasdig‘i kutilmoqda.");
      await load();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const doCancel = async () => {
    if (!askCancel) return;
    const { a, by } = askCancel;
    setAskCancel(null); setBusy(a.id);
    try {
      await market.cancel(a.id);
      toast.success(by === "employer" ? "Bekor qilindi. Ishchiga xizmat haqi qaytariladi, o‘rin yana bo‘shaydi." : "Bekor qilindi. O‘rin boshqa ishchilar uchun bo‘shadi.");
      await load();
    } catch (e) { toast.error((e as Error).message); await load(); } finally { setBusy(null); }
  };

  const closeJob = async (id: string) => {
    try { await market.closeJob(id); toast.success("Zayavka yopildi, lentada endi ko‘rinmaydi."); await load(); }
    catch (e) { toast.error((e as Error).message); }
  };

  if (!p) return (
    <div className="min-h-screen"><AppHeader />
      <main className="mx-auto max-w-md px-4 py-20 text-center">
        <p className="text-muted-foreground">Ishlaringizni ko‘rish uchun tizimga kiring.</p>
        <Button asChild className="mt-4"><Link to="/kirish">Kirish</Link></Button>
      </main>
    </div>
  );

  const taken = data?.taken ?? [];
  const posted = data?.posted ?? [];
  const hasActive = all.some((a) => a.status === "active");
  const myPoint = (fallback?: GeoPoint) => data?.myLive ?? fallback ?? p.location;
  const done = () => { setRate(null); setComplain(null); refresh((n) => n + 1); };

  return (
    <div className="min-h-screen">
      <AppHeader />
      <PullToRefresh onRefresh={load}>
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-bold">Mening ishlarim</h1>
        <p className="mt-1 text-sm text-muted-foreground">Yakunlangan ishlar: <b>{p.completed}</b></p>

        {hasActive && <LiveShareCard share={share} now={tick} />}

        {!data ? <p className="mt-12 flex justify-center text-muted-foreground"><Loader2 className="animate-spin" /></p> : (
        <Tabs defaultValue={taken.length === 0 && posted.length > 0 ? "employer" : "worker"} className="mt-6">
          <TabsList>
            <TabsTrigger value="worker">Qabul qilganlarim ({taken.length})</TabsTrigger>
            <TabsTrigger value="employer">Zayavkalarim ({posted.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="worker" className="mt-4 space-y-3">
            {taken.length === 0 && <p className="py-10 text-center text-muted-foreground">Hali ish qabul qilmagansiz. <Link to="/zayavkalar" className="text-primary underline">Lentaga o‘ting</Link></p>}
            {taken.map((a) => { const j = a.job;
              const t: Target = { acceptanceId: a.id, jobId: j.id, jobTitle: j.title, fromId: p.id, fromName: p.name, toId: j.employerId ?? "", toName: j.employer, toRole: "employer" };
              const me = myPoint(a.workerLocation);
              return (
              <div key={a.id} className="rounded-2xl border bg-card p-5">
                <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{j.title}</h3><Status a={a} /></div>
                <p className="mt-1 text-sm text-muted-foreground">{j.district} · {j.date} · {formatSum(j.pay)}</p>
                {a.status === "cancelled" ? (
                  <p className="mt-3 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
                    {a.cancelledBy === "worker" ? "Siz bu ishni bekor qildingiz." : "Ish beruvchi bu ishni bekor qildi."}
                    {a.fee > 0 ? (a.feeRefunded ? ` Xizmat haqi (${formatSum(a.fee)}) balansingizga qaytarildi.` : ` Xizmat haqi (${formatSum(a.fee)}) qaytarilmadi.`) : ""}
                  </p>
                ) : (<>
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-muted p-3 text-sm">
                    <Phone className="h-4 w-4 text-primary" /> Ish beruvchi: <Link to={`/u/${t.toId}`} className="font-bold hover:underline">{j.employer}</Link>
                    {j.employerPhone && <a href={(j.employerPhone.includes("@") ? "mailto:" : "tel:") + j.employerPhone.replace(/\s/g, "")} className="ml-auto font-semibold text-primary">{j.employerPhone}</a>}
                  </div>
                  <MeetMap
                    pins={[
                      livePin(j.location, "Ish joyi", "job"),
                      livePin(a.otherLive, `Ish beruvchi · jonli, ${a.otherLive ? ago(a.otherLive.at, now) : ""}`, "worker"),
                      livePin(me, data?.myLive ? "Siz · jonli" : "Siz", "me"),
                    ]}
                    target={j.location}
                    from={me}
                  />
                  {a.status === "active" && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
                      <span>Siz: {a.workerDone ? "✓ tasdiqladingiz" : "kutilmoqda"} · Ish beruvchi: {a.employerDone ? "✓" : "kutilmoqda"}</span>
                      <span className="flex flex-wrap gap-2">
                        <Button asChild size="sm" variant="secondary"><Link to={`/chat/${a.id}`}>Chat</Link></Button>
                        <CancelButton a={a} now={now} onClick={() => setAskCancel({ a, by: "worker" })} />
                        {!a.workerDone && <Button size="sm" disabled={busy === a.id} onClick={() => confirm(a, "worker")}>Ish yakunlandi</Button>}
                      </span>
                    </div>
                  )}
                  {a.fee > 0 && <p className="mt-3 text-xs text-muted-foreground">Xizmat haqi: {formatSum(a.fee)} — qabul qilganda balansdan yechilgan.</p>}
                  <Feedback t={t} done={a.status === "done"} onRate={setRate} onComplain={setComplain} />
                </>)}
              </div>
            ); })}
          </TabsContent>

          <TabsContent value="employer" className="mt-4 space-y-3">
            {posted.length === 0 && <p className="py-10 text-center text-muted-foreground">Zayavka e’lon qilmagansiz. <Link to="/zayavka-yangi" className="text-primary underline">Yangi zayavka</Link></p>}
            {posted.map((j) => (
              <div key={j.id} className={"rounded-2xl border bg-card p-5" + (j.status === "closed" ? " opacity-70" : "")}>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-semibold">{j.title}</h3>
                  {j.status === "closed"
                    ? <Badge variant="outline" className="gap-1"><Lock className="h-3.5 w-3.5" />Yopilgan</Badge>
                    : <Badge variant="secondary">{j.taken} / {j.slots} band</Badge>}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{j.date} · {formatSum(j.pay)} / ishchi</p>
                <div className="mt-3 space-y-2">
                  {j.acceptances.length === 0 && <p className="text-sm text-muted-foreground">Hali hech kim qabul qilmadi. Ishchi qabul qilsa, shu yerda paydo bo‘ladi.</p>}
                  {j.acceptances.map((a) => {
                    const t: Target = { acceptanceId: a.id, jobId: j.id, jobTitle: j.title, fromId: p.id, fromName: p.name, toId: a.workerId, toName: a.workerName, toRole: "worker" };
                    const worker = a.otherLive ?? a.workerLocation;
                    return (
                    <div key={a.id} className={"rounded-xl bg-muted p-3 text-sm" + (a.status === "cancelled" ? " opacity-60" : "")}>
                      <div className="flex flex-wrap items-center gap-3">
                        <Link to={`/u/${a.workerId}`} className="font-bold hover:underline">{a.workerName}</Link>
                        {a.status !== "cancelled" && a.workerPhone && <a href={(a.workerPhone.includes("@") ? "mailto:" : "tel:") + a.workerPhone.replace(/\s/g, "")} className="text-primary">{a.workerPhone}</a>}
                        <span className="ml-auto"><Status a={a} /></span>
                      </div>
                      {a.status === "cancelled" ? (
                        <p className="mt-2 text-xs text-muted-foreground">{a.cancelledBy === "employer" ? "Siz bekor qildingiz." : "Ishchi bekor qildi."} O‘rin yana bo‘shadi.</p>
                      ) : (<>
                        <MeetMap
                          pins={[
                            livePin(j.location, "Ish joyi", "job"),
                            livePin(worker, a.otherLive ? `Ishchi · jonli, ${ago(a.otherLive.at, now)}` : "Ishchi", "worker"),
                            data?.myLive ? livePin(data.myLive, "Siz · jonli", "me") : null,
                          ]}
                          target={worker}
                          from={data?.myLive ?? j.location}
                        />
                        {a.status === "active" && (
                          <div className="mt-3 flex flex-wrap justify-end gap-2">
                            <Button asChild size="sm" variant="secondary"><Link to={`/chat/${a.id}`}>Chat</Link></Button>
                        <CancelButton a={a} now={now} onClick={() => setAskCancel({ a, by: "employer" })} />
                            {!a.employerDone && <Button size="sm" disabled={busy === a.id} onClick={() => confirm(a, "employer")}>Ish yakunlandi</Button>}
                          </div>
                        )}
                        <Feedback t={t} done={a.status === "done"} onRate={setRate} onComplain={setComplain} />
                      </>)}
                    </div>
                  ); })}
                </div>
                {j.status === "open" && <Button variant="ghost" size="sm" className="mt-2" onClick={() => closeJob(j.id)}><Lock /> Zayavkani yopish</Button>}
              </div>
            ))}
          </TabsContent>
        </Tabs>
        )}
      </main>
      </PullToRefresh>
      <ResponsiveSheet
        open={!!askCancel}
        onOpenChange={(o) => !o && setAskCancel(null)}
        title="Ishni bekor qilasizmi?"
        description={askCancel?.by === "worker"
          ? `Bu ish sizdan olinadi va o‘rin boshqa ishchilarga bo‘shaydi.${askCancel.a.fee > 0 ? ` Xizmat haqi (${formatSum(askCancel.a.fee)}) qaytarilmaydi.` : ""}`
          : `Ishchi bu ishdan chiqariladi va o‘rin yana bo‘shaydi.${askCancel && askCancel.a.fee > 0 ? " Ishchiga xizmat haqi qaytariladi." : ""}`}
      >
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" className="h-12 sm:h-10" onClick={() => setAskCancel(null)}>Yo‘q, qoldirish</Button>
          <Button variant="destructive" className="h-12 sm:h-10" onClick={doCancel}><XCircle /> Ha, bekor qilish</Button>
        </div>
      </ResponsiveSheet>
      <ReviewDialog target={rate} onClose={() => setRate(null)} onDone={done} />
      <ComplaintDialog target={complain} onClose={() => setComplain(null)} onDone={done} />
    </div>
  );
}
