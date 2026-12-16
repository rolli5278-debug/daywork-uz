// Daywork web push: delivers pending notifications (dw_notifications.pushed_at is null) to the
// browsers / installed apps that subscribed. Anyone may call it: it only sends what is already queued,
// so the app pokes it right after an action that creates notifications (new job, accept, message...).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.4";
import webpush from "npm:web-push@3.6.7";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2 });
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};

let vapidReady = false;
async function setupVapid() {
  if (vapidReady) return true;
  const rows = await sql`select key, value from dw_settings where key in ('vapid_public', 'vapid_private', 'vapid_subject')`;
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  if (!s.vapid_public || !s.vapid_private) return false;
  webpush.setVapidDetails(s.vapid_subject ?? "mailto:admin@daywork.app", s.vapid_public, s.vapid_private);
  vapidReady = true;
  return true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });
  try {
    if (!(await setupVapid())) return json({ error: "VAPID kalitlari sozlanmagan." }, 503);
    // Claim a batch atomically so two parallel calls never send the same notification twice.
    const batch = await sql`
      update dw_notifications set pushed_at = now()
      where id in (select id from dw_notifications where pushed_at is null and created_at > now() - interval '1 day'
                   order by id limit 300 for update skip locked)
      returning id, user_id, kind, title, body, link`;
    if (!batch.length) return json({ sent: 0 });

    const users = [...new Set(batch.map((n) => n.user_id))];
    const subs = await sql`select id, user_id, endpoint, p256dh, auth from dw_push_subs where user_id in ${sql(users)}`;
    let sent = 0, removed = 0;
    await Promise.all(batch.flatMap((n) => subs.filter((s) => s.user_id === n.user_id).map(async (s) => {
      const payload = JSON.stringify({ title: n.title, body: n.body, link: n.link, tag: n.kind === "message" ? n.link : `n${n.id}` });
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "high" });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) { await sql`delete from dw_push_subs where id = ${s.id}`; removed++; }
        else console.error("push failed", code, (e as Error).message);
      }
    })));
    return json({ notifications: batch.length, sent, removed });
  } catch (e) {
    console.error("dw-push error", e);
    return json({ error: "Server xatosi." }, 500);
  }
});
