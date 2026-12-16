-- Daywork: server-side actions. Every write goes through one of these SECURITY DEFINER functions,
-- so balances, fees and permissions are enforced by the database, not by the browser.

create or replace function public.dw_fail(msg text) returns void language plpgsql as $$
begin raise exception using message = msg, errcode = 'P0001'; end $$;

create or replace function public.dw_setting(k text) returns text
language sql stable security definer set search_path = public as $$ select value from dw_settings where key = k $$;
revoke all on function public.dw_setting(text) from public, anon, authenticated;

-- Current user, must exist and not be blocked.
create or replace function public.dw_me() returns public.dw_profiles
language plpgsql stable security definer set search_path = public as $$
declare me dw_profiles;
begin
  select * into me from dw_profiles where id = auth.uid();
  if me.id is null then perform dw_fail('Avval tizimga kiring.'); end if;
  if me.blocked then perform dw_fail('Hisobingiz administrator tomonidan bloklangan.'); end if;
  return me;
end $$;

create or replace function public.dw_require_admin() returns public.dw_profiles
language plpgsql stable security definer set search_path = public as $$
declare me dw_profiles := dw_me();
begin
  if me.role <> 'admin' then perform dw_fail('Faqat administrator uchun.'); end if;
  return me;
end $$;

create or replace function public.dw_clean(s text, maxlen int) returns text
language sql immutable as $$ select left(btrim(regexp_replace(coalesce(s, ''), '[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', '', 'g')), maxlen) $$;

create or replace function public.dw_notify(uid uuid, kind text, title text, body text, link text) returns void
language sql security definer set search_path = public as $$
  insert into dw_notifications (user_id, kind, title, body, link) values (uid, kind, title, body, link)
$$;
revoke all on function public.dw_notify(uuid, text, text, text, text) from public, anon, authenticated;

create or replace function public.dw_fmt_sum(n int) returns text language sql immutable as $$
  select replace(to_char(n, 'FM999G999G999'), ',', ' ') || ' so‘m'
$$;

-- Public config the app needs (fee, bonus, push key).
create or replace function public.dw_public_settings() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'accept_fee', dw_setting('accept_fee')::int,
    'referral_bonus', dw_setting('referral_bonus')::int,
    'max_open_jobs', dw_setting('max_open_jobs')::int,
    'vapid_public', dw_setting('vapid_public'),
    'sms_demo', dw_setting('sms_demo') = 'true')
$$;

-- ================= profile =================
create or replace function public.dw_update_profile(p_name text, p_region text, p_district text, p_notify text) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_me(); n text := dw_clean(p_name, 60);
begin
  if char_length(n) < 2 then perform dw_fail('Ism kamida 2 belgi bo‘lsin.'); end if;
  if coalesce(p_region, '') = '' or coalesce(p_district, '') = '' then perform dw_fail('Viloyat va tumanni tanlang.'); end if;
  if p_notify not in ('district', 'region', 'off') then perform dw_fail('Bildirishnoma sozlamasi noto‘g‘ri.'); end if;
  update dw_profiles set name = n, region = p_region, district = p_district, notify_scope = p_notify where id = me.id;
end $$;

create or replace function public.dw_apply_referral(p_code text) returns int
language plpgsql security definer set search_path = public as $$
declare me dw_profiles; bonus int := dw_setting('referral_bonus')::int; c text := upper(btrim(p_code));
begin
  me := dw_me();
  select * into me from dw_profiles where id = me.id for update;
  if me.referral_used then perform dw_fail('Referal kod allaqachon ishlatilgan.'); end if;
  if c !~ '^MK[0-9]{6}$' then perform dw_fail('Kod noto‘g‘ri (masalan: MK123456).'); end if;
  if c = me.code then perform dw_fail('O‘z kodingizni kirita olmaysiz.'); end if;
  if not exists (select 1 from dw_profiles where code = c and not blocked) then perform dw_fail('Bunday kod topilmadi.'); end if;
  update dw_profiles set referral_used = true, balance = balance + bonus where id = me.id;
  insert into dw_tx (user_id, kind, amount, note) values (me.id, 'referral', bonus, 'Referal bonus (' || c || ')');
  return bonus;
end $$;

