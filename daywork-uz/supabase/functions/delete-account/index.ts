import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.4";

// In-app account deletion (required by Google Play). The caller proves who it is with the same
// device-bound secret the `market` function uses. Personal data is removed or anonymised (the account row is kept only as an anonymous id because of foreign keys);
// open jobs are closed and active acceptances are cancelled (fee refunded when the employer leaves).
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2 });
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
};
const GONE = "O‘chirilgan foydalanuvchi";
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });
  try {
    const b = await req.json();
    const uid = str(b.uid, 40), secret = str(b.secret, 200);
    if (!/^[A-Za-z0-9_-]{4,40}$/.test(uid) || secret.length < 20) return json({ ok: false, error: "unauthorized" }, 401);
    const hash = await sha256Hex(secret);
    const rows = await sql`select secret_hash, phone from mk_accounts where id = ${uid}`;
    if (rows.length && rows[0].secret_hash !== hash) return json({ ok: false, error: "unauthorized" }, 401);
    // the phone as the client knows it (digits only, like telegram_links) — used to forget the Telegram link
    const digits = str((b.profile as Record<string, unknown>)?.phone, 30).replace(/\D/g, "") || String(rows[0]?.phone ?? "").replace(/\D/g, "");
    await sql.begin(async (tx) => {
      await tx`update mk_acceptances set status = 'cancelled', cancelled_by = 'worker', cancelled_at = now()
        where worker_id = ${uid} and status = 'active'`;
      await tx`update mk_acceptances set status = 'cancelled', cancelled_by = 'employer', cancelled_at = now(), fee_refunded = (fee > 0)
        where status = 'active' and job_id in (select id from mk_jobs where employer_id = ${uid})`;
      await tx`update mk_acceptances set worker_name = ${GONE}, worker_phone = '', worker_lat = null, worker_lng = null where worker_id = ${uid}`;
      await tx`update mk_jobs set status = 'closed', employer_name = ${GONE}, employer_phone = '' where employer_id = ${uid}`;
      await tx`delete from mk_live where user_id = ${uid}`;
      await tx`delete from mk_notifications where user_id = ${uid}`;
      await tx`delete from mk_chat_reads where user_id = ${uid}`;
      await tx`delete from mk_kyc where account_id = ${uid}`;
      await tx`update mk_messages set body = 'Xabar o‘chirildi' where sender_id = ${uid}`;
      // jobs/acceptances reference the account row (foreign keys), so it is anonymised rather than dropped:
      // no name, no phone, and a random secret hash so nobody can ever authenticate as it again.
      await tx`update mk_accounts set name = ${GONE}, phone = '', region = '', district = '', secret_hash = ${crypto.randomUUID() + crypto.randomUUID()} where id = ${uid}`;
      if (digits.length >= 9) {
        await tx`delete from telegram_links where regexp_replace(phone, '[^0-9]', '', 'g') = ${digits}`;
        await tx`delete from otp_codes where regexp_replace(phone, '[^0-9]', '', 'g') = ${digits}`;
      }
    });
    return json({ ok: true });
  } catch (e) {
    console.error("delete-account error", e);
    return json({ ok: false, error: "server_error" }, 500);
  }
});
