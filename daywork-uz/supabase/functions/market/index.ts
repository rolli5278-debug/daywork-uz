import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.4";

// Shared marketplace backend: jobs, acceptances (with the 10-minute cancel window enforced
// here, not in the browser) and live locations. Tables have RLS on with no policies, so the
// browser can only reach them through this function.
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3 });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
};
const CANCEL_WINDOW_MIN = 10;
const MAX_OPEN_JOBS = 5;
const LIVE_FRESH_MIN = 30; // live points older than this are not shown
const DEFAULT_FEE = 2000; // so'm per accepted job, taken from the worker (dw_settings.accept_fee overrides)
const TG_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";

class Fail extends Error { constructor(public code: string, public status = 400) { super(code); } }

async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const coord = (lat: unknown, lng: unknown) => {
  const a = num(lat), b = num(lng);
  return a !== null && b !== null && Math.abs(a) <= 90 && Math.abs(b) <= 180 ? { lat: a, lng: b } : null;
};

/** Device-bound identity: first call with a user id claims it with the device secret. */
async function auth(body: Record<string, unknown>) {
  const uid = str(body.uid, 40), secret = str(body.secret, 200);
  if (!/^[A-Za-z0-9_-]{4,40}$/.test(uid) || secret.length < 20) throw new Fail("unauthorized", 401);
  const name = str((body.profile as Record<string, unknown>)?.name, 60) || "Foydalanuvchi";
  const phone = str((body.profile as Record<string, unknown>)?.phone, 30);
  const region = str((body.profile as Record<string, unknown>)?.region, 80);
  const district = str((body.profile as Record<string, unknown>)?.district, 80);
  const hash = await sha256Hex(secret);
  const rows = await sql`select secret_hash from mk_accounts where id = ${uid}`;
  if (!rows.length) await sql`insert into mk_accounts (id, secret_hash, name, phone) values (${uid}, ${hash}, ${name}, ${phone}) on conflict (id) do nothing`;
  else if (rows[0].secret_hash !== hash) throw new Fail("unauthorized", 401);
  else await sql`update mk_accounts set name = ${name}, phone = ${phone} where id = ${uid} and (name <> ${name} or phone <> ${phone})`;
  if (region) await sql`update mk_accounts set region = ${region}, district = ${district} where id = ${uid} and (region <> ${region} or district <> ${district})`;
  return { uid, name, phone };
}

/** E'lon joylash / qabul qilishdan oldin qurilmada o'tgan yuz tekshiruvi (rasmsiz) — admin bazasiga oxirgi vaqt sifatida. */
async function recordFace(uid: string, b: Record<string, unknown>, action: string) {
  const at = new Date(str(b.face_at, 40));
  if (isNaN(at.getTime())) return;
  await sql`update mk_kyc set face_passed = true, face_checked_at = ${at.toISOString()},
    face_method = ${(str(b.face_method, 60) + " · " + action).slice(0, 80)}, updated_at = now() where account_id = ${uid}`;
}