-- ================= jobs =================
create or replace function public.dw_create_job(p_type text, p_title text, p_description text, p_pay int, p_date date, p_slots int) returns uuid
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_me(); jid uuid; t text := dw_clean(p_title, 100); lim int := dw_setting('max_open_jobs')::int;
begin
  if (select count(*) from dw_jobs where employer_id = me.id and status = 'open') >= lim then
    perform dw_fail(format('Bir vaqtda %s tadan ortiq ochiq zayavka bo‘lmaydi.', lim));
  end if;
  if char_length(t) < 3 then perform dw_fail('Sarlavha kamida 3 belgi bo‘lsin.'); end if;
  if coalesce(p_pay, 0) < 1000 then perform dw_fail('To‘lov kamida 1 000 so‘m bo‘lsin.'); end if;
  if coalesce(p_slots, 0) not between 1 and 50 then perform dw_fail('Ishchilar soni 1 dan 50 gacha.'); end if;
  if p_date is null or p_date < current_date then perform dw_fail('Ish sanasi bugundan oldin bo‘lmasin.'); end if;
  insert into dw_jobs (employer_id, type, title, description, pay, date, region, district, slots)
    values (me.id, dw_clean(p_type, 40), t, dw_clean(p_description, 1000), p_pay, p_date, me.region, me.district, p_slots)
    returning id into jid;
  -- "New job" notification for everyone who follows this region / district.
  insert into dw_notifications (user_id, kind, title, body, link)
    select p.id, 'job', 'Yangi ish: ' || t,
      me.district || ' · ' || dw_fmt_sum(p_pay) || ' · ' || to_char(p_date, 'DD.MM.YYYY'), '/zayavkalar?job=' || jid
    from dw_profiles p
    where p.id <> me.id and not p.blocked and p.region = me.region
      and (p.notify_scope = 'region' or (p.notify_scope = 'district' and p.district = me.district));
  return jid;
end $$;

