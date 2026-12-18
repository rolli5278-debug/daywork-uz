import { useHead } from "@/lib/head";
import { askFace } from "@/components/mardikor/FaceGate";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AppHeader } from "@/components/mardikor/AppHeader";
import { JobCard } from "@/components/mardikor/JobCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useNavigate } from "react-router-dom";
import { REGIONS, commissionFor, employerIdFor, feeShortfall, formatSum, isBalanceBlocked, store, type Job } from "@/lib/mardikor";
import { market, syncFees } from "@/lib/market";
import { statsFor } from "@/lib/reviews";
import { RatingLabel } from "@/components/mardikor/Stars";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";


export default function Feed() {
  useHead("Zayavkalar lentasi — Daywork", "Tumaningizdagi faol kunlik ish zayavkalari: to‘lov, sana va bo‘sh o‘rinlar.");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [district, setDistrict] = useState("all");
  const [sort, setSort] = useState<"new" | "pay">("new");
  const [region, setRegion] = useState<string | null>(null);
  const [open, setOpen] = useState<Job | null>(null);
  const nav = useNavigate();
  useEffect(() => {
    const p = store.profile();
    if (p) { setDistrict(p.district); setRegion(p.region); }
    // Jobs come from the server, so everyone sees the same list.
    market.feed(p?.region).then(setJobs).catch((e) => toast.error((e as Error).message)).finally(() => setLoading(false));
  }, []);

  const districts = useMemo(() => (region && REGIONS[region]) ? REGIONS[region] : [...new Set(jobs.map((j) => j.district))].sort((a, b) => a.localeCompare(b)), [jobs, region]);
  const list = useMemo(() => jobs
    .filter((j) => j.taken < j.slots && (!region || j.region === region) && (district === "all" || j.district === district))
    .sort((a, b) => (sort === "pay" ? b.pay - a.pay : b.createdAt - a.createdAt)), [jobs, district, sort, region]);

  const accept = async () => {
    const p = store.profile();
    if (!p || !open) { toast.error("Qabul qilish uchun avval ro‘yxatdan o‘ting."); return; }
    if (isBalanceBlocked(p)) { toast.error("Balansingiz manfiy. Avval balansni to‘ldiring."); return; }
    // fee is taken when the employer's contact opens, so the balance must cover it first.
    const fee = commissionFor(open.pay), short = feeShortfall(p, open);
    if (short > 0) {
      toast.error(`Qabul qilish uchun balansda kamida ${formatSum(fee)} bo‘lishi kerak (xizmat haqi). Yetmayapti: ${formatSum(short)}.`, {
        action: { label: "To‘ldirish", onClick: () => nav("/balans") },
      });
      return;
    }
    const job = open;
    setOpen(null);
    const face = await askFace(`«${job.title}» ishini qabul qilishdan oldin yuzingizni tasdiqlang.`);
    if (!face) { toast.error("Ishni qabul qilish uchun yuzni tasdiqlash kerak."); return; }
    setBusy(true);
    try {
      const r = await market.accept(job.id, p.location, face);
      syncFees([{ ...r.acceptance, job: { title: job.title } }]);
      toast.success(`O‘rin sizga biriktirildi. Balansdan ${formatSum(r.acceptance.fee)} yechildi. Ish beruvchi bilan chat ochildi.`);
      setOpen(null);
      nav(`/chat/${r.acceptance.id}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-5xl px-4 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Zayavkalar</h1>
            <p className="mt-1 text-muted-foreground">{list.length} ta faol zayavka</p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Select value={district} onValueChange={setDistrict}>
              <SelectTrigger className="w-full sm:w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{region ? `${region}: barcha tumanlar` : "Barcha tumanlar"}</SelectItem>
                {districts.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={sort} onValueChange={(v) => setSort(v as "new" | "pay")}>
              <SelectTrigger className="w-full sm:w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="new">Eng yangisi</SelectItem>
                <SelectItem value="pay">Narx bo‘yicha</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((j) => <JobCard key={j.id} job={j} onOpen={() => setOpen(j)} />)}
        </div>
        {loading && <p className="mt-12 flex justify-center text-muted-foreground"><Loader2 className="animate-spin" /></p>}
        {!loading && list.length === 0 && <p className="mt-12 text-center text-muted-foreground">Bu hududda hozircha zayavka yo‘q.</p>}
      </main>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        {open && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{open.title}</DialogTitle>
              <DialogDescription>{open.type} · {open.district}, {open.region}</DialogDescription>
            </DialogHeader>
            <p className="text-sm">{open.description}</p>
            <Link to={`/u/${employerIdFor(open)}`} className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm transition hover:border-primary">
              <span>Ish beruvchi: <b>{open.employer}</b></span>
              <RatingLabel avg={statsFor(employerIdFor(open)).avg} count={statsFor(employerIdFor(open)).count} />
            </Link>
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted p-4 text-sm">
              <div>To‘lov (1 ishchi): <b>{formatSum(open.pay)}</b></div>
              <div>Sana: <b>{open.date}</b></div>
              <div>O‘rinlar: <b>{open.taken} / {open.slots} band</b></div>
              <div>Xizmat haqi: <b>{formatSum(commissionFor(open.pay))}</b></div>
            </div>
            <p className="text-xs text-muted-foreground">
              Qabul qilganingizda 2 000 so‘m xizmat haqi balansingizdan darhol yechiladi, ish beruvchining telefoni va ish joyi xaritada ochiladi.
              Fikringizdan qaytsangiz, 10 daqiqa ichida bekor qilishingiz mumkin (ish beruvchi bekor qilsa xizmat haqi qaytariladi, siz bekor qilsangiz qaytarilmaydi).
            </p>
            <Button size="lg" onClick={accept} disabled={busy}>{busy && <Loader2 className="animate-spin" />} Qabul qilish</Button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
