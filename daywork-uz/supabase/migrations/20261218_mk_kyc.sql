-- Ro'yxatdan o'tishdagi oferta roziligi + e'lon/qabul oldidagi oxirgi yuz tekshiruvi natijasi (admin bazasi).
-- Yuz rasmi saqlanmaydi: biometrik ma'lumot O'zbekiston hududidagi serverda saqlanishi shart.
create table if not exists mk_kyc (
  account_id text primary key references mk_accounts(id) on delete cascade,
  full_name text not null,
  phone text not null default '',
  email text not null default '',
  birth_date date,
  region text not null default '',
  district text not null default '',
  offer_version text not null,
  offer_accepted_at timestamptz not null,
  face_passed boolean not null default false,
  face_method text not null default '',
  face_checked_at timestamptz,
  platform text not null default '',
  user_agent text not null default '',
  status text not null default 'yangi' check (status in ('yangi','tasdiqlangan','rad_etilgan')),
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table mk_kyc enable row level security;
revoke all on mk_kyc from anon, authenticated;
