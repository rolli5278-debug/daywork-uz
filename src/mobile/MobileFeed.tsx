import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Check, ChevronDown, Loader2, MessageCircle, RefreshCw, Search, SearchX, Wallet, X } from "lucide-react";
import { useHead } from "@/lib/head";
import { DEFAULT_ACCEPT_FEE, REGIONS, fmtDate, formatSum, type Job } from "@/lib/mardikor";
import { emptyStats, statsFor, type Stats } from "@/lib/reviews";
import { RatingLabel } from "@/components/mardikor/Stars";
import { people, pokePush, publicSettings, q, rpc, sb, type Person } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { ResponsiveSheet } from "@/components/ui/sheet";
import { JobTile, JobTileSkeleton } from "./JobTile";
import { PullToRefresh } from "./PullToRefresh";
import { haptic, toastShort } from "./native";
import { AppBarActions } from "./AppBar";

const Chip = ({ on, children, onClick }: { on?: boolean; children: React.ReactNode; onClick: () => void }) => (
  <button onClick={() => { haptic(); onClick(); }} className={"flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition active:scale-95 " + (on ? "border-primary bg-primary/12 text-primary" : "bg-card text-foreground")}>
    {on && <Check className="h-4 w-4" />}{children}
  </button>
);

function PickSheet({ open, onOpenChange, title, description, items, value, onPick }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string;
  items: { value: string; label: string }[]; value: string; onPick: (v: string) => void;
}) {
  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <ul className="-mx-2 max-h-[55dvh] divide-y overflow-y-auto">
        {items.map((it) => (
          <li key={it.value}>
            <button onClick={() => { haptic(); onPick(it.value); onOpenChange(false); }} className="flex h-12 w-full items-center justify-between px-2 text-left text-base active:bg-muted">
              <span className={value === it.value ? "font-bold text-primary" : ""}>{it.label}</span>
              {value === it.value && <Check className="h-5 w-5 text-primary" />}
            </button>
          </li>
        ))}
      </ul>
    </ResponsiveSheet>
  );
}

