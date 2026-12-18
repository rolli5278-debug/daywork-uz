import { useHead } from "@/lib/head";
import { askFace } from "@/components/mardikor/FaceGate";
import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppHeader } from "@/components/mardikor/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { JOB_TYPES, store, type GeoPoint, type Profile } from "@/lib/mardikor";
import { market } from "@/lib/market";
import { Loader2 } from "lucide-react";
import { LocationPicker } from "@/components/mardikor/Map";


export default function NewJob() {
  useHead("Yangi zayavka — Daywork", "Ish turi, to‘lov va kerakli ishchilar sonini kiritib zayavka qoldiring.");
  const nav = useNavigate();
  const [p, setP] = useState<Profile | null>(null);
  const [f, setF] = useState({ type: "", title: "", description: "", pay: "", date: "", slots: "1" });
  const [where, setWhere] = useState<GeoPoint | undefined>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { const x = store.profile(); if (!x) nav("/kirish"); else { setP(x); setWhere(x.location); } }, [nav]);
  if (!p) return null;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const valid = f.type && f.title.trim() && Number(f.pay) > 0 && f.date && Number(f.slots) >= 1 && !!where;

  const submit = async () => {
    if (!where) return;
    const face = await askFace("E’lon joylashdan oldin yuzingizni tasdiqlang.");
    if (!face) { toast.error("E’lon joylash uchun yuzni tasdiqlash kerak."); return; }
    setBusy(true);
    try {
      await market.postJob({ type: f.type, title: f.title.trim(), description: f.description.trim(), pay: Number(f.pay), date: f.date,
        region: p.region, district: p.district, slots: Number(f.slots), location: where }, face);
      toast.success("Zayavka e’lon qilindi. Endi uni hamma ishchilar ko‘radi.");
      nav("/mening");
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setBusy(false); }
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
            <div className="space-y-1.5"><Label>Nechta ishchi kerak?</Label><Input type="number" min={1} value={f.slots} onChange={set("slots")} /></div>
          </div>
          <div className="space-y-1.5"><Label>Ish sanasi</Label><Input type="date" value={f.date} onChange={set("date")} /></div>
          <div className="space-y-1.5"><Label>Ish joyi</Label>
            <LocationPicker value={where} onChange={setWhere} region={p.region} hint="Ish qayerda bo‘lishini belgilang. Aniq joy faqat ishchi qabul qilgandan keyin ko‘rinadi." />
          </div>
          <Button className="w-full" size="lg" disabled={!valid || busy} onClick={submit}>{busy && <Loader2 className="animate-spin" />} E’lon qilish</Button>
        </div>
      </main>
    </div>
  );
}