const feeNow = async () => {
  const [r] = await sql`select value from dw_settings where key = 'accept_fee'`;
  const n = Math.round(Number(r?.value));
  return n >= 0 && Number.isFinite(n) ? n : DEFAULT_FEE;
};
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const money = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** Queue a notification for one user. Delivery to Telegram happens in deliver(). */
async function notify(userIds: string[], kind: string, title: string, body: string, link: string) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  await sql`insert into mk_notifications (user_id, kind, title, body, link)
    select u, ${kind}, ${title}, ${body}, ${link} from unnest(${ids}::text[]) as u`;
}
/** Sends queued notifications to the people's Telegram chats (works while the Android app is closed). */
async function deliver() {
  if (!TG_TOKEN) return;
  const rows = await sql`
    update mk_notifications n set pushed_at = now()
    where n.id in (select id from mk_notifications where pushed_at is null and created_at > now() - interval '1 day' order by id limit 200 for update skip locked)
    returning n.id, n.user_id, n.title, n.body`;
  if (!rows.length) return;
  const chats = await sql`
    select a.id as user_id, t.chat_id from mk_accounts a
    join telegram_links t on regexp_replace(t.phone, '[^0-9]', '', 'g') = regexp_replace(a.phone, '[^0-9]', '', 'g') and length(regexp_replace(a.phone, '[^0-9]', '', 'g')) >= 9
    where a.id = any(${[...new Set(rows.map((r) => r.user_id as string))]})`;
  const chatOf = new Map(chats.map((c) => [c.user_id as string, c.chat_id]));
  await Promise.all(rows.map(async (n) => {
    const chat = chatOf.get(n.user_id as string);
    if (!chat) return;
    try {
      await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chat, parse_mode: "HTML", text: `<b>${esc(String(n.title))}</b>${n.body ? "\n" + esc(String(n.body)) : ""}`, disable_web_page_preview: true }),
      });
    } catch (e) { console.error("telegram error", (e as Error).message); }
  }));
}
const bg = (p: Promise<unknown>) => { try { (globalThis as any).EdgeRuntime?.waitUntil(p.catch((e) => console.error("bg", e))); } catch { /* ignore */ } };

/** The participant check shared by chat actions. */
async function chatAccess(uid: string, accId: string) {
  const [a] = await sql`select a.*, j.employer_id, j.employer_name, j.employer_phone, j.title as job_title from mk_acceptances a join mk_jobs j on j.id = a.job_id where a.id = ${accId}::uuid`;
  if (!a) throw new Fail("not_found");
  const side = a.worker_id === uid ? "worker" : a.employer_id === uid ? "employer" : null;
  if (!side) throw new Fail("forbidden", 403);
  return { a, side: side as "worker" | "employer", otherId: (side === "worker" ? a.employer_id : a.worker_id) as string };
}

const liveOf = async (ids: string[]) => {
  if (!ids.length) return new Map<string, unknown>();
  const rows = await sql`select user_id, lat, lng, accuracy, updated_at from mk_live
    where user_id = any(${ids}) and updated_at > now() - make_interval(mins => ${LIVE_FRESH_MIN})`;
  return new Map(rows.map((r) => [r.user_id, { lat: r.lat, lng: r.lng, accuracy: r.accuracy, at: r.updated_at }]));
};

const jobOut = (j: Record<string, unknown>, full: boolean) => ({
  id: j.id, type: j.type, title: j.title, description: j.description, pay: j.pay,
  date: j.work_date instanceof Date ? (j.work_date as Date).toISOString().slice(0, 10) : String(j.work_date),
  region: j.region, district: j.district, slots: j.slots, taken: Number(j.taken ?? 0),
  employer: j.employer_name, employerId: j.employer_id, createdAt: new Date(j.created_at as string).getTime(),
  status: j.status,
  // Exact place and phone only for people involved in the job.
  ...(full ? { employerPhone: j.employer_phone, location: j.lat != null ? { lat: j.lat, lng: j.lng } : undefined } : {}),
});
const accOut = (a: Record<string, unknown>) => ({
  id: a.id, jobId: a.job_id, workerId: a.worker_id, workerName: a.worker_name, workerPhone: a.worker_phone,
  workerLocation: a.worker_lat != null ? { lat: a.worker_lat, lng: a.worker_lng } : undefined,
  status: a.status, employerDone: a.employer_done, workerDone: a.worker_done,
  fee: a.fee ?? 0, feeRefunded: !!a.fee_refunded,
  cancelledBy: a.cancelled_by ?? undefined, cancelledAt: a.cancelled_at ? new Date(a.cancelled_at as string).getTime() : undefined,
  at: new Date(a.created_at as string).getTime(),
});

