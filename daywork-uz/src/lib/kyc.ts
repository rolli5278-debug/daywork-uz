// Oferta roziligi + yuz tekshiruvi natijasini admin bazasiga (server: mk_kyc) yuborish.
// Internet bo'lmasa yoki server javob bermasa, telefonda navbatda turadi va keyinroq qayta yuboriladi.
import { call } from "./market";
import { session } from "./mardikor";
import { isNative } from "@/mobile/env";

export type KycPayload = {
  full_name: string;
  phone: string;
  email: string;
  birth_date: string;
  region: string;
  district: string;
  offer_version: string;
  offer_accepted_at: string;
  face_passed: true;
  face_method: string;
  face_checked_at: string;
  platform: string;
  user_agent: string;
};

const key = (uid: string) => "mk_kyc_pending_" + uid;

export function queueKyc(uid: string, p: Omit<KycPayload, "platform" | "user_agent" | "face_passed">) {
  const full: KycPayload = { ...p, face_passed: true, platform: isNative() ? "android" : "web", user_agent: navigator.userAgent.slice(0, 300) };
  try {
    localStorage.setItem(key(uid), JSON.stringify(full));
  } catch {
    /* storage unavailable */
  }
}

/** Kirgan foydalanuvchining navbatdagi ma'lumotini yuboradi. Muvaffaqiyatli bo'lsa navbatdan o'chiradi. */
export async function flushKyc(): Promise<boolean> {
  const uid = session.get();
  if (!uid) return false;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key(uid));
  } catch {
    return false;
  }
  if (!raw) return true;
  try {
    await call("kyc_submit", { kyc: JSON.parse(raw) });
    localStorage.removeItem(key(uid));
    return true;
  } catch {
    return false;
  }
}
