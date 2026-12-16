// Daywork push: delivers pending notifications (dw_notifications.pushed_at is null) to
//  1) browsers / installed web apps that subscribed (Web Push, VAPID keys in dw_settings), and
//  2) the person's Telegram chat when their phone is linked to the bot (works when the Android app is closed).
// Anyone may call it: it only sends what is already queued, so the app pokes it right after an action that
// creates notifications (new job, accept, message...).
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

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });
  try {
    const vapid = await setupVapid();
    const tgToken = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
    const settings = Object.fromEntries((await sql`select key, value from dw_settings where key in ('telegram_notify', 'site_url')`).map((r) => [r.key, r.value]));
    const tgOn = !!tgToken && settings.telegram_notify !== "false";
    if (!vapid && !tgOn) return json({ error: "Push ham, Telegram ham sozlanmagan." }, 503);

    // Claim a batch atomically so two parallel calls never send the same notification twice.
    const batch = await sql`
      update dw_notifications set pushed_at = now()
      where id in (select id from dw_notifications where pushed_at is null and created_at > now() - interval '1 day'
                   order by id limit 300 for update skip locked)
      returning id, user_id, kind, title, body, link`;
    if (!batch.length) return json({ sent: 0 });

    const users = [...new Set(batch.map((n) => n.user_id))];
    let sent = 0, removed = 0, telegram = 0;

    if (vapid) {
      const subs = await sql`select id, user_id, endpoint, p256dh, auth from dw_push_subs where user_id in ${sql(users)}`;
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
    }

    if (tgOn) {
      // phone -> Telegram chat (linked by the bot when the user shared their own contact)
      const chats = await sql`
        select p.id as user_id, t.chat_id from dw_profiles p
        join telegram_links t on regexp_replace(t.phone, '[^0-9]', '', 'g') = regexp_replace(p.phone, '[^0-9]', '', 'g')
        where p.id in ${sql(users)} and not p.blocked`;
      const chatOf = new Map(chats.map((c) => [c.user_id, c.chat_id]));
      const site = (settings.site_url ?? "").replace(/\/$/, "");
      await Promise.all(batch.map(async (n) => {
        const chat = chatOf.get(n.user_id);
        if (!chat) return;
        const text = `<b>${esc(n.title)}</b>` + (n.body ? `\n${esc(n.body)}` : "") + (site && n.link ? `\n\n${site}${n.link}` : "");
        try {
          const r = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
            method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ chat_id: chat, parse_mode: "HTML", text, disable_web_page_preview: true }),
          });
          if (r.ok) telegram++; else if (r.status !== 403) console.error("telegram failed", r.status, await r.text());
        } catch (e) { console.error("telegram error", (e as Error).message); }
      }));
    }
    return json({ notifications: batch.length, sent, removed, telegram });
  } catch (e) {
    console.error("dw-push error", e);
    return json({ error: "Server xatosi." }, 500);
  }
});
