import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, ScanFace, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

// Yuzni tasdiqlash: telefon kamerasi + qurilmaning o'zida ishlaydigan yuz aniqlash modeli
// (@vladmandic/face-api, tiny modellar ilova ichida). Tasvir hech qayerga yuborilmaydi.
export type FaceResult = { at: string; method: string };

type Phase = "intro" | "loading" | "center" | "turn1" | "turn2" | "front" | "done" | "error" | "timeout";
const TIME_LIMIT_MS = 60_000;
const METHOD = "qurilmada: yuz + bosh burish (face-api tiny 68)";

const PROMPT: Record<Phase, string> = {
  intro: "",
  loading: "Kamera va yuz modeli yuklanmoqda…",
  center: "Yuzingizni oval ichiga joylang va to‘g‘ri qarang",
  turn1: "Boshingizni sekin bir tomonga buring",
  turn2: "Endi boshqa tomonga buring",
  front: "Yana to‘g‘ri qarang",
  done: "Yuz tasdiqlandi",
  error: "",
  timeout: "Vaqt tugadi",
};

type FaceApi = typeof import("@vladmandic/face-api");
let apiPromise: Promise<FaceApi> | null = null;
function loadApi(): Promise<FaceApi> {
  apiPromise ??= (async () => {
    const api = await import("@vladmandic/face-api");
    // tf turlari face-api.d.ts da to'liq emas; funksiyalar paket ichida mavjud.
    const tf = api.tf as unknown as { setBackend(b: string): Promise<boolean>; ready(): Promise<void> };
    try {
      await tf.setBackend("webgl");
    } catch {
      await tf.setBackend("cpu");
    }
    await tf.ready();
    const base = import.meta.env.BASE_URL + "models/face";
    await api.nets.tinyFaceDetector.loadFromUri(base);
    await api.nets.faceLandmark68TinyNet.loadFromUri(base);
    return api;
  })().catch((e) => {
    apiPromise = null;
    throw e;
  });
  return apiPromise;
}

