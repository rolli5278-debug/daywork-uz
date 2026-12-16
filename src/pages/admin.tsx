import { useHead } from "@/lib/head";
import { Link } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Ban, Eye, EyeOff, KeyRound, Search, ShieldCheck, ShieldOff, Unlock, Users, Flag, Briefcase, LifeBuoy, BookOpen, Wallet, Coins } from "lucide-react";
import { AppHeader, NeedLogin, PageLoader } from "@/components/mardikor/AppHeader";
import { RatingLabel, Stars } from "@/components/mardikor/Stars";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fmtDate, formatPhone, formatSum, type Profile } from "@/lib/mardikor";
import { adminResetPassword } from "@/lib/auth";
import { emptyStats, statsFor, withNames, type Complaint, type ComplaintStatus, type Review, type ReviewView, type Stats } from "@/lib/reviews";
import type { Ticket, TicketStatus } from "@/lib/support";
import { TicketStatusBadge } from "@/components/mardikor/TicketStatusBadge";
import { useSession } from "@/lib/session";
import { people, pokePush, q as query, rpc, sb, type Person } from "@/lib/supabase";

const STATUS: Record<ComplaintStatus, { t: string; cls: string }> = {
  new: { t: "Yangi", cls: "bg-accent text-accent-foreground hover:bg-accent" },
  resolved: { t: "Tasdiqlandi", cls: "bg-destructive text-white hover:bg-destructive" },
  rejected: { t: "Rad etildi", cls: "" },
};

type AdminStats = { users: number; admins: number; blocked: number; jobs_open: number; acceptances: number; fees: number; complaints_new: number; tickets_unread: number };
type Data = {
  stats: AdminStats; users: Profile[]; ustats: Record<string, Stats>; complaints: Complaint[]; tickets: Ticket[];
  reviews: ReviewView[]; ppl: Record<string, Person>; jobTitles: Record<string, string>;
};

/** Admins see hidden reviews too, so names are filled without dropping anything. */
async function withAllNames(list: Review[]): Promise<ReviewView[]> {
  const named = await withNames(list);
  const byId = Object.fromEntries(named.map((r) => [r.id, r]));
  return list.map((r) => byId[r.id] ?? { ...r, fromName: "—", toName: "—", jobTitle: "" });
}

