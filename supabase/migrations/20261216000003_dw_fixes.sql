alter function public.dw_fail(text) set search_path = public;
alter function public.dw_clean(text, int) set search_path = public;
alter function public.dw_fmt_sum(int) set search_path = public;
-- Web push keys are stored in dw_settings (vapid_public, vapid_private, vapid_subject).
-- They are generated per deployment and are NOT kept in git:
--   npx web-push generate-vapid-keys
--   insert into dw_settings (key, value) values ('vapid_public', '...'), ('vapid_private', '...'),
--     ('vapid_subject', 'mailto:you@example.com') on conflict (key) do update set value = excluded.value;

-- This project does not grant table access to API roles by default: read access only, writes go through functions.
grant select on public.dw_profiles, public.dw_acceptances, public.dw_messages, public.dw_tx, public.dw_complaints,
  public.dw_tickets, public.dw_ticket_messages, public.dw_notifications to authenticated;
grant select on public.dw_jobs, public.dw_reviews, public.dw_faq to anon, authenticated;
