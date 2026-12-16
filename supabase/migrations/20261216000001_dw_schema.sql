-- Daywork: tables, row level security and helpers.
-- Everything uses the dw_ prefix so it lives next to the older mk_* tables without touching them.

-- ---------- settings (server-only; no policies => only service role / definer functions) ----------
create table public.dw_settings (key text primary key, value text not null);
alter table public.dw_settings enable row level security;
insert into public.dw_settings (key, value) values
  ('accept_fee', '2000'),        -- so'm, charged to the worker for every accepted job
  ('referral_bonus', '5000'),
  ('max_open_jobs', '5'),
  ('sms_demo', 'false');         -- true => SMS code is always 1234 (only for testing)

-- ---------- profiles ----------
create table public.dw_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^MK[0-9]{6}$'),
  phone text not null unique check (phone ~ '^\+998[0-9]{9}$'),
  name text not null check (char_length(name) between 2 and 60),
  birth date,
  region text not null,
  district text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  admin_title text,
  balance integer not null default 0,
  completed integer not null default 0,
  blocked boolean not null default false,
  must_change_pw boolean not null default false,
  referral_used boolean not null default false,
  notify_scope text not null default 'region' check (notify_scope in ('district', 'region', 'off')),
  failed integer not null default 0,
  lock_until timestamptz,
  created_at timestamptz not null default now()
);
alter table public.dw_profiles enable row level security;

create or replace function public.dw_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from dw_profiles where id = auth.uid() and role = 'admin' and not blocked)
$$;

create policy "own profile or admin" on public.dw_profiles for select to authenticated
  using (id = auth.uid() or public.dw_is_admin());

-- Public, phone-free view of people (used for names on cards, profiles, leaderboards).
create view public.dw_people as
  select id, code, name, region, district, role, admin_title, completed, blocked, created_at from public.dw_profiles;

-- ---------- jobs ----------
create table public.dw_jobs (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.dw_profiles(id) on delete cascade,
  type text not null,
  title text not null check (char_length(title) between 3 and 100),
  description text not null default '' check (char_length(description) <= 1000),
  pay integer not null check (pay between 1000 and 100000000),
  date date not null,
  region text not null,
  district text not null,
  slots integer not null check (slots between 1 and 50),
  taken integer not null default 0,
  status text not null default 'open' check (status in ('open', 'closed', 'cancelled')),
  created_at timestamptz not null default now()
);
create index on public.dw_jobs (status, region, district, created_at desc);
alter table public.dw_jobs enable row level security;
create policy "jobs are public" on public.dw_jobs for select to anon, authenticated
  using (status <> 'cancelled' or employer_id = auth.uid() or public.dw_is_admin());

-- ---------- acceptances (worker took a place on a job) ----------
create table public.dw_acceptances (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.dw_jobs(id) on delete cascade,
  worker_id uuid not null references public.dw_profiles(id) on delete cascade,
  employer_id uuid not null references public.dw_profiles(id) on delete cascade,
  fee integer not null,
  worker_done boolean not null default false,
  employer_done boolean not null default false,
  status text not null default 'active' check (status in ('active', 'done')),
  created_at timestamptz not null default now(),
  done_at timestamptz,
  unique (job_id, worker_id)
);
create index on public.dw_acceptances (worker_id);
create index on public.dw_acceptances (employer_id);
alter table public.dw_acceptances enable row level security;

create or replace function public.dw_is_party(acc uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from dw_acceptances a where a.id = acc and auth.uid() in (a.worker_id, a.employer_id))
$$;

create policy "parties or admin" on public.dw_acceptances for select to authenticated
  using (auth.uid() in (worker_id, employer_id) or public.dw_is_admin());