export default function MobileFeed() {
  useHead("Zayavkalar — Daywork", "Tumaningizdagi faol kunlik ish zayavkalari.");
  const nav = useNavigate();
  const { user: p, refresh } = useSession();
  const [params, setParams] = useSearchParams();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [names, setNames] = useState<Record<string, Person>>({});
  const [mine, setMine] = useState<Set<string>>(new Set());
  const [qs, setQs] = useState("");
  const [region, setRegion] = useState("Toshkent shahri");
  const [district, setDistrict] = useState("all");
  const [type, setType] = useState("all");
  const [sort, setSort] = useState<"new" | "pay">("new");
  const [sel, setSel] = useState<Job | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [fee, setFee] = useState(DEFAULT_ACCEPT_FEE);
  const [distOpen, setDistOpen] = useState(false);
  const [regOpen, setRegOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { publicSettings().then((s) => setFee(s.accept_fee)).catch(() => {}); }, []);
  useEffect(() => { if (p) { setRegion(p.region); setDistrict(p.district); } }, [p?.region, p?.district]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    try {
      const list = (await q(sb.from("dw_jobs").select("*").eq("status", "open").eq("region", region).order("created_at", { ascending: false }).limit(200))) as Job[];
      setJobs(list);
      setNames(await people(list.map((j) => j.employer_id)));
      if (p) {
        const acc = (await q(sb.from("dw_acceptances").select("job_id").eq("worker_id", p.id))) as { job_id: string }[];
        setMine(new Set(acc.map((a) => a.job_id)));
      }
    } catch (e) { toast.error((e as Error).message); setJobs((j) => j ?? []); }
  }, [region, p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  // Deep link from a notification / home: /zayavkalar?job=<id>
  useEffect(() => {
    const id = params.get("job");
    if (!id) return;
    (async () => {
      const { data } = await sb.from("dw_jobs").select("*").eq("id", id).maybeSingle();
      if (!data) { toast.error("Zayavka topilmadi."); return; }
      const job = data as Job;
      setNames((n) => ({ ...n }));
      people([job.employer_id]).then((x) => setNames((n) => ({ ...n, ...x }))).catch(() => {});
      setSel(job);
    })();
  }, [params]);

  useEffect(() => {
    setStats(null);
    if (sel) statsFor([sel.employer_id]).then((s) => setStats(s[sel.employer_id] ?? emptyStats(sel.employer_id))).catch(() => {});
  }, [sel]);

  const districts = REGIONS[region] ?? [];
  const types = useMemo(() => {
    const c = new Map<string, number>(); (jobs ?? []).forEach((j) => c.set(j.type, (c.get(j.type) ?? 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t);
  }, [jobs]);
  const list = useMemo(() => (jobs ?? [])
    .filter((j) => j.taken < j.slots && (district === "all" || j.district === district) && (type === "all" || j.type === type)
      && (!qs.trim() || (j.title + " " + j.type + " " + j.district).toLowerCase().includes(qs.trim().toLowerCase())))
    .sort((a, b) => (sort === "pay" ? b.pay - a.pay : b.created_at.localeCompare(a.created_at))), [jobs, district, type, sort, qs]);

  const open = (j: Job) => { haptic(); setSel(j); };
  const closeSheet = (o: boolean) => { if (!o) { setSel(null); if (params.get("job")) setParams({}, { replace: true }); } };

  const accept = async () => {
    if (!sel) return;
    if (!p) { toast.error("Qabul qilish uchun avval ro‘yxatdan o‘ting.", { action: { label: "Kirish", onClick: () => nav("/kirish") } }); return; }
    setBusy(true);
    try {
      const accId = await rpc<string>("dw_accept_job", { p_job: sel.id });
      pokePush();
      await refresh();
      haptic();
      toast.success(`O‘rin sizga biriktirildi. Balansdan ${formatSum(fee)} yechildi.`);
      closeSheet(false);
      nav(`/chat/${accId}`);
    } catch (e) { toast.error((e as Error).message); load(); } finally { setBusy(false); }
  };

  const refreshAll = async () => { await load(); toastShort("Yangilandi"); };
  const employer = sel ? names[sel.employer_id] : undefined;
  const own = !!sel && sel.employer_id === p?.id;
  const already = !!sel && mine.has(sel.id);
  const lowBalance = !!p && p.balance < fee;

  return (
    <PullToRefresh onRefresh={refreshAll}>
      <AppBarActions>
        <button aria-label="Yangilash" className="grid h-12 w-12 place-items-center rounded-full active:bg-white/15" onClick={() => { haptic(); refreshAll(); }}><RefreshCw className="h-5 w-5" /></button>
      </AppBarActions>
      <div className="sticky z-30 space-y-2.5 border-b bg-background/95 px-4 pb-3 pt-3 backdrop-blur" style={{ top: "calc(var(--sat) + 3.5rem)" }}>
        <label className="flex h-12 items-center gap-2 rounded-full bg-muted px-4">
          <Search className="h-5 w-5 text-muted-foreground" />
          <input value={qs} onChange={(e) => setQs(e.target.value)} placeholder="Ish turi yoki sarlavha" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground" inputMode="search" />
          {qs && <button aria-label="Tozalash" onClick={() => setQs("")} className="grid h-8 w-8 place-items-center rounded-full active:bg-black/10"><X className="h-4 w-4" /></button>}
        </label>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          <Chip on onClick={() => setRegOpen(true)}>{region.replace(" viloyati", "").replace(" Respublikasi", "")}<ChevronDown className="h-4 w-4" /></Chip>
          <Chip on={district !== "all"} onClick={() => setDistOpen(true)}>{district === "all" ? "Tuman" : district}<ChevronDown className="h-4 w-4" /></Chip>
          <Chip on={sort === "pay"} onClick={() => setSort(sort === "pay" ? "new" : "pay")}>Narx ↓</Chip>
          <Chip on={type === "all"} onClick={() => setType("all")}>Hammasi</Chip>
          {types.map((t) => <Chip key={t} on={type === t} onClick={() => setType(type === t ? "all" : t)}>{t}</Chip>)}
        </div>
      </div>

      <main className="space-y-3 px-4 pb-24 pt-3">
        {jobs && <p className="text-xs font-medium text-muted-foreground">{list.length} ta faol zayavka</p>}
        {jobs === null && <><JobTileSkeleton /><JobTileSkeleton /><JobTileSkeleton /></>}
        {jobs && list.map((j) => <JobTile key={j.id} job={j} onOpen={() => open(j)} />)}
        {jobs && list.length === 0 && (
          <div className="flex flex-col items-center rounded-2xl border border-dashed bg-card px-6 py-12 text-center">
            <SearchX className="h-10 w-10 text-muted-foreground" />
            <p className="mt-3 font-semibold">Zayavka topilmadi</p>
            <p className="mt-1 text-sm text-muted-foreground">Filtrlarni o‘zgartiring. Bildirishnomalar yoqilgan bo‘lsa, yangi ish chiqishi bilan xabar olasiz.</p>
            <button className="mt-4 h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground active:scale-95" onClick={() => { setQs(""); setDistrict("all"); setType("all"); refreshAll(); }}>Filtrni tozalash</button>
          </div>
        )}
      </main>

      <ResponsiveSheet open={!!sel} onOpenChange={closeSheet} title={sel?.title ?? ""} description={sel ? `${sel.type} · ${sel.district}, ${sel.region}` : undefined}>
        {sel && (<>
          {sel.description && <p className="whitespace-pre-line text-sm leading-relaxed">{sel.description}</p>}
          <Link to={`/u/${sel.employer_id}`} onClick={() => closeSheet(false)} className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm active:bg-muted">
            <span>Ish beruvchi: <b>{employer?.name ?? "…"}</b></span>
            {stats && <RatingLabel avg={stats.employer_avg} count={stats.employer_count} />}
          </Link>
          <div className="grid grid-cols-2 gap-3 rounded-2xl bg-muted p-4 text-sm">
            <div><p className="text-xs text-muted-foreground">To‘lov (1 ishchi)</p><p className="font-bold">{formatSum(sel.pay)}</p></div>
            <div><p className="text-xs text-muted-foreground">Sana</p><p className="font-bold">{fmtDate(sel.date)}</p></div>
            <div><p className="text-xs text-muted-foreground">O‘rinlar</p><p className="font-bold">{sel.taken} / {sel.slots} band</p></div>
            <div><p className="text-xs text-muted-foreground">Xizmat haqi</p><p className="font-bold">{formatSum(fee)}</p></div>
          </div>
          <p className="text-xs text-muted-foreground">Qabul qilsangiz balansingizdan {formatSum(fee)} yechiladi va ish beruvchi bilan chat ochiladi (telefon raqam ham ko‘rinadi). Qabul qilish yakuniy.</p>
          {own ? <p className="rounded-xl bg-muted p-3 text-center text-sm">Bu sizning zayavkangiz.</p>
            : already ? <Link to="/chat" className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-secondary py-3.5 text-base font-bold"><MessageCircle className="h-5 w-5" /> Qabul qilgansiz — chatga o‘tish</Link>
            : lowBalance ? (
              <div className="space-y-2">
                <p className="text-sm text-destructive">Balansingiz: {formatSum(p!.balance)}. Kamida {formatSum(fee)} kerak.</p>
                <Link to="/balans" className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-base font-bold text-primary-foreground"><Wallet className="h-5 w-5" /> Balansni to‘ldirish</Link>
              </div>
            ) : (
              <button onClick={accept} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-base font-bold text-primary-foreground active:scale-[0.98] disabled:opacity-60">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <MessageCircle className="h-5 w-5" />} Qabul qilish va chatni ochish
              </button>
            )}
        </>)}
      </ResponsiveSheet>

      <PickSheet open={regOpen} onOpenChange={setRegOpen} title="Viloyatni tanlang" items={Object.keys(REGIONS).map((r) => ({ value: r, label: r }))} value={region}
        onPick={(v) => { setRegion(v); setDistrict("all"); }} />
      <PickSheet open={distOpen} onOpenChange={setDistOpen} title="Tumanni tanlang" description={region}
        items={[{ value: "all", label: "Barcha tumanlar" }, ...districts.map((d) => ({ value: d, label: d }))]} value={district} onPick={setDistrict} />
    </PullToRefresh>
  );
}
