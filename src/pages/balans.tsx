import { useHead } from "@/lib/head";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Info, LifeBuoy } from "lucide-react";
import { AppHeader, NeedLogin, PageLoader, Spinner } from "@/components/mardikor/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSession } from "@/lib/session";
import { publicSettings, q, rpc, sb, type PublicSettings } from "@/lib/supabase";
import { DEFAULT_ACCEPT_FEE, fmtDateTime, formatSum, type Tx } from "@/lib/mardikor";

export default function Balance() {
  useHead("Balans va referal — Daywork", "Balansingiz, xizmat haqi tarixi, balansni to‘ldirish va referal bonusi.");
  const { user, ready, refresh } = useSession();
  const [tx, setTx] = useState<Tx[] | null>(null);
  const [cfg, setCfg] = useState<PublicSettings | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const loadTx = () => { if (user) q(sb.from("dw_tx").select("*").eq("user_id", user.id).order("id", { ascending: false }).limit(100)).then((r) => setTx(r as Tx[])).catch(() => setTx([])); };
  useEffect(loadTx, [user?.id, user?.balance]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { publicSettings().then(setCfg).catch(() => {}); }, []);

  if (!ready) return <PageLoader />;
  if (!user) return <NeedLogin text="Balansni ko‘rish uchun tizimga kiring." />;
  const fee = cfg?.accept_fee ?? DEFAULT_ACCEPT_FEE;
  const bonus = cfg?.referral_bonus ?? 5000;

  const applyRef = async () => {
    setBusy(true);
    try {
      const b = await rpc<number>("dw_apply_referral", { p_code: code });
      toast.success(`${formatSum(b)} bonus qo‘shildi`);
      setCode(""); await refresh();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const copy = () => navigator.clipboard?.writeText(user.code).then(() => toast.success("Kod nusxalandi"), () => {});

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        <section className="rounded-2xl border bg-card p-6">
          <p className="text-sm text-muted-foreground">ID: <b>{user.code}</b></p>
          <p className="mt-2 text-4xl font-bold">{formatSum(user.balance)}</p>
          {user.balance < fee
            ? <p className="mt-2 text-sm text-destructive">Ish qabul qilish uchun balansda kamida {formatSum(fee)} bo‘lishi kerak.</p>
            : <p className="mt-2 text-sm text-muted-foreground">Bu mablag‘ taxminan {Math.floor(user.balance / fee)} ta ish qabul qilishga yetadi.</p>}
          <div className="mt-5 flex gap-3 rounded-xl bg-muted p-4 text-sm">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div>
              <b>Xizmat haqi: har bir qabul uchun {formatSum(fee)}.</b> Ishchi zayavkani qabul qilganda balansidan yechiladi.
              Bitta e’londa bir nechta ishchi bo‘lsa, har bir ishchidan alohida yechiladi. Ish beruvchi zayavka joylashi uchun pul to‘lamaydi.
            </div>
          </div>
        </section>

        <section className="rounded-2xl border bg-card p-6">
          <h2 className="text-lg font-semibold">Balansni to‘ldirish</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Click/Payme orqali avtomatik to‘lov hali ulanmagan. Hozircha balans administrator orqali to‘ldiriladi:
            “To‘lov va balans” bo‘limida murojaat yuboring, to‘lov tafsilotlarini administrator javobda yozadi.
          </p>
          <Button asChild className="mt-4"><Link to="/yordam?category=To‘lov va balans#murojaat"><LifeBuoy /> Balansni to‘ldirish uchun murojaat</Link></Button>
        </section>

        <section className="rounded-2xl border bg-card p-6">
          <h2 className="text-lg font-semibold">Referal</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Do‘stingizga kodingizni bering: <b className="text-foreground">{user.code}</b>
            <button onClick={copy} className="ml-1 inline-flex align-middle text-primary" aria-label="Nusxalash"><Copy className="h-4 w-4" /></button>.
            Do‘stingiz kodini kiritsangiz, {formatSum(bonus)} bonus olasiz (bir marta).
          </p>
          <div className="mt-3 flex gap-2">
            <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="MK123456" maxLength={8} disabled={user.referral_used} />
            <Button onClick={applyRef} disabled={user.referral_used || busy || code.trim().length < 8}>{user.referral_used ? "Ishlatilgan" : "Qo‘llash"}</Button>
          </div>
        </section>

        <section className="rounded-2xl border bg-card p-6">
          <h2 className="text-lg font-semibold">Tarix</h2>
          {!tx ? <div className="grid place-items-center py-6"><Spinner /></div> : tx.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Hozircha amallar yo‘q.</p> : (
            <ul className="mt-3 divide-y">
              {tx.map((t) => (
                <li key={t.id} className="flex justify-between gap-3 py-2 text-sm">
                  <span>{t.note}<br /><span className="text-xs text-muted-foreground">{fmtDateTime(t.created_at)}</span></span>
                  <b className={"shrink-0 " + (t.amount < 0 ? "text-destructive" : "text-primary")}>{t.amount > 0 ? "+" : ""}{formatSum(t.amount)}</b>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
