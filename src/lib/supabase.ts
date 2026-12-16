// Supabase connection and small helpers shared by every page.
import { createClient } from "@supabase/supabase-js";

// The publishable key is meant to be public (it only allows what row level security permits).
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "https://udupfvuoozzkcpgmagdl.supabase.co";
export const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_KEY as string | undefined) ?? "sb_publishable_6Pqeg1AnJQ_KoOy94n8d1g_bdVqau95";

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: "daywork-auth" },
  realtime: { params: { eventsPerSecond: 5 } },
});

/** Calls a database function; throws an Error with the server's (Uzbek) message on failure. */
export async function rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(friendly(error.message));
  return data as T;
}

/** Unwraps a query result or throws. */
export async function q<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(friendly(error.message));
  return data as T;
}

function friendly(msg: string) {
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return "Internet aloqasi yo‘q. Qaytadan urinib ko‘ring.";
  if (/JWT|token/i.test(msg)) return "Sessiya tugagan. Qaytadan kiring.";
  return msg;
}

/** Calls the dw-auth edge function (SMS codes, login, passwords). */
export async function authCall<T = Record<string, unknown>>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  let r: Response;
  try {
    r = await fetch(`${SUPABASE_URL}/functions/v1/dw-auth`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ action, ...body }),
    });
  } catch {
    throw new Error("Internet aloqasi yo‘q. Qaytadan urinib ko‘ring.");
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw Object.assign(new Error(j.error ?? "Server xatosi."), { data: j });
  return j as T;
}

/** Deletes (anonymises) the signed-in account. Needs the current password. */
export async function deleteMyAccount(password: string): Promise<void> {
  const { data } = await sb.auth.getSession();
  let r: Response;
  try {
    r = await fetch(`${SUPABASE_URL}/functions/v1/dw-account`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify({ action: "delete_account", password }),
    });
  } catch { throw new Error("Internet aloqasi yo‘q. Qaytadan urinib ko‘ring."); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error ?? "Server xatosi.");
}

/** Asks the server to deliver queued push notifications now (fire-and-forget). */
export function pokePush() {
  fetch(`${SUPABASE_URL}/functions/v1/dw-push`, { method: "POST", headers: { apikey: SUPABASE_KEY }, keepalive: true }).catch(() => {});
}

export type PublicSettings = { accept_fee: number; referral_bonus: number; max_open_jobs: number; vapid_public: string | null; sms_demo: boolean };
let settingsCache: Promise<PublicSettings> | null = null;
export const publicSettings = () => (settingsCache ??= rpc<PublicSettings>("dw_public_settings").catch((e) => { settingsCache = null; throw e; }));

/** Public (phone-free) info about people, keyed by id. */
export type Person = { id: string; code: string; name: string; region: string; district: string; role: "user" | "admin"; admin_title: string | null; completed: number; blocked: boolean; created_at: string };
export async function people(ids: string[]): Promise<Record<string, Person>> {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return {};
  const rows = await q(sb.from("dw_people").select("*").in("id", uniq));
  return Object.fromEntries((rows as Person[]).map((p) => [p.id, p]));
}
