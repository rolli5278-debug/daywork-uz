// Daywork auth: confirmation codes (Telegram bot or Eskiz.uz SMS), registration, login with lockout, password change/reset.
//
// Accounts are Supabase Auth users. Each one gets a random, private e-mail address that only this
// function knows; the phone number is the public login. The browser therefore cannot try passwords
// against Supabase Auth directly: it first has to pass `login` here, which counts failures and locks
// the account for 15 minutes after 5 wrong passwords.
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
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const CODE_TTL_MIN = 5;
const MAX_CODE_ATTEMPTS = 5;
const DEMO_CODE = "1234";

class HttpError extends Error {
  constructor(public status: number, message: string, public extra: Record<string, unknown> = {}) { super(message); }
}
const fail = (message: string, status = 400, extra: Record<string, unknown> = {}): never => { throw new HttpError(status, message, extra); };

// ---------- helpers ----------
function normalizePhone(raw: unknown): string {
  const d = String(raw ?? "").replace(/\D/g, "");
  const nine = d.length === 12 && d.startsWith("998") ? d.slice(3) : d;
  if (!/^\d{9}$/.test(nine)) fail("Telefon raqam noto‘g‘ri.");
  return "+998" + nine;
}
async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function setting(key: string): Promise<string | null> {
  const r = await sql`select value from dw_settings where key = ${key}`;
  return r[0]?.value ?? null;
}
async function secret(key: string): Promise<string> {
  let v = await setting(key);
  if (!v) {
    v = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await sql`insert into dw_settings (key, value) values (${key}, ${v}) on conflict (key) do nothing`;
    v = (await setting(key))!;
  }
  return v;
}
async function hmac(data: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(await secret("otp_secret")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" }[c]!));
}
/** Short-lived proof that the SMS code for this phone + purpose was entered correctly. */
async function makeTicket(phone: string, purpose: string) {
  const body = `${phone}|${purpose}|${Date.now() + 15 * 60_000}`;
  return btoa(body) + "." + (await hmac(body));
}
async function checkTicket(ticket: unknown, phone: string, purpose: string) {
  const [b64, sig] = String(ticket ?? "").split(".");
  let body = "";
  try { body = atob(b64 ?? ""); } catch { /* bad */ }
  const [p, pu, exp] = body.split("|");
  if (!sig || sig !== (await hmac(body)) || p !== phone || pu !== purpose || Number(exp) < Date.now())
    fail("Tasdiqlash muddati tugagan. Kodni qaytadan oling.");
}

const COMMON = ["12345678", "123456789", "1234567890", "password", "parol123", "qwerty123", "11111111", "00000000", "admin123", "daywork1"];
function passwordIssues(pw: string, phone: string): string[] {
  const out: string[] = [];
  if (pw.length < 8) out.push("kamida 8 ta belgi");
  if (pw.length > 128) out.push("ko‘pi bilan 128 ta belgi");
  if (!/[A-Za-z]/.test(pw)) out.push("kamida bitta harf");
  if (!/\d/.test(pw)) out.push("kamida bitta raqam");
  if (COMMON.includes(pw.toLowerCase())) out.push("juda oddiy parol");
  if (pw.replace(/\D/g, "").includes(phone.slice(-9))) out.push("telefon raqamingizni parol qilmang");
  return out;
}
function checkPassword(pw: unknown, phone: string): string {
  const s = String(pw ?? "");
  const issues = passwordIssues(s, phone);
  if (issues.length) fail("Parol talablarga javob bermaydi: " + issues.join(", ") + ".");
  return s;
}

async function authAdmin(path: string, method: string, body?: unknown) {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/${path}`, {
    method,
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("auth admin", path, r.status, j); fail("Server xatosi (auth).", 500); }
  return j;
}
/** The signed-in caller (from the Authorization header). */
async function caller(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) fail("Avval tizimga kiring.", 401);
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${token}` } });
  if (!r.ok) fail("Sessiya tugagan. Qaytadan kiring.", 401);
  const u = await r.json();
  const p = (await sql`select * from dw_profiles where id = ${u.id}`)[0];
  if (!p) fail("Profil topilmadi.", 404);
  if (p.blocked) fail("Hisobingiz administrator tomonidan bloklangan.", 403);
  return p;
}
const passwordMatches = async (uid: string, pw: string) =>
  !!(await sql`select 1 from auth.users where id = ${uid} and encrypted_password = extensions.crypt(${pw}, encrypted_password)`)[0];
const emailOf = async (uid: string) => (await sql`select email from auth.users where id = ${uid}`)[0]?.email as string;