const actions: Record<string, (b: Record<string, unknown>) => Promise<unknown>> = {
  async feed(b) {
    const region = str(b.region, 80) || null;
    const rows = await sql`
      select j.*, (select count(*) from mk_acceptances a where a.job_id = j.id and a.status <> 'cancelled') as taken
      from mk_jobs j
      where j.status = 'open' and (${region}::text is null or j.region = ${region})
      order by j.created_at desc limit 200`;
    return { jobs: rows.map((r) => jobOut(r, false)).filter((j) => j.taken < (j.slots as number)) };
  },

  async post_job(b) {
    const me = await auth(b);
    await recordFace(me.uid, b, "e'lon");
    const j = (b.job ?? {}) as Record<string, unknown>;
    const pay = Math.round(Number(j.pay)), slots = Math.round(Number(j.slots));
    const date = str(j.date, 10), where = coord(j.lat, j.lng);
    if (!str(j.type, 60) || !str(j.title, 120) || !(pay > 0) || !(slots >= 1 && slots <= 100) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !str(j.region, 80) || !str(j.district, 80))
      throw new Fail("bad_job");
    if (!where) throw new Fail("no_location");
    const [{ n }] = await sql`select count(*)::int as n from mk_jobs where employer_id = ${me.uid} and status = 'open'`;
    if (n >= MAX_OPEN_JOBS) throw new Fail("too_many_jobs");
    const [row] = await sql`insert into mk_jobs (employer_id, employer_name, employer_phone, type, title, description, pay, work_date, region, district, slots, lat, lng)
      values (${me.uid}, ${me.name}, ${me.phone}, ${str(j.type, 60)}, ${str(j.title, 120)}, ${str(j.description, 1000)}, ${pay}, ${date},
              ${str(j.region, 80)}, ${str(j.district, 80)}, ${slots}, ${where.lat}, ${where.lng}) returning *`;
    const near = await sql`select id from mk_accounts where region = ${str(j.region, 80)} and id <> ${me.uid}`;
    await notify(near.map((r) => r.id as string), "new_job", `Yangi ish: ${row.title}`, `${row.district} · ${money(Number(row.pay))} so‘m`, `/zayavkalar?job=${row.id}`);
    bg(deliver());
    return { job: jobOut({ ...row, taken: 0 }, true) };
  },

  async accept(b) {
    const me = await auth(b);
    await recordFace(me.uid, b, "qabul");
    const jobId = str(b.job_id, 40), loc = coord(b.lat, b.lng);
    return await sql.begin(async (tx) => {
      const [job] = await tx`select * from mk_jobs where id = ${jobId}::uuid for update`;
      if (!job || job.status !== "open") throw new Fail("job_not_found");
      if (job.employer_id === me.uid) throw new Fail("own_job");
      const live = await tx`select worker_id from mk_acceptances where job_id = ${jobId}::uuid and status <> 'cancelled'`;
      if (live.some((r) => r.worker_id === me.uid)) throw new Fail("already_accepted");
      if (live.length >= job.slots) throw new Fail("full");
      // The fee is decided here (2000 so'm per accepted worker), so the browser cannot choose it.
      const fee = await feeNow();
      const [a] = await tx`insert into mk_acceptances (job_id, worker_id, worker_name, worker_phone, worker_lat, worker_lng, fee)
        values (${jobId}::uuid, ${me.uid}, ${me.name}, ${me.phone}, ${loc?.lat ?? null}, ${loc?.lng ?? null}, ${fee}) returning *`;
      await tx`insert into mk_messages (acceptance_id, sender_id, body, system) values (${a.id}, null, ${"Ishchi ishni qabul qildi. Endi shu yerda gaplashib olishingiz mumkin."}, true)`;
      await tx`insert into mk_notifications (user_id, kind, title, body, link) values (${job.employer_id}, 'accepted', ${me.name + " ishingizni qabul qildi"}, ${String(job.title)}, ${"/chat/" + a.id})`;
      return { acceptance: accOut(a), job: jobOut({ ...job, taken: live.length + 1 }, true) };
    }).then(async (r) => { bg(deliver()); return r; });
  },

  async mine(b) {
    const me = await auth(b);
    const taken = await sql`
      select a.*, row_to_json(j.*) as job,
        (select count(*) from mk_acceptances x where x.job_id = j.id and x.status <> 'cancelled') as taken
      from mk_acceptances a join mk_jobs j on j.id = a.job_id
      where a.worker_id = ${me.uid} order by a.created_at desc limit 100`;
    const posted = await sql`
      select j.*, (select count(*) from mk_acceptances x where x.job_id = j.id and x.status <> 'cancelled') as taken
      from mk_jobs j where j.employer_id = ${me.uid} order by j.created_at desc limit 100`;
    const accs = posted.length
      ? await sql`select * from mk_acceptances where job_id = any(${posted.map((j) => j.id)}::uuid[]) order by created_at`
      : [];
    // Live location of the other side, only while the acceptance is active.
    const others = [
      ...taken.filter((a) => a.status === "active").map((a) => a.job.employer_id as string),
      ...accs.filter((a) => a.status === "active").map((a) => a.worker_id as string),
    ];
    const live = await liveOf([...new Set(others)]);
    const [{ now }] = await sql`select now()`;
    const [mine] = await sql`select lat, lng, updated_at from mk_live where user_id = ${me.uid}`;
    return {
      serverNow: new Date(now).getTime(),
      myLive: mine ? { lat: mine.lat, lng: mine.lng, at: mine.updated_at } : null,
      taken: taken.map((a) => ({
        ...accOut(a),
        job: jobOut({ ...a.job, taken: a.taken }, a.status !== "cancelled"),
        otherLive: a.status === "active" ? live.get(a.job.employer_id) ?? null : null,
      })),
      posted: posted.map((j) => ({
        ...jobOut(j, true),
        acceptances: accs.filter((a) => a.job_id === j.id).map((a) => ({
          ...accOut(a),
          ...(a.status === "cancelled" ? { workerPhone: "" } : {}),
          otherLive: a.status === "active" ? live.get(a.worker_id) ?? null : null,
        })),
      })),
    };
  },

  async cancel(b) {
    const me = await auth(b);
    const id = str(b.acceptance_id, 40);
    const [a] = await sql`select a.*, j.employer_id from mk_acceptances a join mk_jobs j on j.id = a.job_id where a.id = ${id}::uuid`;
    if (!a) throw new Fail("not_found");
    const by = a.worker_id === me.uid ? "worker" : a.employer_id === me.uid ? "employer" : null;
    if (!by) throw new Fail("forbidden", 403);
    // The fee goes back to the worker only when the EMPLOYER cancels (a worker who cancels
    // has already received the employer's phone number).
    const rows = await sql`update mk_acceptances set status = 'cancelled', cancelled_by = ${by}, cancelled_at = now(),
        fee_refunded = (${by}::text = 'employer' and fee > 0)
      where id = ${id}::uuid and status = 'active' and not employer_done and not worker_done
        and created_at > now() - make_interval(mins => ${CANCEL_WINDOW_MIN}) returning *`;
    if (!rows.length) throw new Fail("cancel_window_over");
    await notify([by === "worker" ? a.employer_id : a.worker_id], "cancelled", "Ish bekor qilindi", `${me.name} ishni bekor qildi`, "/mening");
    bg(deliver());
    return { acceptance: accOut(rows[0]) };
  },

  async confirm(b) {
    const me = await auth(b);
    const id = str(b.acceptance_id, 40);
    const [a] = await sql`select a.*, j.employer_id from mk_acceptances a join mk_jobs j on j.id = a.job_id where a.id = ${id}::uuid`;
    if (!a) throw new Fail("not_found");
    const side = a.worker_id === me.uid ? "worker" : a.employer_id === me.uid ? "employer" : null;
    if (!side) throw new Fail("forbidden", 403);
    if (a.status !== "active") throw new Fail("not_active");
    const [row] = side === "worker"
      ? await sql`update mk_acceptances set worker_done = true, status = case when employer_done then 'done' else status end where id = ${id}::uuid returning *`
      : await sql`update mk_acceptances set employer_done = true, status = case when worker_done then 'done' else status end where id = ${id}::uuid returning *`;
    await notify([side === "worker" ? a.employer_id : a.worker_id], "confirmed", "Ish tasdiqlandi", `${me.name} ishni yakunlangan deb belgiladi`, "/mening");
    bg(deliver());
    return { acceptance: accOut(row) };
  },

  async live(b) {
    const me = await auth(b);
    if (b.stop) { await sql`delete from mk_live where user_id = ${me.uid}`; return { ok: true }; }
    const p = coord(b.lat, b.lng);
    if (!p) throw new Fail("bad_location");
    await sql`insert into mk_live (user_id, lat, lng, accuracy, updated_at) values (${me.uid}, ${p.lat}, ${p.lng}, ${num(b.accuracy)}, now())
      on conflict (user_id) do update set lat = excluded.lat, lng = excluded.lng, accuracy = excluded.accuracy, updated_at = now()`;
    return { ok: true };
  },

  async chats(b) {
    const me = await auth(b);
    const rows = await sql`
      select a.id, a.status, a.worker_id, a.worker_name, j.employer_id, j.employer_name, j.title,
        (select body from mk_messages m where m.acceptance_id = a.id order by id desc limit 1) as last_body,
        (select created_at from mk_messages m where m.acceptance_id = a.id order by id desc limit 1) as last_at,
        (select count(*)::int from mk_messages m where m.acceptance_id = a.id and m.system = false and m.sender_id <> ${me.uid}
           and m.id > coalesce((select last_id from mk_chat_reads r where r.acceptance_id = a.id and r.user_id = ${me.uid}), 0)) as unread
      from mk_acceptances a join mk_jobs j on j.id = a.job_id
      where (a.worker_id = ${me.uid} or j.employer_id = ${me.uid}) and a.status <> 'cancelled'
      order by coalesce((select max(created_at) from mk_messages m where m.acceptance_id = a.id), a.created_at) desc limit 100`;
    const chats = rows.map((r) => ({
      id: r.id, title: r.title, status: r.status, unread: r.unread, lastBody: r.last_body ?? "", lastAt: r.last_at ? new Date(r.last_at as string).getTime() : null,
      role: r.worker_id === me.uid ? "worker" : "employer",
      otherName: r.worker_id === me.uid ? r.employer_name : r.worker_name,
    }));
    return { chats, unread: chats.reduce((s, c) => s + c.unread, 0) };
  },

  async messages(b) {
    const me = await auth(b);
    const accId = str(b.acceptance_id, 40), after = Math.max(0, Math.round(Number(b.after) || 0));
    const { a, side, otherId } = await chatAccess(me.uid, accId);
    const msgs = await sql`select id, sender_id, body, system, created_at from mk_messages where acceptance_id = ${accId}::uuid and id > ${after} order by id limit 200`;
    if (msgs.length) await sql`insert into mk_chat_reads (acceptance_id, user_id, last_id) values (${accId}::uuid, ${me.uid}, ${msgs[msgs.length - 1].id})
      on conflict (acceptance_id, user_id) do update set last_id = greatest(mk_chat_reads.last_id, excluded.last_id)`;
    // Mark chat notifications for this thread as read.
    await sql`update mk_notifications set read_at = now() where user_id = ${me.uid} and read_at is null and link = ${"/chat/" + accId}`;
    const [other] = await sql`select name from mk_accounts where id = ${otherId}`;
    return {
      me: me.uid, role: side, status: a.status, jobTitle: a.job_title,
      other: { id: otherId, name: other?.name ?? "Foydalanuvchi", phone: a.status === "cancelled" ? "" : side === "worker" ? a.employer_phone : a.worker_phone },
      messages: msgs.map((m) => ({ id: Number(m.id), mine: m.sender_id === me.uid, system: m.system, body: m.body, at: new Date(m.created_at as string).getTime() })),
    };
  },

  async send_message(b) {
    const me = await auth(b);
    const accId = str(b.acceptance_id, 40), text = str(b.text, 2000);
    if (!text) throw new Fail("empty");
    const { a, otherId } = await chatAccess(me.uid, accId);
    if (a.status === "cancelled") throw new Fail("not_active");
    const [m] = await sql`insert into mk_messages (acceptance_id, sender_id, body) values (${accId}::uuid, ${me.uid}, ${text}) returning id, created_at`;
    await sql`insert into mk_chat_reads (acceptance_id, user_id, last_id) values (${accId}::uuid, ${me.uid}, ${m.id})
      on conflict (acceptance_id, user_id) do update set last_id = greatest(mk_chat_reads.last_id, excluded.last_id)`;
    await notify([otherId], "message", `${me.name} (${a.job_title})`, text.slice(0, 140), "/chat/" + accId);
    bg(deliver());
    return { message: { id: Number(m.id), mine: true, system: false, body: text, at: new Date(m.created_at as string).getTime() } };
  },

  async notifications(b) {
    const me = await auth(b);
    const rows = await sql`select id, kind, title, body, link, created_at, read_at from mk_notifications where user_id = ${me.uid} order by id desc limit 50`;
    const [{ n }] = await sql`select count(*)::int as n from mk_notifications where user_id = ${me.uid} and read_at is null`;
    return {
      unread: n,
      items: rows.map((r) => ({ id: Number(r.id), kind: r.kind, title: r.title, body: r.body, link: r.link, at: new Date(r.created_at as string).getTime(), read: !!r.read_at })),
    };
  },

  async mark_read(b) {
    const me = await auth(b);
    await sql`update mk_notifications set read_at = now() where user_id = ${me.uid} and read_at is null`;
    return { ok: true };
  },

  /** Ro'yxatdan o'tishdagi oferta roziligi va shaxsga doir ma'lumotlar (admin bazasi). */
  async kyc_submit(b) {
    const me = await auth(b);
    const k = (b.kyc ?? {}) as Record<string, unknown>;
    const fullName = str(k.full_name, 80), offerVersion = str(k.offer_version, 20);
    const accepted = new Date(str(k.offer_accepted_at, 40));
    const birth = str(k.birth_date, 10);
    if (fullName.length < 3 || !offerVersion || isNaN(accepted.getTime())) throw new Fail("bad_kyc");
    const birthDate = /^\d{4}-\d{2}-\d{2}$/.test(birth) ? birth : null;
    await sql`insert into mk_kyc (account_id, full_name, phone, email, birth_date, region, district, offer_version, offer_accepted_at, platform, user_agent)
      values (${me.uid}, ${fullName}, ${str(k.phone, 30)}, ${str(k.email, 120)}, ${birthDate}, ${str(k.region, 80)}, ${str(k.district, 80)},
        ${offerVersion}, ${accepted.toISOString()}, ${str(k.platform, 20)}, ${str(k.user_agent, 300)})
      on conflict (account_id) do update set full_name = excluded.full_name, phone = excluded.phone, email = excluded.email,
        birth_date = excluded.birth_date, region = excluded.region, district = excluded.district, offer_version = excluded.offer_version,
        offer_accepted_at = excluded.offer_accepted_at, platform = excluded.platform, user_agent = excluded.user_agent, updated_at = now()`;
    return { saved: true };
  },

  async close_job(b) {
    const me = await auth(b);
    const rows = await sql`update mk_jobs set status = 'closed' where id = ${str(b.job_id, 40)}::uuid and employer_id = ${me.uid} returning id`;
    if (!rows.length) throw new Fail("not_found");
    return { ok: true };
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });
  try {
    const body = await req.json();
    const fn = actions[String(body?.action)];
    if (!fn) return json({ ok: false, error: "unknown_action" }, 400);
    return json({ ok: true, ...(await fn(body) as object) });
  } catch (e) {
    if (e instanceof Fail) return json({ ok: false, error: e.code }, e.status);
    // invalid uuid etc.
    if ((e as { code?: string })?.code === "22P02") return json({ ok: false, error: "not_found" }, 400);
    console.error("market error", e);
    return json({ ok: false, error: "server_error" }, 500);
  }
});
