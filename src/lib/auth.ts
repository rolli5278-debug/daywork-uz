// Sign-in, registration and password changes. The checks that matter (lockout, SMS codes, password
// rules, hashing) run on the server in the dw-auth edge function; the rules here only drive the UI.
import { authCall, rpc, sb } from "./supabase";

export const MIN_PW = 8;
export const MAX_PW = 128;
export const MAX_FAILED = 5;
export const LOCK_MINUTES = 15;

const COMMON = ["12345678", "123456789", "1234567890", "password", "parol123", "qwerty123", "11111111", "00000000", "admin123", "daywork1"];

/** Returns the list of rule violations (empty = password is acceptable). Same rules as the server. */
export function passwordIssues(pw: string, phone?: string): string[] {
  const out: string[] = [];
  if (pw.length < MIN_PW) out.push(`Kamida ${MIN_PW} ta belgi`);
  if (pw.length > MAX_PW) out.push(`Ko‘pi bilan ${MAX_PW} ta belgi`);
  if (!/[A-Za-z]/.test(pw)) out.push("Kamida bitta harf");
  if (!/\d/.test(pw)) out.push("Kamida bitta raqam");
  if (COMMON.includes(pw.toLowerCase())) out.push("Juda oddiy parol");
  const digits = phone?.replace(/\D/g, "").slice(-9);
  if (digits && pw.replace(/\D/g, "").includes(digits)) out.push("Telefon raqamingizni parol qilmang");
  return out;
}

/** 0 (very weak) … 4 (strong) — for the strength meter only. */
export function passwordStrength(pw: string): number {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= MIN_PW) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  return passwordIssues(pw).length ? Math.min(s, 1) : Math.max(s, 2);
}

async function signInWith(email: string, password: string) {
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error("Kirishda xatolik. Qaytadan urinib ko‘ring.");
}

/** Phone (9 digits) + password. Throws with a user-facing message. */
export async function login(digits: string, password: string) {
  const { email } = await authCall<{ email: string }>("login", { phone: digits, password });
  await signInWith(email, password);
}

export const sendCode = (digits: string, purpose: "register" | "reset") =>
  authCall<{ ok: boolean; demo: boolean; channel: "telegram" | "sms" | "demo" }>("send_code", { phone: digits, purpose });

/** Returns a short-lived ticket proving the confirmation code was correct. */
export const verifyCode = async (digits: string, purpose: "register" | "reset", code: string) =>
  (await authCall<{ ticket: string }>("verify_code", { phone: digits, purpose, code })).ticket;

export async function register(d: { digits: string; ticket: string; name: string; birth: string; region: string; district: string; password: string }) {
  const { email } = await authCall<{ email: string }>("register", {
    phone: d.digits, ticket: d.ticket, name: d.name, birth: d.birth, region: d.region, district: d.district, password: d.password,
  });
  await signInWith(email, d.password);
}

export async function resetPassword(digits: string, ticket: string, password: string) {
  const { email } = await authCall<{ email: string }>("reset_password", { phone: digits, ticket, password });
  await signInWith(email, password);
}

/** The signed-in user changes their own password; the current password is required. */
export async function changePassword(current: string, next: string) {
  const { email } = await authCall<{ email: string }>("change_password", { current, next });
  await signInWith(email, next);
}

/** Admin: sets a random temporary password that the user must change at next login. */
export const adminResetPassword = async (userId: string) => (await authCall<{ temp: string }>("admin_reset_password", { userId })).temp;

/** Signs out; this device stops receiving the user's push notifications. */
export async function logout() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) await rpc("dw_delete_push_sub", { p_endpoint: sub.endpoint });
  } catch { /* ignore */ }
  await sb.auth.signOut();
}