create or replace function public.dw_close_job(p_job uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_me();
begin
  update dw_jobs set status = 'closed' where id = p_job and (employer_id = me.id or me.role = 'admin') and status = 'open';
  if not found then perform dw_fail('Zayavka topilmadi yoki allaqachon yopilgan.'); end if;
end $$;

-- Worker accepts a place: the fee is taken from the worker, a chat opens with the employer.
create or replace function public.dw_accept_job(p_job uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare me dw_profiles; j dw_jobs; acc uuid; fee int := dw_setting('accept_fee')::int;
begin
  me := dw_me();
  select * into me from dw_profiles where id = me.id for update;
  select * into j from dw_jobs where id = p_job for update;
  if j.id is null or j.status <> 'open' then perform dw_fail('Zayavka topilmadi yoki yopilgan.'); end if;
  if j.employer_id = me.id then perform dw_fail('O‘z zayavkangizni qabul qila olmaysiz.'); end if;
  if exists (select 1 from dw_acceptances where job_id = j.id and worker_id = me.id) then
    perform dw_fail('Siz bu zayavkani allaqachon qabul qilgansiz.');
  end if;
  if j.taken >= j.slots then perform dw_fail('Barcha o‘rinlar band.'); end if;
  if me.balance < fee then
    perform dw_fail(format('Balansingizda kamida %s bo‘lishi kerak. Avval balansni to‘ldiring.', dw_fmt_sum(fee)));
  end if;

  update dw_profiles set balance = balance - fee where id = me.id;
  insert into dw_tx (user_id, kind, amount, note, job_id) values (me.id, 'fee', -fee, 'Ish qabul qilish: ' || j.title, j.id);
  insert into dw_acceptances (job_id, worker_id, employer_id, fee) values (j.id, me.id, j.employer_id, fee) returning id into acc;
  update dw_jobs set taken = taken + 1, status = case when taken + 1 >= slots then 'closed' else status end where id = j.id;
  insert into dw_messages (acceptance_id, sender_id, body)
    values (acc, null, me.name || ' ishni qabul qildi. Shu yerda kelishib olishingiz mumkin.');
  perform dw_notify(j.employer_id, 'accept', 'Ishchi topildi: ' || j.title,
    me.name || ' ishingizni qabul qildi (' || (j.taken + 1) || '/' || j.slots || ').', '/chat/' || acc);
  return acc;
end $$;

-- One side confirms the job is done; when both confirm it is completed.
create or replace function public.dw_confirm_done(p_acc uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_me(); a dw_acceptances; other uuid; t text;
begin
  select * into a from dw_acceptances where id = p_acc for update;
  if a.id is null or me.id not in (a.worker_id, a.employer_id) then perform dw_fail('Topilmadi.'); end if;
  if a.status = 'done' then return 'done'; end if;
  if me.id = a.worker_id then update dw_acceptances set worker_done = true where id = a.id; other := a.employer_id;
  else update dw_acceptances set employer_done = true where id = a.id; other := a.worker_id; end if;
  select * into a from dw_acceptances where id = p_acc;
  select title into t from dw_jobs where id = a.job_id;
  if a.worker_done and a.employer_done then
    update dw_acceptances set status = 'done', done_at = now() where id = a.id;
    update dw_profiles set completed = completed + 1 where id = a.worker_id;
    perform dw_notify(other, 'done', 'Ish yakunlandi: ' || t, 'Endi bir-biringizni baholashingiz mumkin.', '/mening');
    return 'done';
  end if;
  perform dw_notify(other, 'done', 'Tasdiq kutilmoqda: ' || t, me.name || ' ish yakunlanganini tasdiqladi.', '/mening');
  return 'waiting';
end $$;

-- Phone numbers of the other side, only for the two people on an acceptance.
create or replace function public.dw_contact(p_acc uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare me dw_profiles := dw_me(); a dw_acceptances; o dw_profiles;
begin
  select * into a from dw_acceptances where id = p_acc;
  if a.id is null or me.id not in (a.worker_id, a.employer_id) then perform dw_fail('Topilmadi.'); end if;
  select * into o from dw_profiles where id = case when me.id = a.worker_id then a.employer_id else a.worker_id end;
  return json_build_object('id', o.id, 'name', o.name, 'phone', o.phone, 'code', o.code);
end $$;

-- ================= chat =================
create or replace function public.dw_send_message(p_acc uuid, p_body text) returns bigint
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_me(); a dw_acceptances; b text := dw_clean(p_body, 2000); mid bigint; other uuid; t text; lnk text;
begin
  select * into a from dw_acceptances where id = p_acc;
  if a.id is null or me.id not in (a.worker_id, a.employer_id) then perform dw_fail('Suhbat topilmadi.'); end if;
  if b = '' then perform dw_fail('Xabar bo‘sh.'); end if;
  if (select count(*) from dw_messages where sender_id = me.id and created_at > now() - interval '1 minute') >= 30 then
    perform dw_fail('Juda ko‘p xabar. Biroz kuting.');
  end if;
  insert into dw_messages (acceptance_id, sender_id, body) values (a.id, me.id, b) returning id into mid;
  other := case when me.id = a.worker_id then a.employer_id else a.worker_id end;
  lnk := '/chat/' || a.id;
  select title into t from dw_jobs where id = a.job_id;
  -- One unread notification per chat: refresh it instead of piling up (and push only once).
  update dw_notifications set body = me.name || ': ' || left(b, 120), created_at = now()
    where user_id = other and link = lnk and kind = 'message' and read_at is null;
  if not found then perform dw_notify(other, 'message', 'Yangi xabar · ' || t, me.name || ': ' || left(b, 120), lnk); end if;
  return mid;
end $$;

create or replace function public.dw_mark_chat_read(p_acc uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_me();
begin
  if not dw_is_party(p_acc) then perform dw_fail('Topilmadi.'); end if;
  update dw_messages set read_at = now() where acceptance_id = p_acc and read_at is null and sender_id is distinct from me.id;
  update dw_notifications set read_at = now() where user_id = me.id and link = '/chat/' || p_acc and read_at is null;
end $$;

-- Chat list with last message and unread count.
create or replace function public.dw_my_chats() returns table (
  acceptance_id uuid, job_id uuid, job_title text, other_id uuid, other_name text, i_am text, status text,
  last_body text, last_at timestamptz, unread int)
language sql stable security definer set search_path = public as $$
  select a.id, j.id, j.title, o.id, o.name, case when a.worker_id = auth.uid() then 'worker' else 'employer' end, a.status,
    m.body, coalesce(m.created_at, a.created_at),
    (select count(*) from dw_messages x where x.acceptance_id = a.id and x.read_at is null and x.sender_id is not null and x.sender_id <> auth.uid())::int
  from dw_acceptances a
  join dw_jobs j on j.id = a.job_id
  join dw_profiles o on o.id = case when a.worker_id = auth.uid() then a.employer_id else a.worker_id end
  left join lateral (select body, created_at from dw_messages where acceptance_id = a.id order by id desc limit 1) m on true
  where auth.uid() in (a.worker_id, a.employer_id)
  order by 9 desc
$$;

-- ================= notifications & push =================
create or replace function public.dw_mark_notifications_read(p_ids bigint[] default null) returns void
language sql security definer set search_path = public as $$
  update dw_notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids))
$$;

create or replace function public.dw_save_push_sub(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_me();
begin
  if p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000 then perform dw_fail('Noto‘g‘ri obuna.'); end if;
  insert into dw_push_subs (user_id, endpoint, p256dh, auth) values (me.id, p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

create or replace function public.dw_delete_push_sub(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from dw_push_subs where endpoint = p_endpoint and user_id = auth.uid()
$$;

-- ================= reviews & complaints =================
create or replace function public.dw_add_review(p_acc uuid, p_stars int, p_comment text) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_me(); a dw_acceptances;
begin
  select * into a from dw_acceptances where id = p_acc;
  if a.id is null or me.id not in (a.worker_id, a.employer_id) then perform dw_fail('Topilmadi.'); end if;
  if a.status <> 'done' then perform dw_fail('Baholash ish yakunlangach ochiladi.'); end if;
  if exists (select 1 from dw_reviews where acceptance_id = a.id and author_id = me.id) then
    perform dw_fail('Siz bu ish uchun allaqachon baho qoldirgansiz.');
  end if;
  insert into dw_reviews (acceptance_id, job_id, author_id, target_id, target_role, stars, comment)
  values (a.id, a.job_id, me.id,
    case when me.id = a.worker_id then a.employer_id else a.worker_id end,
    case when me.id = a.worker_id then 'employer' else 'worker' end,
    least(5, greatest(1, coalesce(p_stars, 0))), dw_clean(p_comment, 500));
end $$;

create or replace function public.dw_add_complaint(p_acc uuid, p_reason text, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_me(); a dw_acceptances; t text := dw_clean(p_text, 500);
begin
  select * into a from dw_acceptances where id = p_acc;
  if a.id is null or me.id not in (a.worker_id, a.employer_id) then perform dw_fail('Topilmadi.'); end if;
  if coalesce(p_reason, '') = '' then perform dw_fail('Sababni tanlang.'); end if;
  if char_length(t) < 10 then perform dw_fail('Shikoyatni batafsilroq yozing (kamida 10 belgi).'); end if;
  if exists (select 1 from dw_complaints where acceptance_id = a.id and author_id = me.id and status = 'new') then
    perform dw_fail('Bu ish bo‘yicha ko‘rib chiqilayotgan shikoyatingiz bor.');
  end if;
  insert into dw_complaints (acceptance_id, job_id, author_id, target_id, reason, text)
  values (a.id, a.job_id, me.id, case when me.id = a.worker_id then a.employer_id else a.worker_id end, dw_clean(p_reason, 80), t);
end $$;

-- ================= support =================
create or replace function public.dw_ticket_create(p_category text, p_subject text, p_text text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_me(); s text := dw_clean(p_subject, 100); b text := dw_clean(p_text, 1000); tid uuid;
begin
  if coalesce(p_category, '') = '' then perform dw_fail('Bo‘limni tanlang.'); end if;
  if char_length(s) < 5 then perform dw_fail('Mavzu kamida 5 belgi bo‘lsin.'); end if;
  if char_length(b) < 10 then perform dw_fail('Murojaatni batafsilroq yozing (kamida 10 belgi).'); end if;
  if (select count(*) from dw_tickets where user_id = me.id and status <> 'closed') >= 3 then
    perform dw_fail('Bir vaqtda 3 tadan ortiq ochiq murojaat bo‘lmaydi. Avvalgilarini yoping.');
  end if;
  insert into dw_tickets (user_id, category, subject) values (me.id, dw_clean(p_category, 60), s) returning id into tid;
  insert into dw_ticket_messages (ticket_id, author_id, from_admin, body) values (tid, me.id, false, b);
  return tid;
end $$;

create or replace function public.dw_ticket_reply(p_ticket uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_me(); t dw_tickets; b text := dw_clean(p_text, 1000); adm boolean;
begin
  select * into t from dw_tickets where id = p_ticket for update;
  adm := me.role = 'admin';
  if t.id is null or (not adm and t.user_id <> me.id) then perform dw_fail('Ruxsat yo‘q.'); end if;
  if char_length(b) < 2 then perform dw_fail('Xabar bo‘sh.'); end if;
  insert into dw_ticket_messages (ticket_id, author_id, from_admin, body) values (t.id, me.id, adm, b);
  update dw_tickets set updated_at = now(), status = case when adm then 'answered' else 'open' end,
    unread_user = adm, unread_admin = not adm, assigned_to = case when adm and assigned_to is null then me.id else assigned_to end
  where id = t.id;
  if adm then perform dw_notify(t.user_id, 'ticket', 'Murojaatingizga javob: #' || t.number, left(b, 120), '/yordam/' || t.id); end if;
end $$;

create or replace function public.dw_ticket_status(p_ticket uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_me(); t dw_tickets;
begin
  select * into t from dw_tickets where id = p_ticket;
  if t.id is null or (me.role <> 'admin' and t.user_id <> me.id) then perform dw_fail('Ruxsat yo‘q.'); end if;
  if p_status not in ('open', 'answered', 'closed') then perform dw_fail('Holat noto‘g‘ri.'); end if;
  if me.role <> 'admin' and p_status <> 'closed' then perform dw_fail('Faqat admin holatni o‘zgartira oladi.'); end if;
  update dw_tickets set status = p_status, updated_at = now(), unread_user = case when me.role = 'admin' then true else unread_user end
  where id = t.id;
end $$;

create or replace function public.dw_ticket_assign(p_ticket uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_require_admin();
begin update dw_tickets set assigned_to = me.id where id = p_ticket; end $$;

create or replace function public.dw_ticket_read(p_ticket uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_me();
begin
  if me.role = 'admin' then update dw_tickets set unread_admin = false where id = p_ticket; end if;
  update dw_tickets set unread_user = false where id = p_ticket and user_id = me.id;
  update dw_notifications set read_at = now() where user_id = me.id and link = '/yordam/' || p_ticket and read_at is null;
end $$;

-- ================= FAQ (admin) =================
create or replace function public.dw_faq_upsert(p_id uuid, p_category text, p_question text, p_answer text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_require_admin(); q text := dw_clean(p_question, 200); a text := dw_clean(p_answer, 2000); fid uuid;
begin
  if coalesce(p_category, '') = '' then perform dw_fail('Bo‘limni tanlang.'); end if;
  if char_length(q) < 5 then perform dw_fail('Savol kamida 5 belgi bo‘lsin.'); end if;
  if char_length(a) < 10 then perform dw_fail('Javob kamida 10 belgi bo‘lsin.'); end if;
  if p_id is not null then
    update dw_faq set category = p_category, question = q, answer = a, updated_at = now() where id = p_id returning id into fid;
    if fid is null then perform dw_fail('Topilmadi.'); end if;
    return fid;
  end if;
  insert into dw_faq (category, question, answer, author_id, position)
    values (p_category, q, a, me.id, coalesce((select max(position) from dw_faq), 0) + 1) returning id into fid;
  return fid;
end $$;

create or replace function public.dw_faq_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_require_admin();
begin
  if p_status not in ('draft', 'published') then perform dw_fail('Holat noto‘g‘ri.'); end if;
  update dw_faq set status = p_status, updated_at = now(),
    published_at = case when p_status = 'published' then now() else published_at end where id = p_id;
end $$;

create or replace function public.dw_faq_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_require_admin();
begin delete from dw_faq where id = p_id; end $$;

create or replace function public.dw_faq_move(p_id uuid, p_dir int) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_require_admin(); a dw_faq; b dw_faq;
begin
  select * into a from dw_faq where id = p_id;
  if a.id is null then return; end if;
  if p_dir < 0 then select * into b from dw_faq where position < a.position order by position desc limit 1;
  else select * into b from dw_faq where position > a.position order by position asc limit 1; end if;
  if b.id is null then return; end if;
  update dw_faq set position = b.position where id = a.id;
  update dw_faq set position = a.position where id = b.id;
end $$;

-- ================= admin =================
create or replace function public.dw_admin_set_blocked(p_user uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_require_admin();
begin
  if p_user = me.id then perform dw_fail('O‘zingizni bloklay olmaysiz.'); end if;
  update dw_profiles set blocked = p_blocked where id = p_user;
end $$;

create or replace function public.dw_admin_set_role(p_user uuid, p_role text, p_title text) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_require_admin();
begin
  if p_user = me.id and p_role <> 'admin' then perform dw_fail('O‘zingizni adminlikdan chiqara olmaysiz.'); end if;
  if p_role not in ('user', 'admin') then perform dw_fail('Rol noto‘g‘ri.'); end if;
  update dw_profiles set role = p_role, admin_title = case when p_role = 'admin' then nullif(dw_clean(p_title, 60), '') end where id = p_user;
end $$;

create or replace function public.dw_admin_unlock(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_require_admin();
begin update dw_profiles set failed = 0, lock_until = null where id = p_user; end $$;

-- Manual top-up / correction (e.g. after the user paid by card transfer).
create or replace function public.dw_admin_adjust_balance(p_user uuid, p_amount int, p_note text) returns int
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_require_admin(); nb int; n text := dw_clean(p_note, 120);
begin
  if coalesce(p_amount, 0) = 0 or abs(p_amount) > 10000000 then perform dw_fail('Summa noto‘g‘ri.'); end if;
  if n = '' then n := case when p_amount > 0 then 'Balans to‘ldirildi' else 'Balans tuzatildi' end; end if;
  update dw_profiles set balance = balance + p_amount where id = p_user returning balance into nb;
  if nb is null then perform dw_fail('Foydalanuvchi topilmadi.'); end if;
  insert into dw_tx (user_id, kind, amount, note, created_by) values (p_user, case when p_amount > 0 then 'topup' else 'admin' end, p_amount, n, me.id);
  perform dw_notify(p_user, 'balance', case when p_amount > 0 then 'Balans to‘ldirildi' else 'Balans o‘zgardi' end,
    (case when p_amount > 0 then '+' else '' end) || dw_fmt_sum(p_amount) || ' · ' || n, '/balans');
  return nb;
end $$;

create or replace function public.dw_admin_review_hidden(p_id uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_require_admin();
begin update dw_reviews set hidden = p_hidden where id = p_id; end $$;

create or replace function public.dw_admin_complaint(p_id uuid, p_status text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare me dw_profiles := dw_require_admin(); c dw_complaints;
begin
  if p_status not in ('resolved', 'rejected') then perform dw_fail('Holat noto‘g‘ri.'); end if;
  update dw_complaints set status = p_status, admin_note = dw_clean(p_note, 500), handled_by = me.id where id = p_id returning * into c;
  if c.id is null then perform dw_fail('Topilmadi.'); end if;
  perform dw_notify(c.author_id, 'complaint', 'Shikoyatingiz ko‘rib chiqildi',
    case when p_status = 'resolved' then 'Tasdiqlandi.' else 'Rad etildi.' end || coalesce(' ' || nullif(c.admin_note, ''), ''), '/mening');
end $$;

create or replace function public.dw_admin_stats() returns json
language plpgsql stable security definer set search_path = public as $$
declare me dw_profiles := dw_require_admin();
begin
  return json_build_object(
    'users', (select count(*) from dw_profiles),
    'admins', (select count(*) from dw_profiles where role = 'admin'),
    'blocked', (select count(*) from dw_profiles where blocked),
    'jobs_open', (select count(*) from dw_jobs where status = 'open'),
    'acceptances', (select count(*) from dw_acceptances),
    'fees', (select coalesce(-sum(amount), 0) from dw_tx where kind = 'fee'),
    'complaints_new', (select count(*) from dw_complaints where status = 'new'),
    'tickets_unread', (select count(*) from dw_tickets where unread_admin and status <> 'closed'));
end $$;

-- ---------- permissions on functions ----------
-- Only our own dw_ functions: other functions in this schema belong to the older app.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'dw\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
grant execute on function public.dw_public_settings() to anon, authenticated;
grant execute on function
  public.dw_update_profile(text, text, text, text), public.dw_apply_referral(text),
  public.dw_create_job(text, text, text, int, date, int), public.dw_close_job(uuid), public.dw_accept_job(uuid),
  public.dw_confirm_done(uuid), public.dw_contact(uuid), public.dw_send_message(uuid, text), public.dw_mark_chat_read(uuid),
  public.dw_my_chats(), public.dw_mark_notifications_read(bigint[]), public.dw_save_push_sub(text, text, text),
  public.dw_delete_push_sub(text), public.dw_add_review(uuid, int, text), public.dw_add_complaint(uuid, text, text),
  public.dw_ticket_create(text, text, text), public.dw_ticket_reply(uuid, text), public.dw_ticket_status(uuid, text),
  public.dw_ticket_assign(uuid), public.dw_ticket_read(uuid),
  public.dw_faq_upsert(uuid, text, text, text), public.dw_faq_status(uuid, text), public.dw_faq_delete(uuid), public.dw_faq_move(uuid, int),
  public.dw_admin_set_blocked(uuid, boolean), public.dw_admin_set_role(uuid, text, text), public.dw_admin_unlock(uuid),
  public.dw_admin_adjust_balance(uuid, int, text), public.dw_admin_review_hidden(uuid, boolean),
  public.dw_admin_complaint(uuid, text, text), public.dw_admin_stats(),
  public.dw_is_admin(), public.dw_is_party(uuid)
to authenticated;
grant execute on function public.dw_is_admin(), public.dw_is_party(uuid) to anon;

-- ---------- starter FAQ ----------
insert into public.dw_faq (category, question, answer, status, position, published_at) values
 ('Umumiy', 'Daywork nima?', 'Kunlik va vaqtinchalik ish uchun platforma: ish beruvchi zayavka qoldiradi, ishchi mosini tanlab qabul qiladi va ish beruvchi bilan chatda kelishadi. Ish haqi to‘g‘ridan-to‘g‘ri, ilovadan tashqarida to‘lanadi.', 'published', 1, now()),
 ('Umumiy', 'Kimlar foydalana oladi?', '18 yoshdan 40 yoshgacha bo‘lgan, O‘zbekiston telefon raqamiga ega foydalanuvchilar.', 'published', 2, now()),
 ('Hisob va xavfsizlik', 'Parolimni unutdim. Nima qilaman?', 'Kirish sahifasida “Parolni unutdingizmi?” tugmasini bosing, telefon raqamingizga kelgan SMS kodni kiriting va yangi parol o‘rnating.', 'published', 3, now()),
 ('Hisob va xavfsizlik', 'Hisobim qulflanib qoldi.', '5 marta noto‘g‘ri parol kiritilsa, hisob 15 daqiqaga qulflanadi. Kuting yoki parolni tiklang. Muammo davom etsa, murojaat qoldiring.', 'published', 4, now()),
 ('To‘lov va balans', 'Xizmat haqi qancha?', 'Ishchi har bir ishni qabul qilganda balansidan 2 000 so‘m yechiladi. Bitta e’londa bir nechta ishchi qabul qilsa, har biridan alohida yechiladi. Zayavka joylash bepul.', 'published', 5, now()),
 ('To‘lov va balans', 'Balansni qanday to‘ldiraman?', 'Yordam bo‘limida “To‘lov va balans” mavzusida murojaat qoldiring. Administrator to‘lovni tasdiqlagach, summa balansingizga qo‘shiladi.', 'published', 6, now()),
 ('Reyting va shikoyatlar', 'Shikoyatimni kim ko‘radi?', 'Shikoyatlarni faqat administratorlar ko‘radi. Tasdiqlangan shikoyatlar soni foydalanuvchining ommaviy profilida ko‘rsatiladi.', 'published', 7, now());