-- ---------- chat ----------
create table public.dw_messages (
  id bigint generated always as identity primary key,
  acceptance_id uuid not null references public.dw_acceptances(id) on delete cascade,
  sender_id uuid references public.dw_profiles(id) on delete set null, -- null = system message
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index on public.dw_messages (acceptance_id, id);
alter table public.dw_messages enable row level security;
create policy "chat parties or admin" on public.dw_messages for select to authenticated
  using (public.dw_is_party(acceptance_id) or public.dw_is_admin());

-- ---------- money ----------
create table public.dw_tx (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.dw_profiles(id) on delete cascade,
  kind text not null check (kind in ('fee', 'topup', 'referral', 'admin')),
  amount integer not null,
  note text not null,
  job_id uuid references public.dw_jobs(id) on delete set null,
  created_by uuid references public.dw_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.dw_tx (user_id, created_at desc);
alter table public.dw_tx enable row level security;
create policy "own tx or admin" on public.dw_tx for select to authenticated
  using (user_id = auth.uid() or public.dw_is_admin());

-- ---------- reviews & complaints ----------
create table public.dw_reviews (
  id uuid primary key default gen_random_uuid(),
  acceptance_id uuid not null references public.dw_acceptances(id) on delete cascade,
  job_id uuid not null references public.dw_jobs(id) on delete cascade,
  author_id uuid not null references public.dw_profiles(id) on delete cascade,
  target_id uuid not null references public.dw_profiles(id) on delete cascade,
  target_role text not null check (target_role in ('worker', 'employer')),
  stars integer not null check (stars between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  unique (acceptance_id, author_id)
);
create index on public.dw_reviews (target_id);
alter table public.dw_reviews enable row level security;
create policy "visible reviews" on public.dw_reviews for select to anon, authenticated
  using (not hidden or author_id = auth.uid() or public.dw_is_admin());

create table public.dw_complaints (
  id uuid primary key default gen_random_uuid(),
  acceptance_id uuid not null references public.dw_acceptances(id) on delete cascade,
  job_id uuid not null references public.dw_jobs(id) on delete cascade,
  author_id uuid not null references public.dw_profiles(id) on delete cascade,
  target_id uuid not null references public.dw_profiles(id) on delete cascade,
  reason text not null,
  text text not null check (char_length(text) between 10 and 500),
  status text not null default 'new' check (status in ('new', 'resolved', 'rejected')),
  admin_note text not null default '',
  handled_by uuid references public.dw_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.dw_complaints enable row level security;
create policy "author or admin" on public.dw_complaints for select to authenticated
  using (author_id = auth.uid() or public.dw_is_admin());

-- Public rating summary per person (hidden reviews and blocked authors excluded).
create view public.dw_person_stats as
  select p.id,
    coalesce(avg(r.stars), 0)::float as avg, count(r.id)::int as count,
    coalesce(avg(r.stars) filter (where r.target_role = 'worker'), 0)::float as worker_avg,
    (count(r.id) filter (where r.target_role = 'worker'))::int as worker_count,
    coalesce(avg(r.stars) filter (where r.target_role = 'employer'), 0)::float as employer_avg,
    (count(r.id) filter (where r.target_role = 'employer'))::int as employer_count,
    (select count(*) from public.dw_complaints c where c.target_id = p.id and c.status = 'resolved')::int as confirmed_complaints
  from public.dw_profiles p
  left join public.dw_reviews r on r.target_id = p.id and not r.hidden
    and not exists (select 1 from public.dw_profiles a where a.id = r.author_id and a.blocked)
  where not p.blocked
  group by p.id;

-- ---------- support ----------
create table public.dw_tickets (
  id uuid primary key default gen_random_uuid(),
  number integer generated always as identity (start with 1001) unique,
  user_id uuid not null references public.dw_profiles(id) on delete cascade,
  category text not null,
  subject text not null check (char_length(subject) between 5 and 100),
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  assigned_to uuid references public.dw_profiles(id) on delete set null,
  unread_user boolean not null default false,
  unread_admin boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.dw_tickets enable row level security;
create policy "owner or admin" on public.dw_tickets for select to authenticated
  using (user_id = auth.uid() or public.dw_is_admin());

create table public.dw_ticket_messages (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.dw_tickets(id) on delete cascade,
  author_id uuid references public.dw_profiles(id) on delete set null,
  from_admin boolean not null,
  body text not null check (char_length(body) between 2 and 1000),
  created_at timestamptz not null default now()
);
alter table public.dw_ticket_messages enable row level security;
create policy "ticket owner or admin" on public.dw_ticket_messages for select to authenticated
  using (public.dw_is_admin() or exists (select 1 from public.dw_tickets t where t.id = ticket_id and t.user_id = auth.uid()));

create table public.dw_faq (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  question text not null check (char_length(question) between 5 and 200),
  answer text not null check (char_length(answer) between 10 and 2000),
  status text not null default 'draft' check (status in ('draft', 'published')),
  position integer not null default 0,
  author_id uuid references public.dw_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
alter table public.dw_faq enable row level security;
create policy "published faq or admin" on public.dw_faq for select to anon, authenticated
  using (status = 'published' or public.dw_is_admin());

-- ---------- notifications & web push ----------
create table public.dw_notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.dw_profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  link text not null default '/',
  created_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz
);
create index on public.dw_notifications (user_id, id desc);
create index on public.dw_notifications (created_at) where pushed_at is null;
alter table public.dw_notifications enable row level security;
create policy "own notifications" on public.dw_notifications for select to authenticated using (user_id = auth.uid());

create table public.dw_push_subs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.dw_profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.dw_push_subs enable row level security; -- server only

-- ---------- one-time codes (server only) ----------
create table public.dw_otp (
  id bigint generated always as identity primary key,
  phone text not null,
  purpose text not null check (purpose in ('register', 'reset')),
  code_hash text not null,
  attempts integer not null default 0,
  consumed boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index on public.dw_otp (phone, created_at desc);
alter table public.dw_otp enable row level security;

-- ---------- grants ----------
revoke all on public.dw_settings, public.dw_push_subs, public.dw_otp from anon, authenticated;
-- The views run as their owner, so they must stay read-only for API users.
revoke all on public.dw_people, public.dw_person_stats from anon, authenticated;
grant select on public.dw_people, public.dw_person_stats to anon, authenticated;

-- Live updates for chat, notifications and support threads.
alter publication supabase_realtime add table public.dw_messages, public.dw_notifications, public.dw_ticket_messages;
