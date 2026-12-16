import { useHead } from "@/lib/head";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Bell, ExternalLink, KeyRound, Loader2, LogOut, ShieldCheck } from "lucide-react";
import { AppHeader, NeedLogin, PageLoader } from "@/components/mardikor/AppHeader";
import { turnOnPush } from "@/components/mardikor/PushPrompt";
import { PasswordInput, PasswordRules } from "@/components/mardikor/PasswordField";
import { RatingLabel } from "@/components/mardikor/Stars";
import { TelegramButton } from "@/components/mardikor/TelegramButton";
import { FaqManager } from "@/components/mardikor/FaqManager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { REGIONS, formatPhone, type NotifyScope } from "@/lib/mardikor";
import { changePassword, logout, passwordIssues } from "@/lib/auth";
import { emptyStats, statsFor, type Stats } from "@/lib/reviews";
import { useSession } from "@/lib/session";
import { deleteMyAccount, rpc } from "@/lib/supabase";
import { ResponsiveSheet } from "@/components/ui/sheet";
import { PasswordInput as DelPassword } from "@/components/mardikor/PasswordField";
import { disablePush, pushState, type PushState } from "@/lib/push";

export default function Profil() {
  useHead("Profil va xavfsizlik — Daywork", "Shaxsiy ma’lumotlar va parolni o‘zgartirish.");
  const nav = useNavigate();
  const loc = useLocation();
  const prefill = (loc.state as { faqPrefill?: { question: string; answer: string } } | null)?.faqPrefill;
  const { user: p, ready, refresh } = useSession();
  const [delOpen, setDelOpen] = useState(false);
  const [delPw, setDelPw] = useState("");
  const [delBusy, setDelBusy] = useState(false);
  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [district, setDistrict] = useState("");
  const [notify, setNotify] = useState<NotifyScope>("region");
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [next2, setNext2] = useState("");
  const [busy, setBusy] = useState(false);
  const [s, setS] = useState<Stats>(emptyStats(""));
  const [push, setPush] = useState<PushState | null>(null);

  useEffect(() => {
    if (!p) return;
    setName(p.name); setRegion(p.region); setDistrict(p.district); setNotify(p.notify_scope);
  }, [p?.id, p?.name, p?.region, p?.district, p?.notify_scope]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (p) statsFor([p.id]).then((m) => setS(m[p.id] ?? emptyStats(p.id))).catch(() => {}); }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { pushState().then(setPush).catch(() => setPush("unsupported")); }, []);
  useEffect(() => {
    if (p && (loc.hash === "#faq" || loc.hash === "#bildirishnoma")) setTimeout(() => document.getElementById(loc.hash.slice(1))?.scrollIntoView({ behavior: "smooth" }), 80);
  }, [p?.id, loc.hash]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ready) return <PageLoader />;
  if (!p) return <NeedLogin text="Profilni ko‘rish uchun tizimga kiring." />;

  const infoChanged = name.trim() !== p.name || region !== p.region || district !== p.district || notify !== p.notify_scope;
  const saveInfo = async () => {
    if (name.trim().length < 3 || !district) { toast.error("Ism va tumanni to‘ldiring."); return; }
    try {
      await rpc("dw_update_profile", { p_name: name.trim(), p_region: region, p_district: district, p_notify: notify });
      await refresh(); toast.success("Ma’lumotlar saqlandi");
    } catch (e) { toast.error((e as Error).message); }
  };

  const pwOk = !!cur && passwordIssues(next, p.phone).length === 0 && next === next2;
  const savePw = async () => {
    setBusy(true);
    try {
      await changePassword(cur, next);
      setCur(""); setNext(""); setNext2(""); await refresh();
      toast.success("Parol o‘zgartirildi");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const togglePush = async (on: boolean) => {
    if (on) await turnOnPush(setPush);
    else { await disablePush().catch(() => {}); setPush(await pushState()); toast("Bu qurilmada push xabarlar o‘chirildi."); }
  };

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Profil</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              ID: <b className="text-foreground">{p.code}</b> · {formatPhone(p.phone)}
              {p.role === "admin" && <Badge className="gap-1"><ShieldCheck className="h-3.5 w-3.5" />{p.admin_title ?? "Administrator"}</Badge>}
            </p>
          </div>
          <Link to={`/u/${p.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
            Ommaviy profilim <ExternalLink className="h-4 w-4" />
          </Link>
        </div>

        {p.must_change_pw && (
          <div className="flex gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
            <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" />
            <div><b>Parolni o‘zgartiring.</b> Siz administrator bergan vaqtinchalik parol bilan kirdingiz. Davom etishdan oldin shaxsiy parol o‘rnating.</div>
          </div>
        )}

        <section className="rounded-2xl border bg-card p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Shaxsiy ma’lumotlar</h2>
            <RatingLabel avg={s.avg} count={s.count} />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2"><Label>Ism-familiya</Label><Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Viloyat</Label>
              <Select value={region} onValueChange={(v) => { setRegion(v); setDistrict(""); }}>
                <SelectTrigger><SelectValue placeholder="Tanlang" /></SelectTrigger>
                <SelectContent>{Object.keys(REGIONS).map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label>Tuman</Label>
              <Select value={district} onValueChange={setDistrict} disabled={!region}>
                <SelectTrigger><SelectValue placeholder="Tanlang" /></SelectTrigger>
                <SelectContent>{(REGIONS[region] ?? []).map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Telefon raqam login sifatida ishlatiladi va o‘zgartirilmaydi.</p>
          <Button className="mt-4" disabled={!infoChanged} onClick={saveInfo}>Saqlash</Button>
        </section>

        <section className="rounded-2xl border bg-card p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><KeyRound className="h-5 w-5 text-primary" />Parolni o‘zgartirish</h2>
          <form className="mt-4 max-w-sm space-y-4" onSubmit={(e) => { e.preventDefault(); if (pwOk) savePw(); }}>
            {/* hidden username helps password managers pair the new password with the right account */}
            <input type="text" name="username" autoComplete="username" value={p.phone} readOnly hidden />
            <div className="space-y-1.5"><Label htmlFor="cur">Joriy parol</Label><PasswordInput id="cur" value={cur} onChange={setCur} autoComplete="current-password" /></div>
            <div className="space-y-1.5"><Label htmlFor="new">Yangi parol</Label><PasswordInput id="new" value={next} onChange={setNext} autoComplete="new-password" /></div>
            <PasswordRules value={next} phone={p.phone} />
            <div className="space-y-1.5"><Label htmlFor="new2">Yangi parolni takrorlang</Label><PasswordInput id="new2" value={next2} onChange={setNext2} autoComplete="new-password" /></div>
            {next2 && next !== next2 && <p className="text-xs text-destructive">Parollar mos kelmadi</p>}
            <Button type="submit" disabled={!pwOk || busy}>{busy && <Loader2 className="animate-spin" />}Parolni yangilash</Button>
          </form>
        </section>

        {p.role === "admin" && !p.must_change_pw && <FaqManager prefill={prefill} />}

        <section id="bildirishnoma" className="scroll-mt-20 rounded-2xl border bg-card p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Bell className="h-5 w-5 text-primary" />Bildirishnomalar</h2>
          <p className="mt-1 text-sm text-muted-foreground">Yangi zayavka joylanganda, ishingiz qabul qilinganda va chatda xabar kelganda.</p>
          <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-muted p-4">
            <div className="text-sm">
              <b>Push xabarlar (shu qurilmada)</b>
              <p className="text-xs text-muted-foreground">
                {push === "denied" ? "Brauzer bildirishnomalarni bloklagan — sayt sozlamalaridan ruxsat bering."
                  : push === "unsupported" ? "Bu brauzer push xabarlarni qo‘llab-quvvatlamaydi."
                  : push === "ios-install" ? "iPhone’da avval Safari → Ulashish → “Ekranga qo‘shish” qiling va ilovani belgidan oching."
                  : push === "on" ? "Yoqilgan" : "O‘chirilgan"}
              </p>
            </div>
            {(push === "on" || push === "off") && <Button size="sm" variant={push === "on" ? "secondary" : "default"} onClick={() => togglePush(push !== "on")}>{push === "on" ? "O‘chirish" : "Yoqish"}</Button>}
          </div>
          <div className="mt-4 max-w-sm space-y-1.5">
            <Label>Qaysi yangi ishlar haqida xabar berilsin?</Label>
            <Select value={notify} onValueChange={(v) => setNotify(v as NotifyScope)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="district">Faqat mening tumanim ({district || p.district})</SelectItem>
                <SelectItem value="region">Butun viloyat ({region || p.region})</SelectItem>
                <SelectItem value="off">Yangi ishlar haqida xabar bermang</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Chat va o‘z ishlaringiz bo‘yicha xabarlar har doim keladi. O‘zgarishdan so‘ng “Saqlash”ni bosing.</p>
          </div>
          <Button className="mt-4" disabled={!infoChanged} onClick={saveInfo}>Saqlash</Button>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="text-sm text-muted-foreground">Telegram bot (demo)</p>
            <TelegramButton start={p.code} />
          </div>
        </section>

        <Button variant="ghost" onClick={async () => { await logout(); nav("/"); }}><LogOut /> Chiqish</Button>

        <section className="rounded-2xl border border-destructive/30 bg-card p-6">
          <h2 className="text-lg font-semibold">Hisobni o‘chirish</h2>
          <p className="mt-1 text-sm text-muted-foreground">Ism, telefon, tug‘ilgan sana, Telegram bog‘lanishi, bildirishnomalar va murojaatlaringiz o‘chiriladi, balans yo‘qoladi. Bu amalni qaytarib bo‘lmaydi. <Link to="/maxfiylik" className="underline">Maxfiylik siyosati</Link></p>
          <Button variant="outline" className="mt-4 border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => { setDelPw(""); setDelOpen(true); }}>Hisobni o‘chirish</Button>
        </section>

        <ResponsiveSheet open={delOpen} onOpenChange={(o) => !delBusy && setDelOpen(o)} title="Hisobni o‘chirasizmi?"
          description="Ochiq zayavkalaringiz yopiladi. Boshqa foydalanuvchilar bilan eski chatlar “O‘chirilgan foydalanuvchi” nomi bilan qoladi.">
          <Label htmlFor="delpw">Tasdiqlash uchun parolingizni kiriting</Label>
          <DelPassword id="delpw" value={delPw} onChange={setDelPw} autoComplete="current-password" />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" className="h-12 sm:h-10" disabled={delBusy} onClick={() => setDelOpen(false)}>Bekor qilish</Button>
            <Button variant="destructive" className="h-12 sm:h-10" disabled={delBusy || !delPw} onClick={async () => {
              setDelBusy(true);
              try { await deleteMyAccount(delPw); await logout(); toast.success("Hisobingiz o‘chirildi."); nav("/"); }
              catch (e) { toast.error((e as Error).message); setDelBusy(false); }
            }}>{delBusy && <Loader2 className="animate-spin" />} Ha, o‘chirish</Button>
          </div>
        </ResponsiveSheet>
      </main>
    </div>
  );
}