// ---------- SMS ----------
let eskizToken: { token: string; at: number } | null = null;
async function eskizLogin() {
  if (eskizToken && Date.now() - eskizToken.at < 20 * 3600_000) return eskizToken.token;
  const f = new FormData();
  f.append("email", Deno.env.get("ESKIZ_EMAIL") ?? "");
  f.append("password", Deno.env.get("ESKIZ_PASSWORD") ?? "");
  const r = await fetch("https://notify.eskiz.uz/api/auth/login", { method: "POST", body: f });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j?.data?.token) { console.error("eskiz login", r.status, j); fail("SMS xizmatiga ulanib bo‘lmadi.", 502); }
  eskizToken = { token: j.data.token, at: Date.now() };
  return eskizToken.token;
}
async function sendSms(phone: string, code: string) {
  const template = Deno.env.get("ESKIZ_TEXT") ?? "Daywork tasdiqlash kodi: {code}";
  const f = new FormData();
  f.append("mobile_phone", phone.replace(/\D/g, ""));
  f.append("message", template.replace("{code}", code));
  f.append("from", Deno.env.get("ESKIZ_FROM") ?? "4546");
  const r = await fetch("https://notify.eskiz.uz/api/message/sms/send", { method: "POST", headers: { Authorization: `Bearer ${await eskizLogin()}` }, body: f });
  const text = await r.text();
  if (!r.ok) { console.error("eskiz send", r.status, text); fail("SMS yuborilmadi. Birozdan keyin urinib ko‘ring.", 502); }
}
const smsConfigured = () => !!(Deno.env.get("ESKIZ_EMAIL") && Deno.env.get("ESKIZ_PASSWORD"));

// ---------- Telegram (@DayWork_notify_bot) ----------
// The telegram-webhook function links a phone to a chat only when the user shares their own contact in the bot,
// so a code sent there reaches the person who really owns the number.
const tgToken = () => Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
async function tgChat(phone: string): Promise<number | null> {
  if (!tgToken()) return null;
  const r = await sql`select chat_id from telegram_links where phone = ${phone.replace(/\D/g, "")}`.catch(() => []);
  return r[0]?.chat_id ?? null;
}
async function sendTelegram(chatId: number, code: string) {
  const r = await fetch(`https://api.telegram.org/bot${tgToken()}/sendMessage`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, parse_mode: "HTML", text: `<b>Daywork</b> tasdiqlash kodi: <b>${code}</b>\n\nKod 5 daqiqa amal qiladi. Bu kodni hech kimga bermang.` }),
  });
  if (!r.ok) { console.error("telegram send", r.status, await r.text()); fail("Kodni Telegramga yuborib bo‘lmadi. Botni qayta oching (/start) va urinib ko‘ring.", 502); }
}
/** A code the bot itself sent right after the user shared their number (stored by telegram-webhook in otp_codes). */
async function botCodeMatches(phone: string, code: string): Promise<boolean | null> {
  const p = phone.replace(/\D/g, "");
  const row = (await sql`select id, code_hash, attempts from otp_codes
                         where phone = ${p} and consumed = false and expires_at > now() order by created_at desc limit 1`.catch(() => []))[0];
  if (!row || row.attempts >= MAX_CODE_ATTEMPTS) return null;
  if ((await sha256Hex(code)) !== row.code_hash) { await sql`update otp_codes set attempts = attempts + 1 where id = ${row.id}`; return false; }
  await sql`update otp_codes set consumed = true where id = ${row.id}`;
  return true;
}
const smsDemo = async () => (await setting("sms_demo")) === "true";

// ---------- actions ----------
type Body = Record<string, unknown>;

async function status() {
  return { sms: (await smsDemo()) ? "demo" : smsConfigured() ? "eskiz" : "off", telegram: !!tgToken() };
}

