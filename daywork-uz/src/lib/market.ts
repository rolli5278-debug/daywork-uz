// Client for the shared marketplace backend (Supabase Edge Function "market").
// Jobs, acceptances and live locations live on the server, so an employer and a worker on
// different phones see each other. Accounts are still per device (localStorage): each device
// proves who it is with a random secret it generated the first time it talked to the server.
import { useEffect, useRef, useState } from "react";
import { store, type GeoPoint, type Job } from "@/lib/mardikor";

const URL = "https://udupfvuoozzkcpgmagdl.supabase.co/functions/v1/market";

export type LivePoint = GeoPoint & { accuracy?: number; at: string };
export type MJob = Job & { status: "open" | "closed" };
export type MAcceptance = {
  id: string; jobId: string; workerId: string; workerName: string; workerPhone: string;
  workerLocation?: GeoPoint; status: "active" | "done" | "cancelled";
  employerDone: boolean; workerDone: boolean; cancelledBy?: "employer" | "worker"; cancelledAt?: number; at: number;
  /** The other side's live location (only while the job is active and they share it). */
  otherLive: LivePoint | null;
};
export type TakenItem = MAcceptance & { job: MJob };
export type PostedItem = MJob & { acceptances: MAcceptance[] };
export type Mine = { serverNow: number; myLive: LivePoint | null; taken: TakenItem[]; posted: PostedItem[] };

const ERRORS: Record<string, string> = {
  unauthorized: "Bu hisob boshqa qurilmaga bog‘langan. Ro‘yxatdan o‘tgan telefoningizdan foydalaning.",
  job_not_found: "Zayavka topilmadi yoki yopilgan.",
  own_job: "O‘z zayavkangizni qabul qila olmaysiz.",
  already_accepted: "Siz bu zayavkani allaqachon qabul qilgansiz.",
  full: "Barcha o‘rinlar band.",
  too_many_jobs: "Bir vaqtda 5 tadan ortiq faol zayavka bo‘lmaydi.",
  bad_job: "Zayavka ma’lumotlari to‘liq emas.",
  no_location: "Ish joyini xaritada belgilang.",
  cancel_window_over: "10 daqiqa o‘tib ketdi, endi bekor qilib bo‘lmaydi.",
  not_active: "Bu ish allaqachon yakunlangan yoki bekor qilingan.",
  forbidden: "Bu amalga ruxsat yo‘q.",
  not_found: "Topilmadi.",
  network_error: "Internet aloqasini tekshiring.",
};
export class MarketError extends Error {
  constructor(public code: string) { super(ERRORS[code] ?? "Xatolik yuz berdi. Qayta urinib ko‘ring."); }
}

function deviceSecret(uid: string): string {
  const key = "mk_dev_secret_" + uid;
  let s = localStorage.getItem(key);
  if (!s) {
    s = Array.from(crypto.getRandomValues(new Uint8Array(32))).map((b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(key, s);
  }
  return s;
}

function authFields() {
  const p = store.profile();
  if (!p) throw new MarketError("unauthorized");
  // Email-only accounts have no phone, so the email is their contact.
  return { uid: p.id, secret: deviceSecret(p.id), profile: { name: p.name, phone: p.phone || p.email || "" } };
}

async function call<T>(action: string, extra: Record<string, unknown> = {}, withAuth = true): Promise<T> {
  let res: Response;
  try {
    res = await fetch(URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, ...(withAuth ? authFields() : {}), ...extra }),
    });
  } catch {
    throw new MarketError("network_error");
  }
  const data = await res.json().catch(() => ({ ok: false, error: "server_error" }));
  if (!data.ok) throw new MarketError(data.error ?? "server_error");
  return data as T;
}

export const market = {
  feed: (region?: string) => call<{ jobs: MJob[] }>("feed", { region: region ?? null }, false).then((r) => r.jobs),
  postJob: (j: { type: string; title: string; description: string; pay: number; date: string; region: string; district: string; slots: number; location: GeoPoint }) =>
    call<{ job: MJob }>("post_job", { job: { ...j, lat: j.location.lat, lng: j.location.lng } }).then((r) => r.job),
  accept: (jobId: string, at?: GeoPoint) => call<{ acceptance: MAcceptance; job: MJob }>("accept", { job_id: jobId, lat: at?.lat, lng: at?.lng }),
  mine: () => call<Mine & { ok: true }>("mine"),
  cancel: (id: string) => call<{ acceptance: MAcceptance }>("cancel", { acceptance_id: id }).then((r) => r.acceptance),
  confirm: (id: string) => call<{ acceptance: MAcceptance }>("confirm", { acceptance_id: id }).then((r) => r.acceptance),
  closeJob: (id: string) => call("close_job", { job_id: id }),
  live: (p: GeoPoint & { accuracy?: number }) => call("live", { lat: p.lat, lng: p.lng, accuracy: p.accuracy }),
  stopLive: () => call("live", { stop: true }),
};

const LIVE_KEY = "mk_live_on";
const SEND_EVERY_MS = 15_000;

/**
 * Live location sharing. While on (and the page is open) the phone's GPS position is sent to
 * the server every ~15 seconds; the other side of an active job sees it on their map.
 */
export function useLiveShare() {
  const [on, setOn] = useState(() => { try { return localStorage.getItem(LIVE_KEY) === "1"; } catch { return false; } });
  const [last, setLast] = useState<{ at: number; accuracy?: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastSent = useRef(0);

  useEffect(() => {
    try { localStorage.setItem(LIVE_KEY, on ? "1" : "0"); } catch { /* private mode */ }
    if (!on) return;
    if (!("geolocation" in navigator)) { setError("Bu qurilmada joylashuvni aniqlab bo‘lmaydi."); setOn(false); return; }
    setError(null);
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastSent.current < SEND_EVERY_MS) return;
        lastSent.current = now;
        const p = { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6), accuracy: Math.round(pos.coords.accuracy) };
        market.live(p).then(() => setLast({ at: now, accuracy: p.accuracy })).catch((e) => setError((e as Error).message));
      },
      (err) => {
        setError(err.code === 1 ? "Joylashuvga ruxsat berilmadi. Brauzer sozlamalarida ruxsat bering." : "Joylashuvni aniqlab bo‘lmadi.");
        if (err.code === 1) setOn(false);
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [on]);

  const stop = () => { setOn(false); setLast(null); lastSent.current = 0; market.stopLive().catch(() => {}); };
  return { on, start: () => { lastSent.current = 0; setOn(true); }, stop, last, error };
}

/** "2 daqiqa oldin" style age of a live point. */
export function ago(at: string | number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(at).getTime()) / 1000));
  if (s < 60) return `${s} s oldin`;
  return `${Math.round(s / 60)} daq oldin`;
}
