import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ClipboardList, MapPin, MessageCircle, PlusCircle, Search, Send, Star, Wallet, BellRing, Timer } from "lucide-react";
import { useHead } from "@/lib/head";
import { DEFAULT_ACCEPT_FEE, formatSum, type Job } from "@/lib/mardikor";
import { publicSettings, q, sb } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { JobTile, JobTileSkeleton } from "./JobTile";
import { haptic } from "./native";

export default function MobileHome() {
  useHead("Daywork — kunlik ish", "Kunlik ish toping yoki ishchi toping.");
  const nav = useNavigate();
  const { user: p, ready } = useSession();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [fee, setFee] = useState(DEFAULT_ACCEPT_FEE);

  useEffect(() => { publicSettings().then((s) => setFee(s.accept_fee)).catch(() => {}); }, []);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    q(sb.from("dw_jobs").select("*").eq("status", "open").eq("region", p?.region ?? "Toshkent shahri").order("created_at", { ascending: false }).limit(8))
      .then((j) => live && setJobs((j as Job[]).filter((x) => x.taken < x.slots))).catch(() => live && setJobs([]));
    if (p) q(sb.from("dw_acceptances").select("id").eq("status", "active").or(`worker_id.eq.${p.id},employer_id.eq.${p.id}`))
      .then((a) => live && setActive((a as unknown[]).length)).catch(() => {});
    return () => { live = false; };
  }, [ready, p?.id, p?.region]); // eslint-disable-line react-hooks/exhaustive-deps

  const FEATURES = [
    { Icon: Send, t: "Telegram orqali kod", d: "Tasdiqlash kodi bot orqali keladi" },
    { Icon: MessageCircle, t: "Ish beruvchi bilan chat", d: "Qabul qilgach darhol suhbat ochiladi" },
    { Icon: BellRing, t: "Yangi ish — xabar", d: "Tumaningizda ish chiqsa bilib olasiz" },
    { Icon: Timer, t: `Atigi ${formatSum(fee)}`, d: "Har bir qabul qilingan ish uchun" },
  ];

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
          <p className="relative mt-2 text-sm opacity-85">Ish beruvchi ish va to‘lovni yozadi, ishchi mosini tanlab qabul qiladi va chatda kelishadi.</p>
          <Link to="/kirish" onClick={() => haptic()} className="relative mt-5 flex h-12 items-center justify-center rounded-2xl bg-accent text-base font-bold text-accent-foreground active:scale-[0.98]">Kirish yoki ro‘yxatdan o‘tish</Link>
        </section>
      )}

      {p ? (
        <section className="grid grid-cols-2 gap-3">
          {[
            { to: "/zayavkalar", Icon: Search, t: "Ish qidirish" },
            { to: "/zayavka-yangi", Icon: PlusCircle, t: "Zayavka joylash" },
            { to: "/balans", Icon: Wallet, t: "Balans" },
            { to: "/reyting", Icon: Star, t: "Reyting" },
            { to: "/mening", Icon: ClipboardList, t: "Mening ishlarim" },
            { to: "/chat", Icon: MessageCircle, t: "Chat" },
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
            {jobs.map((j) => <JobTile key={j.id} job={j} className="w-[80%] shrink-0 snap-start" onOpen={() => nav(`/zayavkalar?job=${j.id}`)} />)}
          </div>
        )}
      </section>

      <p className="flex items-center justify-center gap-1.5 pt-2 text-xs text-muted-foreground">
        <MapPin className="h-3.5 w-3.5" /> <Link to="/maxfiylik" className="underline">Maxfiylik siyosati</Link>
      </p>
    </main>
  );
}
