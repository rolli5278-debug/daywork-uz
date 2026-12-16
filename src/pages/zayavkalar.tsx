import { useHead } from "@/lib/head";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2, MessageCircle, Wallet } from "lucide-react";
import { AppHeader, Spinner } from "@/components/mardikor/AppHeader";
import { JobCard } from "@/components/mardikor/JobCard";
import { PushPrompt } from "@/components/mardikor/PushPrompt";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { DEFAULT_ACCEPT_FEE, REGIONS, fmtDate, formatSum, type Job } from "@/lib/mardikor";
import { emptyStats, statsFor, type Stats } from "@/lib/reviews";
import { RatingLabel } from "@/components/mardikor/Stars";
import { people, pokePush, publicSettings, q, rpc, sb, type Person } from "@/lib/supabase";
import { useSession } from "@/lib/session";

export default function Feed() {
  useHead("Zayavkalar lentasi — Daywork", "Tumaningizdagi faol kunlik ish zayavkalari: to‘lov, sana va bo‘sh o‘rinlar.");
  const { user: p, refresh } = useSession();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [names, setNames] = useState<Record<string, Person>>({});
  const [district, setDistrict] = useState("all");
  const [sort, setSort] = useState<"new" | "pay">("new");
  const [region, setRegion] = useState<string>("Toshkent shahri");
  const [open, setOpen] = useState<Job | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [fee, setFee] = useState(DEFAULT_ACCEPT_FEE);
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<Set<string>>(new Set());
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();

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
    } catch (e) { toast.error((e as Error).message); setJobs([]); }
  }, [region, p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  // Deep link from a notification: /zayavkalar?job=<id>
  useEffect(() => {
    const id = params.get("job");
    if (!id) return;
    (async () => {
      const { data } = await sb.from("dw_jobs").select("*").eq("id", id).maybeSingle();
      if (!data) { toast.error("Zayavka topilmadi."); return; }
      const job = data as Job;
      if (!names[job.employer_id]) setNames({ ...names, ...(await people([job.employer_id])) });
      setOpen(job);
    })();
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setStats(null);
    if (open) statsFor([open.employer_id]).then((s) => setStats(s[open.employer_id] ?? emptyStats(open.employer_id))).catch(() => {});
  }, [open]);

  const districts = REGIONS[region] ?? [];
  const list = useMemo(() => (jobs ?? [])
    .filter((j) => j.taken < j.slots && (district === "all" || j.district === district))
    .sort((a, b) => (sort === "pay" ? b.pay - a.pay : b.created_at.localeCompare(a.created_at))), [jobs, district, sort]);

  const close = () => { setOpen(null); if (params.get("job")) setParams({}, { replace: true }); };

  const accept = async () => {
    if (!open) return;
    if (!p) { toast.error("Qabul qilish uchun avval ro‘yxatdan o‘ting."); nav("/kirish"); return; }
    setBusy(true);
    try {
      const accId = await rpc<string>("dw_accept_job", { p_job: open.id });
      pokePush();
      await refresh();
      toast.success(`O‘rin sizga biriktirildi. Balansdan ${formatSum(fee)} yechildi. Ish beruvchi bilan chat ochildi.`);
      close();
      nav(`/chat/${accId}`);
    } catch (e) {
      toast.error((e as Error).message);
      load();
    } finally { setBusy(false); }
  };

  const employer = open ? names[open.employer_id] : undefined;
  const own = !!open && open.employer_id === p?.id;
  const already = !!open && mine.has(open.id);
  const lowBalance = !!p && p.balance < fee;

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-5xl px-4 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Zayavkalar</h1>
            <p className="mt-1 text-muted-foreground">{jobs ? `${list.length} ta faol zayavka` : "Yuklanmoqda…"}</p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Select value={region} onValueChange={(v) => { setRegion(v); setDistrict("all"); }}>
              <SelectTrigger className="w-full sm:w-56"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.keys(REGIONS).map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={district} onValueChange={setDistrict}>
              <SelectTrigger className="w-full sm:w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Barcha tumanlar</SelectItem>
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
        {p && <PushPrompt className="mt-6" />}
        {!jobs ? <div className="grid place-items-center py-20"><Spinner /></div> : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((j) => <JobCard key={j.id} job={j} onOpen={() => setOpen(j)} />)}
          </div>
        )}
        {jobs && list.length === 0 && (
          <div className="mt-12 text-center text-muted-foreground">
            <p>Bu hududda hozircha ochiq zayavka yo‘q.</p>
            <p className="mt-1 text-sm">Bildirishnomalarni yoqsangiz, yangi ish chiqishi bilan xabar olasiz.</p>
          </div>
        )}
      </main>
      <Dialog open={!!open} onOpenChange={(o) => !o && close()}>
        {open && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{open.title}</DialogTitle>
              <DialogDescription>{open.type} · {open.district}, {open.region}</DialogDescription>
            </DialogHeader>
            {open.description && <p className="whitespace-pre-line text-sm">{open.description}</p>}
            <Link to={`/u/${open.employer_id}`} className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm transition hover:border-primary">
              <span>Ish beruvchi: <b>{employer?.name ?? "…"}</b></span>
              {stats && <RatingLabel avg={stats.employer_avg} count={stats.employer_count} />}
            </Link>
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted p-4 text-sm">
              <div>To‘lov (1 ishchi): <b>{formatSum(open.pay)}</b></div>
              <div>Sana: <b>{fmtDate(open.date)}</b></div>
              <div>O‘rinlar: <b>{open.taken} / {open.slots} band</b></div>
              <div>Xizmat haqi: <b>{formatSum(fee)}</b></div>
            </div>
            <p className="text-xs text-muted-foreground">
              Qabul qilsangiz balansingizdan {formatSum(fee)} yechiladi va ish beruvchi bilan chat ochiladi (telefon raqam ham ko‘rinadi). Qabul qilish yakuniy.
            </p>
            {own ? <p className="rounded-xl bg-muted p-3 text-center text-sm">Bu sizning zayavkangiz.</p>
              : already ? <Button size="lg" variant="secondary" asChild><Link to="/chat"><MessageCircle /> Siz qabul qilgansiz — chatga o‘tish</Link></Button>
              : lowBalance ? (
                <div className="space-y-2">
                  <p className="text-sm text-destructive">Balansingiz: {formatSum(p!.balance)}. Qabul qilish uchun kamida {formatSum(fee)} kerak.</p>
                  <Button size="lg" className="w-full" asChild><Link to="/balans"><Wallet /> Balansni to‘ldirish</Link></Button>
                </div>
              ) : <Button size="lg" disabled={busy} onClick={accept}>{busy ? <Loader2 className="animate-spin" /> : <MessageCircle />}Qabul qilish va chatni ochish</Button>}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