export default function Admin() {
  useHead("Admin panel — Daywork", "Foydalanuvchilar, balans, shikoyatlar, murojaatlar va izohlarni boshqarish.");
  const { user: me, ready } = useSession();
  const [d, setD] = useState<Data | null>(null);
  const [q, setQ] = useState("");
  const [cFilter, setCFilter] = useState<ComplaintStatus | "all">("new");
  const [tFilter, setTFilter] = useState<TicketStatus | "all" | "mine">("open");
  const [handling, setHandling] = useState<Complaint | null>(null);
  const [note, setNote] = useState("");
  const [tempPw, setTempPw] = useState<{ name: string; pw: string } | null>(null);
  const [money, setMoney] = useState<{ u: Profile; amount: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [stats, users, complaints, tickets, reviews] = await Promise.all([
        rpc<AdminStats>("dw_admin_stats"),
        query(sb.from("dw_profiles").select("*").order("created_at", { ascending: false }).limit(1000)),
        query(sb.from("dw_complaints").select("*").order("created_at", { ascending: false }).limit(300)),
        query(sb.from("dw_tickets").select("*").order("updated_at", { ascending: false }).limit(300)),
        query(sb.from("dw_reviews").select("*").order("created_at", { ascending: false }).limit(300)),
      ]);
      const us = users as Profile[];
      const cs = complaints as Complaint[];
      const [ustats, ppl, rv, jobs] = await Promise.all([
        statsFor(us.map((u) => u.id)),
        people([...cs.flatMap((c) => [c.author_id, c.target_id]), ...(tickets as Ticket[]).flatMap((t) => [t.user_id, t.assigned_to ?? ""])]),
        withAllNames(reviews as Review[]),
        cs.length ? query(sb.from("dw_jobs").select("id,title").in("id", [...new Set(cs.map((c) => c.job_id))])) : Promise.resolve([]),
      ]);
      setD({
        stats, users: us, ustats, complaints: cs, tickets: tickets as Ticket[], reviews: rv, ppl,
        jobTitles: Object.fromEntries((jobs as { id: string; title: string }[]).map((j) => [j.id, j.title])),
      });
    } catch (e) { toast.error((e as Error).message); }
  }, []);
  useEffect(() => { if (me?.role === "admin" && !me.must_change_pw) load(); }, [me?.id, me?.role, me?.must_change_pw, load]);

  if (!ready) return <PageLoader />;
  if (!me) return <NeedLogin text="Admin panelga kirish uchun tizimga kiring." />;
  if (me.role !== "admin") return <NeedLogin text="Bu sahifa faqat administratorlar uchun." />;
  if (me.must_change_pw) return <NeedLogin text="Avval vaqtinchalik parolni Profil sahifasida o‘zgartiring." />;
  if (!d) return <PageLoader />;

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try { await fn(); if (ok) toast.success(ok); await load(); return true; }
    catch (e) { toast.error((e as Error).message); return false; }
    finally { setBusy(false); }
  };
  const admins = d.users.filter((u) => u.role === "admin");
  const ql = q.trim().toLowerCase().replace(/\s/g, "");
  const list = d.users.filter((u) => !ql || [u.name.toLowerCase().replace(/\s/g, ""), u.code.toLowerCase(), u.phone].some((v) => v.includes(ql)));
  const cList = d.complaints.filter((c) => cFilter === "all" || c.status === cFilter);
  const name = (id: string | null) => (id && d.ppl[id]?.name) || "—";

  const toggleBlock = (u: Profile) => {
    if (u.id === me.id) { toast.error("O‘zingizni bloklay olmaysiz."); return; }
    act(() => rpc("dw_admin_set_blocked", { p_user: u.id, p_blocked: !u.blocked }), u.blocked ? `${u.name} blokdan chiqarildi` : `${u.name} bloklandi`);
  };
  const toggleAdmin = (u: Profile) => {
    if (u.role === "admin") {
      if (u.id === me.id) { toast.error("O‘zingizdan admin huquqini ololmaysiz."); return; }
      act(() => rpc("dw_admin_set_role", { p_user: u.id, p_role: "user", p_title: null }), `${u.name} endi oddiy foydalanuvchi`);
    } else act(() => rpc("dw_admin_set_role", { p_user: u.id, p_role: "admin", p_title: "Administrator" }), `${u.name} administrator qilindi`);
  };
  const unlock = (u: Profile) => act(() => rpc("dw_admin_unlock", { p_user: u.id }), `${u.name} qulfdan chiqarildi`);
  const resetPw = async (u: Profile) => {
    if (!window.confirm(`${u.name} uchun vaqtinchalik parol yaratilsinmi? Eski parol ishlamay qoladi.`)) return;
    setBusy(true);
    try { setTempPw({ name: u.name, pw: await adminResetPassword(u.id) }); await load(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const saveMoney = async () => {
    if (!money) return;
    const amount = Math.round(Number(money.amount.replace(/\s/g, "")));
    if (!Number.isFinite(amount) || amount === 0) { toast.error("Summani kiriting (manfiy — yechish)."); return; }
    if (await act(() => rpc("dw_admin_adjust_balance", { p_user: money.u.id, p_amount: amount, p_note: money.note }), `${money.u.name}: ${amount > 0 ? "+" : ""}${formatSum(amount)}`)) {
      pokePush(); setMoney(null);
    }
  };
  const decide = async (status: ComplaintStatus) => {
    if (!handling) return;
    if (await act(() => rpc("dw_admin_complaint", { p_id: handling.id, p_status: status, p_note: note }), status === "resolved" ? "Shikoyat tasdiqlandi" : "Shikoyat rad etildi")) {
      setHandling(null); setNote("");
    }
  };

  const st = d.stats;
  const stat = [
    { i: Users, t: "Foydalanuvchilar", v: st.users, d: `${st.admins} admin · ${st.blocked} bloklangan` },
    { i: Briefcase, t: "Ochiq zayavkalar", v: st.jobs_open, d: `${st.acceptances} ta qabul qilingan o‘rin` },
    { i: Coins, t: "Xizmat haqi tushumi", v: formatSum(st.fees), d: "ishchilar to‘lagan qabul haqlari" },
    { i: Flag, t: "Yangi shikoyatlar", v: st.complaints_new, d: `${d.complaints.length} ta jami` },
    { i: LifeBuoy, t: "Javob kutayotgan murojaatlar", v: st.tickets_unread, d: `${d.tickets.length} ta jami` },
  ];
  const openMoney = (u: Profile) => setMoney({ u, amount: "", note: "" });

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-5xl px-4 py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"><ShieldCheck className="h-3.5 w-3.5" />{me.admin_title ?? "Administrator"}</span>
            <h1 className="mt-3 text-3xl font-bold">Admin panel</h1>
          </div>
          <p className="text-sm text-muted-foreground">Kirgan: <b className="text-foreground">{me.name}</b> · {me.code}</p>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stat.map(({ i: I, t, v, d: sub }) => (
            <div key={t} className="rounded-2xl border bg-card p-5">
              <I className="h-5 w-5 text-primary" />
              <div className="mt-3 font-display text-3xl font-bold">{v}</div>
              <div className="text-sm font-semibold">{t}</div>
              <div className="text-xs text-muted-foreground">{sub}</div>
            </div>
          ))}
        </div>

        <Tabs defaultValue="support" className="mt-8">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="support">Murojaatlar ({d.tickets.filter((x) => x.status === "open").length})</TabsTrigger>
            <TabsTrigger value="complaints">Shikoyatlar ({d.complaints.filter((c) => c.status === "new").length})</TabsTrigger>
            <TabsTrigger value="users">Foydalanuvchilar ({d.users.length})</TabsTrigger>
            <TabsTrigger value="admins">Adminlar ({admins.length})</TabsTrigger>
            <TabsTrigger value="reviews">Izohlar ({d.reviews.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="support" className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {(["open", "answered", "closed", "mine", "all"] as const).map((f) => (
                <Button key={f} size="sm" variant={tFilter === f ? "default" : "secondary"} onClick={() => setTFilter(f)}>
                  {{ open: "Javob kutmoqda", answered: "Javob berilgan", closed: "Yopilgan", mine: "Menga biriktirilgan", all: "Barchasi" }[f]}
                </Button>
              ))}
              <Link to="/profil#faq" className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"><BookOpen className="h-4 w-4" />FAQ boshqaruvi</Link>
            </div>
            {(() => {
              const tl = d.tickets.filter((x) => tFilter === "all" || (tFilter === "mine" ? x.assigned_to === me.id : x.status === tFilter));
              if (!tl.length) return <p className="py-10 text-center text-muted-foreground">Murojaatlar yo‘q.</p>;
              return (
                <div className="divide-y rounded-2xl border bg-card">
                  {tl.map((x) => (
                    <Link key={x.id} to={`/yordam/${x.id}`} className="flex flex-wrap items-center gap-3 p-4 transition hover:bg-muted/50">
                      {x.unread_admin && x.status !== "closed" && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" aria-label="Yangi" />}
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">#{x.number} · {x.subject}</div>
                        <div className="text-xs text-muted-foreground">{name(x.user_id)} · {x.category} · {fmtDate(x.updated_at)}{x.assigned_to ? ` · Mas’ul: ${name(x.assigned_to)}` : ""}</div>
                      </div>
                      <TicketStatusBadge status={x.status} />
                    </Link>
                  ))}
                </div>
              );
            })()}
          </TabsContent>

          <TabsContent value="complaints" className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              {(["new", "resolved", "rejected", "all"] as const).map((f) => (
                <Button key={f} size="sm" variant={cFilter === f ? "default" : "secondary"} onClick={() => setCFilter(f)}>
                  {f === "all" ? "Barchasi" : STATUS[f].t}
                </Button>
              ))}
            </div>
            {cList.length === 0 && <p className="py-10 text-center text-muted-foreground">Shikoyatlar yo‘q.</p>}
            {cList.map((c) => (
              <div key={c.id} className="rounded-2xl border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="font-semibold">{c.reason}</div>
                  <Badge variant={c.status === "rejected" ? "secondary" : "default"} className={STATUS[c.status].cls}>{STATUS[c.status].t}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  <Link to={`/u/${c.author_id}`} className="font-medium text-foreground hover:underline">{name(c.author_id)}</Link> →{" "}
                  <Link to={`/u/${c.target_id}`} className="font-medium text-foreground hover:underline">{name(c.target_id)}</Link> · {d.jobTitles[c.job_id] ?? ""} · {fmtDate(c.created_at)}
                </p>
                <p className="mt-3 whitespace-pre-line break-words rounded-xl bg-muted p-3 text-sm">{c.text}</p>
                {c.admin_note && <p className="mt-2 text-xs text-muted-foreground">Admin izohi: {c.admin_note}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {c.status === "new" && <Button size="sm" onClick={() => setHandling(c)}>Ko‘rib chiqish</Button>}
                  <Button asChild size="sm" variant="ghost"><Link to={`/chat/${c.acceptance_id}`}>Yozishmani ko‘rish</Link></Button>
                </div>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="users" className="mt-4 space-y-3">
            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder="Ism, ID yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <UserRows rows={list} me={me} stats={d.ustats} busy={busy} onBlock={toggleBlock} onAdmin={toggleAdmin} onReset={resetPw} onUnlock={unlock} onMoney={openMoney} />
          </TabsContent>

          <TabsContent value="admins" className="mt-4 space-y-3">
            <p className="text-sm text-muted-foreground">Tizim administratorlari. Oddiy foydalanuvchini admin qilish uchun “Foydalanuvchilar” bo‘limidan foydalaning.</p>
            <UserRows rows={admins} me={me} stats={d.ustats} busy={busy} onBlock={toggleBlock} onAdmin={toggleAdmin} onReset={resetPw} onUnlock={unlock} onMoney={openMoney} />
          </TabsContent>

          <TabsContent value="reviews" className="mt-4 space-y-3">
            {d.reviews.length === 0 && <p className="py-10 text-center text-muted-foreground">Izohlar yo‘q.</p>}
            {d.reviews.map((r) => (
              <div key={r.id} className={`rounded-2xl border bg-card p-4 ${r.hidden ? "opacity-60" : ""}`}>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Stars value={r.stars} size={14} /><b>{r.fromName}</b> →
                  <Link to={`/u/${r.target_id}`} className="font-semibold text-primary hover:underline">{r.toName}</Link>
                  {r.hidden && <Badge variant="secondary">Yashirilgan</Badge>}
                  <span className="ml-auto text-xs text-muted-foreground">{fmtDate(r.created_at)}</span>
                </div>
                {r.comment && <p className="mt-2 whitespace-pre-line break-words text-sm">{r.comment}</p>}
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">{r.jobTitle}</span>
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(() => rpc("dw_admin_review_hidden", { p_id: r.id, p_hidden: !r.hidden }))}>
                    {r.hidden ? <><Eye /> Ko‘rsatish</> : <><EyeOff /> Yashirish</>}
                  </Button>
                </div>
              </div>
            ))}
          </TabsContent>
        </Tabs>
      </main>

      <Dialog open={!!handling} onOpenChange={(o) => !o && setHandling(null)}>
        {handling && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Shikoyatni ko‘rib chiqish</DialogTitle>
              <DialogDescription>{name(handling.author_id)} → {name(handling.target_id)} · {handling.reason}</DialogDescription>
            </DialogHeader>
            <p className="whitespace-pre-line break-words rounded-xl bg-muted p-3 text-sm">{handling.text}</p>
            <Textarea placeholder="Qaror izohi (ixtiyoriy)" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
            <p className="text-xs text-muted-foreground">Tasdiqlangan shikoyat foydalanuvchining ommaviy profilida “Tasdiqlangan shikoyatlar” soniga qo‘shiladi.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" disabled={busy} onClick={() => decide("rejected")}>Rad etish</Button>
              <Button variant="destructive" disabled={busy} onClick={() => decide("resolved")}>Tasdiqlash</Button>
            </div>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={!!money} onOpenChange={(o) => !o && setMoney(null)}>
        {money && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Balansni o‘zgartirish</DialogTitle>
              <DialogDescription>{money.u.name} ({money.u.code}) · joriy balans: {formatSum(money.u.balance)}</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="m-amount">Summa (so‘m)</Label>
              <Input id="m-amount" inputMode="numeric" placeholder="20000 yoki -2000" value={money.amount} onChange={(e) => setMoney({ ...money, amount: e.target.value.replace(/[^\d\s-]/g, "") })} />
              <div className="flex flex-wrap gap-2 pt-1">
                {[10000, 20000, 50000, 100000].map((a) => <Button key={a} size="sm" variant="secondary" onClick={() => setMoney({ ...money, amount: String(a) })}>+{formatSum(a)}</Button>)}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-note">Izoh (foydalanuvchi tarixida ko‘rinadi)</Label>
              <Input id="m-note" maxLength={200} placeholder="Masalan: Click orqali to‘lov, murojaat #1002" value={money.note} onChange={(e) => setMoney({ ...money, note: e.target.value })} />
            </div>
            <p className="text-xs text-muted-foreground">Faqat haqiqatda qabul qilingan to‘lov uchun to‘ldiring. Har bir amal foydalanuvchi tarixida yoziladi.</p>
            <Button disabled={busy || !money.amount} onClick={saveMoney}>Tasdiqlash</Button>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={!!tempPw} onOpenChange={(o) => !o && setTempPw(null)}>
        {tempPw && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Vaqtinchalik parol</DialogTitle>
              <DialogDescription>{tempPw.name} uchun. Bu parol faqat hozir ko‘rsatiladi — foydalanuvchiga xavfsiz yo‘l bilan yetkazing. Kirgach, u parolni o‘zgartirishga majbur bo‘ladi.</DialogDescription>
            </DialogHeader>
            <code className="select-all rounded-xl bg-muted p-4 text-center font-mono text-xl tracking-wider">{tempPw.pw}</code>
            <Button onClick={() => { navigator.clipboard?.writeText(tempPw.pw).then(() => toast.success("Nusxalandi"), () => {}); }}>Nusxalash</Button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

function UserRows({ rows, me, stats, busy, onBlock, onAdmin, onReset, onUnlock, onMoney }: {
  rows: Profile[]; me: Profile; stats: Record<string, Stats>; busy: boolean;
  onBlock: (u: Profile) => void; onAdmin: (u: Profile) => void; onReset: (u: Profile) => void; onUnlock: (u: Profile) => void; onMoney: (u: Profile) => void;
}) {
  if (!rows.length) return <p className="py-10 text-center text-muted-foreground">Topilmadi.</p>;
  return (
    <div className="divide-y rounded-2xl border bg-card">
      {rows.map((u) => {
        const s = stats[u.id] ?? emptyStats(u.id);
        const locked = !!u.lock_until && new Date(u.lock_until).getTime() > Date.now();
        return (
          <div key={u.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/u/${u.id}`} className="font-semibold hover:underline">{u.name}</Link>
                {u.role === "admin" && <Badge className="gap-1"><ShieldCheck className="h-3 w-3" />{u.admin_title ?? "Admin"}</Badge>}
                {u.blocked && <Badge variant="destructive">Bloklangan</Badge>}
                {locked && <Badge variant="secondary">Vaqtincha qulflangan</Badge>}
                {u.must_change_pw && <Badge variant="outline">Parol almashtirilishi kerak</Badge>}
                {u.id === me.id && <Badge variant="outline">Siz</Badge>}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">{u.code} · {formatPhone(u.phone)} · {u.district}, {u.region} · {u.completed} ish · <b className="text-foreground">{formatSum(u.balance)}</b></div>
            </div>
            <RatingLabel avg={s.avg} count={s.count} />
            <div className="flex flex-wrap gap-1">
              {locked && <Button size="sm" variant="ghost" disabled={busy} onClick={() => onUnlock(u)} title="Qulfni olish" aria-label="Qulfni olish"><Unlock /></Button>}
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => onMoney(u)} title="Balansni to‘ldirish / o‘zgartirish" aria-label="Balans"><Wallet /></Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => onReset(u)} title="Vaqtinchalik parol berish" aria-label="Vaqtinchalik parol"><KeyRound /></Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => onAdmin(u)} title={u.role === "admin" ? "Admin huquqini olish" : "Admin qilish"} aria-label="Admin huquqi">
                {u.role === "admin" ? <ShieldOff /> : <ShieldCheck />}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} className={u.blocked ? "" : "text-destructive hover:text-destructive"} onClick={() => onBlock(u)} title={u.blocked ? "Blokdan chiqarish" : "Bloklash"} aria-label="Bloklash">
                {u.blocked ? <Unlock /> : <Ban />}
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
