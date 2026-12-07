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
const COMMISSION_RATE = 0.01; // platform fee, taken from the worker when the job is accepted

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
  const hash = await sha256Hex(secret);
  const rows = await sql`select secret_hash from mk_accounts where id = ${uid}`;
  if (!rows.length) await sql`insert into mk_accounts (id, secret_hash, name, phone) values (${uid}, ${hash}, ${name}, ${phone}) on conflict (id) do nothing`;
  else if (rows[0].secret_hash !== hash) throw new Fail("unauthorized", 401);
  else await sql`update mk_accounts set name = ${name}, phone = ${phone} where id = ${uid} and (name <> ${name} or phone <> ${phone})`;
  return { uid, name, phone };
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
    return { job: jobOut({ ...row, taken: 0 }, true) };
  },

  async accept(b) {
    const me = await auth(b);
    const jobId = str(b.job_id, 40), loc = coord(b.lat, b.lng);
    return await sql.begin(async (tx) => {
      const [job] = await tx`select * from mk_jobs where id = ${jobId}::uuid for update`;
      if (!job || job.status !== "open") throw new Fail("job_not_found");
      if (job.employer_id === me.uid) throw new Fail("own_job");
      const live = await tx`select worker_id from mk_acceptances where job_id = ${jobId}::uuid and status <> 'cancelled'`;
      if (live.some((r) => r.worker_id === me.uid)) throw new Fail("already_accepted");
      if (live.length >= job.slots) throw new Fail("full");
      // The fee is computed here from the job's pay, so the browser cannot choose it.
      const fee = Math.round(Number(job.pay) * COMMISSION_RATE);
      const [a] = await tx`insert into mk_acceptances (job_id, worker_id, worker_name, worker_phone, worker_lat, worker_lng, fee)
        values (${jobId}::uuid, ${me.uid}, ${me.name}, ${me.phone}, ${loc?.lat ?? null}, ${loc?.lng ?? null}, ${fee}) returning *`;
      return { acceptance: accOut(a), job: jobOut({ ...job, taken: live.length + 1 }, true) };
    });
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