export function FaceCheck({ onPassed }: { onPassed: (r: FaceResult) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | null>(null);
  const [phase, setPhase] = useState<Phase>("intro");
  const [hint, setHint] = useState("");
  const [error, setError] = useState("");

  const stop = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const start = async () => {
    setError("");
    setHint("");
    setPhase("loading");
    let api: FaceApi;
    try {
      const [a, s] = await Promise.all([
        loadApi(),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }),
      ]);
      api = a;
      stream.current = s;
    } catch (e) {
      stop();
      const name = (e as { name?: string })?.name;
      setError(
        name === "NotAllowedError"
          ? "Kameraga ruxsat berilmadi. Telefon sozlamalarida Daywork ilovasiga kamera ruxsatini yoqing va qayta urinib ko‘ring."
          : name === "NotFoundError"
            ? "Qurilmada old kamera topilmadi."
            : "Kamera yoki yuz modeli ishga tushmadi. Qayta urinib ko‘ring.",
      );
      setPhase("error");
      return;
    }
    const v = video.current!;
    v.srcObject = stream.current;
    await v.play().catch(() => undefined);

    const started = Date.now();
    let p: Phase = "center";
    let firstSide = 0;
    let good = 0;
    setPhase(p);
    const opts = new api.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 });

    const tick = async () => {
      if (!stream.current) return;
      if (Date.now() - started > TIME_LIMIT_MS) {
        stop();
        setPhase("timeout");
        return;
      }
      try {
        const faces = await api.detectAllFaces(v, opts).withFaceLandmarks(true);
        if (faces.length === 0) setHint("Yuz ko‘rinmayapti — yorug‘roq joyga o‘ting");
        else if (faces.length > 1) setHint("Kadrda faqat siz bo‘lishingiz kerak");
        else {
          const f = faces[0];
          const w = v.videoWidth || 640;
          const pts = f.landmarks.positions;
          // Burun uchining jag' chizig'idagi o'rni (bosh qiyshayishiga bog'liq emas): 0.5 ≈ to'g'ri qarash.
          const ax = pts[16].x - pts[0].x, ay = pts[16].y - pts[0].y;
          const r = ((pts[30].x - pts[0].x) * ax + (pts[30].y - pts[0].y) * ay) / Math.max(1, ax * ax + ay * ay);
          const side = r < 0.36 ? -1 : r > 0.64 ? 1 : 0;
          const frontal = r > 0.42 && r < 0.58;
          if (f.detection.box.width / w < 0.22) setHint("Telefonni yaqinroq tuting");
          else {
            setHint("");
            if (p === "center" || p === "front") {
              good = frontal ? good + 1 : 0;
              if (good >= 3) {
                if (p === "front") {
                  stop();
                  setPhase("done");
                  onPassed({ at: new Date().toISOString(), method: METHOD });
                  return;
                }
                p = "turn1";
                good = 0;
                setPhase(p);
              }
            } else if (p === "turn1" && side !== 0) {
              firstSide = side;
              p = "turn2";
              setPhase(p);
            } else if (p === "turn2" && side === -firstSide) {
              p = "front";
              setPhase(p);
            }
          }
        }
      } catch {
        /* kadr hali tayyor emas */
      }
      timer.current = window.setTimeout(tick, 120);
    };
    tick();
  };

  const steps: Phase[] = ["center", "turn1", "turn2", "front"];
  const stepIdx = phase === "done" ? steps.length : steps.indexOf(phase);
  const live = steps.includes(phase) || phase === "loading";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <ScanFace className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Yuzni tasdiqlash</h1>
      </div>

      {phase === "intro" && (
        <>
          <p className="text-sm text-muted-foreground">
            Soxta va birovning nomidan ochilgan hisoblarning oldini olish uchun yuzingiz tekshiriladi. Old kamera ochiladi, siz boshingizni ikki tomonga
            burasiz — 10–20 soniya.
          </p>
          <div className="flex items-start gap-2 rounded-xl bg-muted p-3 text-xs">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            Tekshiruv telefoningizning o‘zida bajariladi. Yuz rasmi serverga yuborilmaydi va saqlanmaydi — faqat «tekshiruvdan o‘tdi» degan natija yoziladi.
          </div>
          <Button className="w-full" size="lg" onClick={start}>
            Kamerani yoqish
          </Button>
        </>
      )}

      <div className={live || phase === "done" ? "space-y-3" : "hidden"}>
        <div className="relative mx-auto aspect-[3/4] w-full max-w-xs overflow-hidden rounded-3xl bg-black">
          <video ref={video} playsInline muted className="h-full w-full -scale-x-100 object-cover" />
          <div
            className={`pointer-events-none absolute inset-[12%_14%] rounded-[50%] border-4 transition-colors ${
              phase === "done" ? "border-green-500" : "border-white/80"
            }`}
          />
          {phase === "loading" && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60">
              <Loader2 className="h-8 w-8 animate-spin text-white" />
            </div>
          )}
          {phase === "done" && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50">
              <CheckCircle2 className="h-16 w-16 text-green-400" />
            </div>
          )}
        </div>
        <div className="flex justify-center gap-1.5">
          {steps.map((s, i) => (
            <span key={s} className={`h-1.5 w-8 rounded-full ${i < stepIdx ? "bg-primary" : i === stepIdx ? "bg-primary/50" : "bg-muted"}`} />
          ))}
        </div>
        <p className="text-center text-base font-semibold">{PROMPT[phase]}</p>
        {hint && <p className="text-center text-sm text-amber-600">{hint}</p>}
      </div>

      {(phase === "error" || phase === "timeout") && (
        <div className="space-y-3">
          <p className="text-sm text-destructive">
            {phase === "timeout" ? "Tekshiruv 60 soniyada yakunlanmadi. Yorug‘ joyda, telefonni yuz ro‘parasida tutib qayta urinib ko‘ring." : error}
          </p>
          <Button className="w-full" size="lg" onClick={start}>
            Qayta urinish
          </Button>
        </div>
      )}
    </div>
  );
}
