import { useHead } from "@/lib/head";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AppHeader, NeedLogin, PageLoader } from "@/components/mardikor/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { JOB_TYPES } from "@/lib/mardikor";
import { useSession } from "@/lib/session";
import { pokePush, rpc } from "@/lib/supabase";


export default function NewJob() {
  useHead("Yangi zayavka — Daywork", "Ish turi, to‘lov va kerakli ishchilar sonini kiritib zayavka qoldiring.");
  const nav = useNavigate();
  const { user: p, ready } = useSession();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ type: "", title: "", description: "", pay: "", date: "", slots: "1" });
  if (!ready) return <PageLoader />;
  if (!p) return <NeedLogin text="Zayavka qoldirish uchun tizimga kiring." />;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const valid = f.type && f.title.trim() && Number(f.pay) > 0 && f.date && Number(f.slots) >= 1;

  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const submit = async () => {
    setBusy(true);
    try {
      await rpc("dw_create_job", { p_type: f.type, p_title: f.title, p_description: f.description, p_pay: Number(f.pay), p_date: f.date, p_slots: Number(f.slots) });
      pokePush(); // tell nearby workers right away
      toast.success("Zayavka e’lon qilindi. Hududingizdagi ishchilarga bildirishnoma yuborildi.");
      nav("/mening?tab=employer");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-xl px-4 py-10">
        <h1 className="text-3xl font-bold">Yangi zayavka</h1>
        <p className="mt-1 text-muted-foreground">{p.district}, {p.region}</p>
        <div className="mt-6 space-y-4 rounded-3xl border bg-card p-6">
          <div className="space-y-1.5"><Label>Ish turi</Label>
            <Select value={f.type} onValueChange={(v) => setF({ ...f, type: v })}>
              <SelectTrigger><SelectValue placeholder="Tanlang" /></SelectTrigger>
              <SelectContent>{JOB_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label>Sarlavha</Label><Input value={f.title} onChange={set("title")} placeholder="Masalan: yuk tushirishga 2 kishi" /></div>
          <div className="space-y-1.5"><Label>Tavsif</Label><Textarea value={f.description} onChange={set("description")} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>To‘lov (1 ishchi, so‘m)</Label><Input inputMode="numeric" value={f.pay} onChange={(e) => setF({ ...f, pay: e.target.value.replace(/\D/g, "") })} /></div>
            <div className="space-y-1.5"><Label>Nechta ishchi kerak?</Label><Input type="number" min={1} max={50} value={f.slots} onChange={set("slots")} /></div>
          </div>
          <div className="space-y-1.5"><Label>Ish sanasi</Label><Input type="date" min={today} value={f.date} onChange={set("date")} /></div>
          <p className="text-xs text-muted-foreground">Zayavka joylash bepul. Har bir ishchi qabul qilganda xizmat haqi (2 000 so‘m) ishchining o‘z balansidan yechiladi. Ishchi qabul qilishi bilan u bilan chat ochiladi.</p>
          <Button className="w-full" size="lg" disabled={!valid || busy} onClick={submit}>{busy && <Loader2 className="animate-spin" />}E’lon qilish</Button>
        </div>
      </main>
    </div>
  );
}
