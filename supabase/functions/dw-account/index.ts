// Daywork account deletion (Google Play requires it inside the app).
// Profiles are referenced everywhere with ON DELETE CASCADE, so dropping the auth user would also erase the
// other side's chats, reviews and fee history. Instead the account is ANONYMISED: no name, phone, birth date,
// Telegram link, push subscriptions, notifications or support tickets remain; the login is disabled for good.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.4";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2 });
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};
const GONE = "O‘chirilgan foydalanuvchi";

class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
const fail = (message: string, status = 400): never => { throw new HttpError(status, message); };

async function caller(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) fail("Avval tizimga kiring.", 401);
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${token}` } });
  if (!r.ok) fail("Sessiya tugagan. Qaytadan kiring.", 401);
  const u = await r.json();
  const p = (await sql`select * from dw_profiles where id = ${u.id}`)[0];
  if (!p) fail("Profil topilmadi.", 404);
  return p;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });
  try {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (b.action !== "delete_account") return json({ error: "Noma’lum amal." }, 400);
    const me = await caller(req);
    if (me.role === "admin") fail("Administrator hisobini o‘chirib bo‘lmaydi. Avval adminlikni olib tashlang.", 403);
    const password = String(b.password ?? "");
    const ok = !!password && !!(await sql`select 1 from auth.users where id = ${me.id} and encrypted_password = extensions.crypt(${password}, encrypted_password)`)[0];
    if (!ok) fail("Parol noto‘g‘ri.");

    const digits = String(me.phone ?? "").replace(/\D/g, "");
    await sql.begin(async (tx) => {
      await tx`update dw_jobs set status = 'closed' where employer_id = ${me.id} and status = 'open'`;
      await tx`delete from dw_push_subs where user_id = ${me.id}`;
      await tx`delete from dw_notifications where user_id = ${me.id}`;
      await tx`delete from dw_tickets where user_id = ${me.id}`;
      if (digits.length >= 9) {
        await tx`delete from telegram_links where regexp_replace(phone, '[^0-9]', '', 'g') = ${digits}`;
        await tx`delete from otp_codes where regexp_replace(phone, '[^0-9]', '', 'g') = ${digits}`;
        await tx`delete from dw_otp where regexp_replace(phone, '[^0-9]', '', 'g') = ${digits}`;
      }
      await tx`update dw_profiles set name = ${GONE}, phone = ${"deleted-" + String(me.id).slice(0, 8)}, birth = null,
               blocked = true, balance = 0, notify_scope = 'off' where id = ${me.id}`;
    });
    // Disable the login for good: random password + permanent ban. (The e-mail is a random internal address, not personal data.)
    const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${me.id}`, {
      method: "PUT",
      headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ password: crypto.randomUUID() + crypto.randomUUID(), ban_duration: "876000h" }),
    });
    if (!r.ok) console.error("auth ban failed", r.status, await r.text());
    return json({ ok: true });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error("dw-account error", e);
    return json({ error: "Server xatosi. Birozdan keyin urinib ko‘ring." }, 500);
  }
});