async function sendCode(b: Body) {
  const phone = normalizePhone(b.phone);
  const purpose = b.purpose === "reset" ? "reset" : "register";
  const exists = !!(await sql`select 1 from dw_profiles where phone = ${phone}`)[0];
  if (purpose === "register" && exists) fail("Bu raqam allaqachon ro‘yxatdan o‘tgan. Kirish bo‘limidan foydalaning.");
  if (purpose === "reset" && !exists) fail("Bu raqam ro‘yxatdan o‘tmagan.");

  const recent = await sql`select created_at from dw_otp where phone = ${phone} and created_at > now() - interval '1 hour' order by created_at desc`;
  if (recent[0] && Date.now() - new Date(recent[0].created_at).getTime() < 60_000) fail("Kodni qayta olish uchun 1 daqiqa kuting.", 429);
  if (recent.length >= 5) fail("Bu raqamga juda ko‘p kod so‘raldi. 1 soatdan keyin urinib ko‘ring.", 429);
  const total = (await sql`select count(*)::int n from dw_otp where created_at > now() - interval '1 hour'`)[0].n;
  if (total >= 500) fail("Hozir SMS yuborish vaqtincha cheklangan. Keyinroq urinib ko‘ring.", 429);

  // Delivery: sinov rejimi → Telegram bot (if this phone is linked) → SMS (Eskiz) → ask the user to link the bot.
  const demo = await smsDemo();
  const chat = demo ? null : await tgChat(phone);
  const channel = demo ? "demo" : chat ? "telegram" : smsConfigured() ? "sms" : null;
  if (!channel) {
    if (tgToken()) fail("Kodni olish uchun Telegram botimizga raqamingizni ulang.", 409, { need_telegram: true });
    fail("Tasdiqlash kodi yuborish hali sozlanmagan. Administratorga murojaat qiling.", 503);
  }
  const code = demo ? DEMO_CODE : String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0");
  await sql`insert into dw_otp (phone, purpose, code_hash, expires_at)
            values (${phone}, ${purpose}, ${await sha256Hex(phone + code)}, now() + make_interval(mins => ${CODE_TTL_MIN}))`;
  if (channel === "telegram") await sendTelegram(chat!, code);
  if (channel === "sms") await sendSms(phone, code);
  return { ok: true, demo, channel };
}

async function verifyCode(b: Body) {
  const phone = normalizePhone(b.phone);
  const purpose = b.purpose === "reset" ? "reset" : "register";
  const code = String(b.code ?? "");
  if (!/^\d{4}$/.test(code)) fail("Kod 4 ta raqamdan iborat.");
  const bot = await botCodeMatches(phone, code);
  if (bot) return { ticket: await makeTicket(phone, purpose) };
  const row = (await sql`select id, code_hash, attempts, expires_at < now() as expired from dw_otp
                         where phone = ${phone} and purpose = ${purpose} and not consumed order by created_at desc limit 1`)[0];
  if (!row || row.expired) fail(bot === false ? "Kod noto‘g‘ri." : "Kod muddati tugagan. Yangi kod oling.");
  if (row.attempts >= MAX_CODE_ATTEMPTS) fail("Ko‘p marta xato kiritildi. Yangi kod oling.");
  if ((await sha256Hex(phone + code)) !== row.code_hash) {
    await sql`update dw_otp set attempts = attempts + 1 where id = ${row.id}`;
    fail(`Kod noto‘g‘ri. Qolgan urinish: ${MAX_CODE_ATTEMPTS - row.attempts - 1}`);
  }
  await sql`update dw_otp set consumed = true where id = ${row.id}`;
  return { ticket: await makeTicket(phone, purpose) };
}

function ageOn(birth: Date, today = new Date()) {
  let a = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) a--;
  return a;
}

