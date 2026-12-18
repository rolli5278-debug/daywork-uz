import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { askFace } from "@/components/mardikor/FaceGate";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Check, ChevronDown, Loader2, RefreshCw, Search, SearchX, X } from "lucide-react";
import { useHead } from "@/lib/head";
import { REGIONS, commissionFor, employerIdFor, feeShortfall, formatSum, isBalanceBlocked, store, type Job } from "@/lib/mardikor";
import { market, syncFees } from "@/lib/market";
import { statsFor } from "@/lib/reviews";
import { RatingLabel } from "@/components/mardikor/Stars";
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

export default function MobileFeed() {
  useHead("Zayavkalar — Daywork", "Tumaningizdagi faol kunlik ish zayavkalari.");
  const nav = useNavigate();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [q, setQ] = useState("");
  const [region, setRegion] = useState<string | null>(null);
  const [district, setDistrict] = useState("all");
  const [type, setType] = useState("all");
  const [sort, setSort] = useState<"new" | "pay">("new");
  const [sel, setSel] = useState<Job | null>(null);
  const [selOpen, setSelOpen] = useState(false);
  const [distOpen, setDistOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const regionRef = useRef<string | undefined>(undefined);

  const load = useCallback(async () => {
    try { setJobs(await market.feed(regionRef.current)); } catch (e) { toast.error((e as Error).message); setJobs((j) => j ?? []); }
  }, []);
  useEffect(() => {
    const p = store.profile();
    if (p) { setDistrict(p.district); setRegion(p.region); regionRef.current = p.region; }
    load();
  }, [load]);

  const districts = useMemo(() => (region && REGIONS[region]) ? REGIONS[region] : [...new Set((jobs ?? []).map((j) => j.district))].sort((a, b) => a.localeCompare(b)), [jobs, region]);
  const types = useMemo(() => {
    const c = new Map<string, number>(); (jobs ?? []).forEach((j) => c.set(j.type, (c.get(j.type) ?? 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t);
  }, [jobs]);
  const list = useMemo(() => (jobs ?? [])
    .filter((j) => j.taken < j.slots && (!region || j.region === region) && (district === "all" || j.district === district) && (type === "all" || j.type === type)
      && (!q.trim() || (j.title + " " + j.type + " " + j.district).toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => (sort === "pay" ? b.pay - a.pay : b.createdAt - a.createdAt)), [jobs, district, type, sort, region, q]);

  const open = (j: Job) => { haptic(); setSel(j); setSelOpen(true); };
  const accept = async () => {
    const p = store.profile();
    if (!p || !sel) { toast.error("Qabul qilish uchun avval ro‘yxatdan o‘ting.", { action: { label: "Kirish", onClick: () => nav("/kirish") } }); return; }
    if (isBalanceBlocked(p)) { toast.error("Balansingiz manfiy. Avval balansni to‘ldiring."); return; }
    const fee = commissionFor(sel.pay), short = feeShortfall(p, sel);
    if (short > 0) {
      toast.error(`Balansda kamida ${formatSum(fee)} bo‘lishi kerak (xizmat haqi). Yetmayapti: ${formatSum(short)}.`, { action: { label: "To‘ldirish", onClick: () => nav("/balans") } });
      return;
    }
    const job = sel;
    setSelOpen(false);
    const face = await askFace(`«${job.title}» ishini qabul qilishdan oldin yuzingizni tasdiqlang.`);
    if (!face) { toast.error("Ishni qabul qilish uchun yuzni tasdiqlash kerak."); return; }
    setBusy(true);
    try {
      const r = await market.accept(job.id, p.location, face);
      syncFees([{ ...r.acceptance, job: { title: job.title } }]);
      haptic();
      toast.success(`O‘rin sizga biriktirildi. Balansdan ${formatSum(r.acceptance.fee)} yechildi. Chat ochildi.`);
      setSelOpen(false);
      nav(`/chat/${r.acceptance.id}`);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  const refresh = async () => { await load(); toastShort("Yangilandi"); };

  return (
    <PullToRefresh onRefresh={refresh}>
      <AppBarActions>
        <button aria-label="Yangilash" className="grid h-12 w-12 place-items-center rounded-full active:bg-white/15" onClick={() => { haptic(); refresh(); }}><RefreshCw className="h-5 w-5" /></button>
      </AppBarActions>
      <div className="sticky z-30 space-y-2.5 border-b bg-background/95 px-4 pb-3 pt-3 backdrop-blur" style={{ top: "calc(var(--sat) + 3.5rem)" }}>
        <label className="flex h-12 items-center gap-2 rounded-full bg-muted px-4">
          <Search className="h-5 w-5 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ish turi yoki sarlavha" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground" inputMode="search" />
          {q && <button aria-label="Tozalash" onClick={() => setQ("")} className="grid h-8 w-8 place-items-center rounded-full active:bg-black/10"><X className="h-4 w-4" /></button>}
        </label>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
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
            <p className="mt-1 text-sm text-muted-foreground">Filtrlarni o‘zgartiring yoki sahifani yangilang.</p>
            <button className="mt-4 h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground active:scale-95" onClick={() => { setQ(""); setDistrict("all"); setType("all"); refresh(); }}>Filtrni tozalash</button>
          </div>
        )}
      </main>

      <ResponsiveSheet open={selOpen} onOpenChange={setSelOpen} title={sel?.title ?? ""} description={sel ? `${sel.type} · ${sel.district}, ${sel.region}` : undefined}>
        {sel && (<>
          <p className="text-sm leading-relaxed">{sel.description || "Tavsif kiritilmagan."}</p>
          <Link to={`/u/${employerIdFor(sel)}`} className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm active:bg-muted">
            <span>Ish beruvchi: <b>{sel.employer}</b></span>
            <RatingLabel avg={statsFor(employerIdFor(sel)).avg} count={statsFor(employerIdFor(sel)).count} />
          </Link>
          <div className="grid grid-cols-2 gap-3 rounded-2xl bg-muted p-4 text-sm">
            <div><p className="text-xs text-muted-foreground">To‘lov (1 ishchi)</p><p className="font-bold">{formatSum(sel.pay)}</p></div>
            <div><p className="text-xs text-muted-foreground">Sana</p><p className="font-bold">{sel.date}</p></div>
            <div><p className="text-xs text-muted-foreground">O‘rinlar</p><p className="font-bold">{sel.taken} / {sel.slots} band</p></div>
            <div><p className="text-xs text-muted-foreground">Xizmat haqi</p><p className="font-bold">{formatSum(commissionFor(sel.pay))}</p></div>
          </div>
          <p className="text-xs text-muted-foreground">Qabul qilganingizda 2 000 so‘m xizmat haqi balansingizdan yechiladi, ish beruvchining telefoni va manzili ochiladi. 10 daqiqa ichida bekor qilish mumkin (ish beruvchi bekor qilsa, xizmat haqi qaytariladi).</p>
          <button onClick={accept} disabled={busy} className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-base font-bold text-primary-foreground active:scale-[0.98] disabled:opacity-60">
            {busy && <Loader2 className="h-5 w-5 animate-spin" />} Qabul qilish
          </button>
        </>)}
      </ResponsiveSheet>

      <ResponsiveSheet open={distOpen} onOpenChange={setDistOpen} title="Tumanni tanlang" description={region ?? "Barcha hududlar"}>
        <ul className="-mx-2 max-h-[55dvh] divide-y overflow-y-auto">
          {["all", ...districts].map((d) => (
            <li key={d}>
              <button onClick={() => { haptic(); setDistrict(d); setDistOpen(false); }} className="flex h-12 w-full items-center justify-between px-2 text-left text-base active:bg-muted">
                <span className={district === d ? "font-bold text-primary" : ""}>{d === "all" ? "Barcha tumanlar" : d}</span>
                {district === d && <Check className="h-5 w-5 text-primary" />}
              </button>
            </li>
          ))}
        </ul>
      </ResponsiveSheet>
    </PullToRefresh>
  );
}
