import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ClipboardList, MapPin, Percent, PlusCircle, Search, Send, ShieldCheck, Star, Timer } from "lucide-react";
import { useHead } from "@/lib/head";
import { formatSum, store, type Job } from "@/lib/mardikor";
import { market, syncFees } from "@/lib/market";
import { JobTile, JobTileSkeleton } from "./JobTile";
import { haptic } from "./native";

const FEATURES = [
  { Icon: Send, t: "Telegram orqali kod", d: "Kirish kodi Telegram botdan keladi" },
  { Icon: MapPin, t: "Xarita va jonli joylashuv", d: "Ish joyi va ishchi xaritada" },
  { Icon: Timer, t: "10 daqiqa ichida bekor", d: "Fikringizdan qaytsangiz bo‘ladi" },
  { Icon: Percent, t: "Atigi 1% xizmat haqi", d: "Ish qabul qilinganda" },
];

export default function MobileHome() {
  useHead("Daywork.uz — kunlik ish", "Kunlik ish toping yoki ishchi toping.");
  const nav = useNavigate();
  const [p, setP] = useState(() => store.profile());
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    market.feed(p?.region).then((j) => live && setJobs(j.slice(0, 8))).catch(() => live && setJobs([]));
    if (p) market.mine().then((d) => {
      if (!live) return;
      if (syncFees(d.taken) !== 0) setP(store.profile());
      setActive(d.taken.filter((a) => a.status === "active").length + d.posted.reduce((n, j) => n + j.acceptances.filter((a) => a.status === "active").length, 0));
    }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="space-y-6 px-4 pb-6 pt-4">
      {p ? (
        <section className="rounded-3xl bg-primary p-5 text-primary-foreground shadow-md">
          <p className="text-sm opacity-80">Salom, {p.name.split(" ")[0]} 👋</p>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider opacity-70">Balans</p>
          <p className="font-display text-3xl font-bold">{formatSum(p.balance)}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/balans" onClick={() => haptic()} className="inline-flex h-10 items-center rounded-full bg-accent px-4 text-sm font-bold text-accent-foreground active:scale-95">To‘ldirish</Link>
            <Link to="/mening" onClick={() => haptic()} className="inline-flex h-10 items-center rounded-full bg-white/15 px-4 text-sm font-semibold active:bg-white/25">
              {active == null ? "Mening ishlarim" : `${active} ta faol ish`}
            </Link>
          </div>
        </section>
      ) : (
        <section className="relative overflow-hidden rounded-3xl bg-primary p-6 text-primary-foreground shadow-md">
          <div className="absolute -right-8 -top-8 h-36 w-36 rounded-full bg-accent/30" aria-hidden />
          <div className="absolute -bottom-10 right-10 h-24 w-24 rounded-full bg-white/10" aria-hidden />
          <span className="relative inline-block rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-foreground">Kunlik ish · O‘zbekiston</span>
          <h1 className="relative mt-4 text-[28px] font-bold leading-tight">Bugungi ish — bugun topiladi.</h1>
          <p className="relative mt-2 text-sm opacity-85">Ish beruvchi ish va to‘lovni yozadi, ishchi mosini tanlab qabul qiladi.</p>
          <Link to="/kirish" onClick={() => haptic()} className="relative mt-5 flex h-12 items-center justify-center rounded-2xl bg-accent text-base font-bold text-accent-foreground active:scale-[0.98]">Kirish yoki ro‘yxatdan o‘tish</Link>
        </section>
      )}

      {p ? (
        <section className="grid grid-cols-2 gap-3">
          {[
            { to: "/zayavkalar", Icon: Search, t: "Ish qidirish" },
            { to: "/zayavka-yangi", Icon: PlusCircle, t: "Zayavka joylash" },
            { to: "/mening", Icon: ClipboardList, t: "Mening ishlarim" },
            { to: "/reyting", Icon: Star, t: "Reyting" },
          ].map(({ to, Icon, t }) => (
            <Link key={to} to={to} onClick={() => haptic()} className="flex items-center gap-3 rounded-2xl border bg-card p-4 font-semibold shadow-sm active:scale-[0.98] active:bg-muted/60">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
              <span className="text-sm leading-tight">{t}</span>
            </Link>
          ))}
        </section>
      ) : (
        <section className="grid grid-cols-2 gap-3">
          {FEATURES.map(({ Icon, t, d }) => (
            <div key={t} className="rounded-2xl border bg-card p-4 shadow-sm">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
              <p className="mt-2.5 text-sm font-semibold leading-snug">{t}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{d}</p>
            </div>
          ))}
        </section>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Yangi zayavkalar</h2>
          <Link to="/zayavkalar" className="text-sm font-semibold text-primary">Hammasi ›</Link>
        </div>
        {jobs === null ? (
          <div className="space-y-3"><JobTileSkeleton /><JobTileSkeleton /></div>
        ) : jobs.length === 0 ? (
          <div className="rounded-2xl border border-dashed bg-card p-6 text-center">
            <p className="font-semibold">Hozircha zayavka yo‘q</p>
            <p className="mt-1 text-sm text-muted-foreground">Birinchi bo‘lib ish e’lon qiling.</p>
            <Link to={p ? "/zayavka-yangi" : "/kirish"} className="mt-4 inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground">Zayavka joylash</Link>
          </div>
        ) : (
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
            {jobs.map((j) => <JobTile key={j.id} job={j} className="w-[80%] shrink-0 snap-start" onOpen={() => nav("/zayavkalar")} />)}
          </div>
        )}
      </section>

      <p className="flex items-center justify-center gap-1.5 pt-2 text-xs text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5" /> <Link to="/maxfiylik" className="underline">Maxfiylik siyosati</Link>
      </p>
    </main>
  );
}