async function register(b: Body) {
  const phone = normalizePhone(b.phone);
  await checkTicket(b.ticket, phone, "register");
  const name = String(b.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (name.length < 2) fail("Ismingizni kiriting.");
  const region = String(b.region ?? ""), district = String(b.district ?? "");
  if (!region || !district) fail("Viloyat va tumanni tanlang.");
  const birth = new Date(String(b.birth ?? ""));
  if (isNaN(birth.getTime())) fail("Tug‘ilgan sanani kiriting.");
  const age = ageOn(birth);
  if (age < 18 || age > 40) fail("Platforma 18–40 yoshdagilar uchun.");
  const password = checkPassword(b.password, phone);
  if ((await sql`select 1 from dw_profiles where phone = ${phone}`)[0]) fail("Bu raqam allaqachon ro‘yxatdan o‘tgan.");

  const email = `u${crypto.randomUUID().replace(/-/g, "")}@users.daywork.app`;
  const user = await authAdmin("users", "POST", { email, password, email_confirm: true, user_metadata: { name } });
  try {
    for (let i = 0; ; i++) {
      const code = "MK" + String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
      const ins = await sql`insert into dw_profiles (id, code, phone, name, birth, region, district)
                            values (${user.id}, ${code}, ${phone}, ${name}, ${birth.toISOString().slice(0, 10)}, ${region}, ${district})
                            on conflict (code) do nothing returning id`;
      if (ins[0]) break;
      if (i > 20) fail("Server xatosi.", 500);
    }
  } catch (e) {
    await authAdmin(`users/${user.id}`, "DELETE").catch(() => {});
    throw e;
  }
  return { email };
}

async function login(b: Body) {
  const generic = "Telefon raqam yoki parol noto‘g‘ri.";
  let phone: string;
  try { phone = normalizePhone(b.phone); } catch { fail(generic); }
  const password = String(b.password ?? "");
  const p = (await sql`select p.id, p.blocked, p.failed, p.lock_until, u.email from dw_profiles p join auth.users u on u.id = p.id where p.phone = ${phone!}`)[0];
  if (!p) {
    await sql`select extensions.crypt(${password}, extensions.gen_salt('bf'))`; // similar timing to a real check
    fail(generic);
  }
  if (p.lock_until && new Date(p.lock_until).getTime() > Date.now())
    fail(`Ko‘p marta xato kiritildi. ${Math.ceil((new Date(p.lock_until).getTime() - Date.now()) / 60000)} daqiqadan keyin urinib ko‘ring.`, 429);
  if (p.blocked) fail("Hisobingiz administrator tomonidan bloklangan.", 403);
  if (!password || !(await passwordMatches(p.id, password))) {
    const failed = p.failed + 1;
    if (failed >= MAX_FAILED) {
      await sql`update dw_profiles set failed = 0, lock_until = now() + make_interval(mins => ${LOCK_MINUTES}) where id = ${p.id}`;
      fail(`${MAX_FAILED} marta xato. Hisob ${LOCK_MINUTES} daqiqaga qulflandi.`, 429);
    }
    await sql`update dw_profiles set failed = ${failed} where id = ${p.id}`;
    fail(`${generic} Qolgan urinish: ${MAX_FAILED - failed}`);
  }
  await sql`update dw_profiles set failed = 0, lock_until = null where id = ${p.id}`;
  return { email: p.email };
}

async function resetPassword(b: Body) {
  const phone = normalizePhone(b.phone);
  await checkTicket(b.ticket, phone, "reset");
  const password = checkPassword(b.password, phone);
  const p = (await sql`select id from dw_profiles where phone = ${phone}`)[0];
  if (!p) fail("Bu raqam ro‘yxatdan o‘tmagan.");
  await authAdmin(`users/${p.id}`, "PUT", { password });
  await sql`update dw_profiles set failed = 0, lock_until = null, must_change_pw = false where id = ${p.id}`;
  return { email: await emailOf(p.id) };
}

async function changePassword(req: Request, b: Body) {
  const me = await caller(req);
  const current = String(b.current ?? "");
  if (!(await passwordMatches(me.id, current))) fail("Joriy parol noto‘g‘ri.");
  const next = checkPassword(b.next, me.phone);
  if (next === current) fail("Yangi parol eskisidan farq qilishi kerak.");
  await authAdmin(`users/${me.id}`, "PUT", { password: next });
  await sql`update dw_profiles set must_change_pw = false, failed = 0, lock_until = null where id = ${me.id}`;
  return { email: await emailOf(me.id) };
}

async function adminResetPassword(req: Request, b: Body) {
  const me = await caller(req);
  if (me.role !== "admin") fail("Faqat administrator uchun.", 403);
  const target = (await sql`select id from dw_profiles where id = ${String(b.userId ?? "")}`)[0];
  if (!target) fail("Foydalanuvchi topilmadi.", 404);
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz";
  const rnd = crypto.getRandomValues(new Uint32Array(10));
  const temp = Array.from(rnd.slice(0, 6), (n) => abc[n % abc.length]).join("") + Array.from(rnd.slice(6), (n) => n % 10).join("");
  await authAdmin(`users/${target.id}`, "PUT", { password: temp });
  await sql`update dw_profiles set must_change_pw = true, failed = 0, lock_until = null where id = ${target.id}`;
  return { temp };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });
  try {
    const b = (await req.json().catch(() => ({}))) as Body;
    switch (b.action) {
      case "status": return json(await status());
      case "send_code": return json(await sendCode(b));
      case "verify_code": return json(await verifyCode(b));
      case "register": return json(await register(b));
      case "login": return json(await login(b));
      case "reset_password": return json(await resetPassword(b));
      case "change_password": return json(await changePassword(req, b));
      case "admin_reset_password": return json(await adminResetPassword(req, b));
      default: return json({ error: "Noma’lum amal." }, 400);
    }
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, ...e.extra }, e.status);
    console.error("dw-auth error", e);
    return json({ error: "Server xatosi. Birozdan keyin urinib ko‘ring." }, 500);
  }
});
