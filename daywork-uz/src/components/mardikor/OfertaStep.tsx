import { useRef, useState } from "react";
import { AlertTriangle, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { OFFER_DATE, OFFER_INTRO, OFFER_SECTIONS, OFFER_VERSION, OFFER_WARNING, OFFER_WARNING_TITLE } from "@/lib/oferta";

/** Ommaviy oferta: oxirigacha o'qilgandan keyingina rozilik belgisi ochiladi. */
export function OfertaStep({ onAccept }: { onAccept: (acceptedAt: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [readAll, setReadAll] = useState(false);
  const [agree, setAgree] = useState(false);

  const onScroll = () => {
    const el = box.current;
    if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 24) setReadAll(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <FileText className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Ommaviy oferta</h1>
      </div>
      <p className="text-xs text-muted-foreground">
        Tahrir {OFFER_VERSION} · {OFFER_DATE}. Davom etish uchun matnni oxirigacha o‘qing.
      </p>
      <div
        ref={box}
        onScroll={onScroll}
        className="max-h-[52vh] space-y-4 overflow-y-auto rounded-2xl border bg-muted/40 p-4 text-[13px] leading-relaxed"
      >
        <p>{OFFER_INTRO}</p>
        {OFFER_SECTIONS.map((s) => (
          <section key={s.title} className="space-y-1.5">
            <h2 className="font-semibold">{s.title}</h2>
            {s.items.map((t, i) => (
              <p key={i}>
                <span className="text-muted-foreground">{s.title.split(".")[0]}.{i + 1}. </span>
                {t}
              </p>
            ))}
          </section>
        ))}
        <section className="space-y-2 rounded-xl border-2 border-destructive/40 bg-destructive/10 p-3">
          <h2 className="flex items-center gap-2 font-bold text-destructive">
            <AlertTriangle className="h-4 w-4" /> {OFFER_WARNING_TITLE}
          </h2>
          {OFFER_WARNING.map((t, i) => (
            <p key={i} className={i === OFFER_WARNING.length - 1 ? "font-semibold" : undefined}>
              {t}
            </p>
          ))}
        </section>
      </div>
      <label className={`flex items-start gap-3 text-sm ${readAll ? "" : "opacity-50"}`}>
        <Checkbox checked={agree} disabled={!readAll} onCheckedChange={(v) => setAgree(!!v)} />
        Ofertani o‘qidim va to‘liq qabul qilaman. Shaxsga doir ma’lumotlarimga ishlov berilishiga roziman.
      </label>
      <Button className="w-full" size="lg" disabled={!readAll || !agree} onClick={() => onAccept(new Date().toISOString())}>
        Qabul qilaman
      </Button>
      {!readAll && <p className="text-center text-xs text-muted-foreground">Matnni pastgacha aylantiring ↓</p>}
    </div>
  );
}
