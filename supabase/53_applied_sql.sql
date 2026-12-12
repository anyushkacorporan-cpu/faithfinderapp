-- ── Which of these files has this database actually had? ──────────────────
--
-- There was no answer to that. 52 SQL files, run by hand in the SQL editor,
-- with nothing recording which ones landed -- which is how
-- 50_admin_reads_tickets.sql sat unrun for days while the Payouts screen
-- showed $0.00 and everybody assumed it had been applied.
--
-- This is the smallest thing that fixes it. Two tables and a view:
--
--   known_sql    every migration file that exists in the repo
--   applied_sql  the ones this database has had
--   pending_sql  the difference -- i.e. what to paste next
--
-- So from now on the question is one query:
--
--     select * from pending_sql;
--
-- Nothing is generated and nothing is magic: each migration ends with a
-- line that records itself, and this file carries the catalogue. If a new
-- file appears in the repo, re-running THIS file adds it to the catalogue
-- without disturbing anything already recorded.
--
-- Deliberately not the Supabase CLI. `supabase db push` does all of this
-- properly and tracks it without being asked -- but it needs the CLI
-- installed, and on macOS 11.7.11 that is a fight (Homebrew has dropped Big
-- Sur), it wants the database password at a terminal, and all 51 existing
-- files would need baselining first. A large amount of difficult work to
-- answer a question that two tables answer. Worth revisiting the day there
-- is a staging database or a second developer, because at that point
-- "which files has THAT database had?" has no answer again.
--
-- Safe to run as many times as you like.

-- ── The catalogue ─────────────────────────────────────────────────────────
create table if not exists known_sql (
  filename  text primary key,
  added_at  timestamptz not null default now()
);

comment on table known_sql is
  'Every migration file in supabase/. Seeded by 53_applied_sql.sql; '
  're-running that file tops the list up. One-off repair scripts are not '
  'listed, because they are not things a database is ever missing.';

-- ── What this database has had ────────────────────────────────────────────
create table if not exists applied_sql (
  filename    text primary key,
  applied_at  timestamptz not null default now()
);

comment on table applied_sql is
  'Which migrations have been run here. Written by mark_applied(), which '
  'the last line of each migration calls.';

-- ── Recording one ─────────────────────────────────────────────────────────
-- Called by the last line of a migration. Adds it to the catalogue too, so
-- a file that records itself can never be missing from the list it is
-- compared against.
create or replace function mark_applied(p_filename text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into known_sql (filename) values (p_filename)
    on conflict (filename) do nothing;
  insert into applied_sql (filename) values (p_filename)
    on conflict (filename) do update set applied_at = now();
$$;

revoke all on function mark_applied(text) from public;

-- ── What is outstanding ───────────────────────────────────────────────────
create or replace view pending_sql as
  select k.filename
  from known_sql k
  left join applied_sql a on a.filename = k.filename
  where a.filename is null
  order by k.filename;

comment on view pending_sql is
  'Migrations this database has not had. Paste the files it lists, in this '
  'order. Empty means up to date.';

-- The view reads as whoever asks, so it cannot become a way around the
-- policies below. The SQL editor connects as the database owner and
-- bypasses row-level security anyway, which is why this still answers
-- there whatever the policies say.
alter view pending_sql set (security_invoker = on);

-- ── The catalogue, as of this file ────────────────────────────────────────
insert into known_sql (filename) values
  ('01_churches.sql'), ('02_church_photos.sql'), ('03_profiles.sql'),
  ('04_dev_autoconfirm.sql'), ('06_moderation.sql'), ('07_posts.sql'),
  ('08_avatars.sql'), ('09_connections.sql'), ('10_events.sql'),
  ('11_payments.sql'), ('12_post_images.sql'), ('13_notifications.sql'),
  ('14_fix_like_counts.sql'), ('15_notification_prefs.sql'),
  ('16_saved_and_hidden.sql'), ('17_more_notifications.sql'),
  ('18_processing_fee.sql'), ('19_security_advisor.sql'),
  ('20_function_search_path.sql'), ('21_data_api_grants.sql'),
  ('22_saved_churches.sql'), ('23_church_photos_editable.sql'),
  ('24_search_performance.sql'), ('25_church_profile_cover.sql'),
  ('26_stripe_connect.sql'), ('27_waitlist.sql'),
  ('28_waitlist_welcome.sql'), ('29_waitlist_unsubscribe.sql'),
  ('30_admin.sql'), ('31_fee_change.sql'), ('32_refunds.sql'),
  ('33_payouts.sql'), ('34_payout_business_days.sql'), ('35_claims.sql'),
  ('36_free_tickets_only.sql'), ('37_event_fees_server_side.sql'),
  ('38_update_policies.sql'), ('39_author_identity.sql'),
  ('40_drop_reopened_policy.sql'), ('41_event_timezone.sql'),
  ('42_registration_window.sql'), ('43_event_change_log.sql'),
  ('44_checkin.sql'), ('45_spatial_ref_sys_note.sql'),
  ('46_tickets_per_user.sql'), ('47_checkin_detail.sql'),
  ('48_ticket_mail_queue.sql'), ('49_refund_mail.sql'),
  ('50_admin_reads_tickets.sql'), ('51_banner_crop.sql')
on conflict (filename) do nothing;

-- ── Backfill ──────────────────────────────────────────────────────────────
--
-- Everything up to 49 is recorded as applied, on the evidence rather than
-- on trust: the app signs in, lists churches, sells a ticket, sends a
-- notification and releases a payout, and none of that is possible unless
-- those files ran. 50 onwards is left out on purpose -- those are the ones
-- actually in doubt, so they stay in pending_sql until each records itself.
insert into applied_sql (filename) values
  ('01_churches.sql'), ('02_church_photos.sql'), ('03_profiles.sql'),
  ('04_dev_autoconfirm.sql'), ('06_moderation.sql'), ('07_posts.sql'),
  ('08_avatars.sql'), ('09_connections.sql'), ('10_events.sql'),
  ('11_payments.sql'), ('12_post_images.sql'), ('13_notifications.sql'),
  ('14_fix_like_counts.sql'), ('15_notification_prefs.sql'),
  ('16_saved_and_hidden.sql'), ('17_more_notifications.sql'),
  ('18_processing_fee.sql'), ('19_security_advisor.sql'),
  ('20_function_search_path.sql'), ('21_data_api_grants.sql'),
  ('22_saved_churches.sql'), ('23_church_photos_editable.sql'),
  ('24_search_performance.sql'), ('25_church_profile_cover.sql'),
  ('26_stripe_connect.sql'), ('27_waitlist.sql'),
  ('28_waitlist_welcome.sql'), ('29_waitlist_unsubscribe.sql'),
  ('30_admin.sql'), ('31_fee_change.sql'), ('32_refunds.sql'),
  ('33_payouts.sql'), ('34_payout_business_days.sql'), ('35_claims.sql'),
  ('36_free_tickets_only.sql'), ('37_event_fees_server_side.sql'),
  ('38_update_policies.sql'), ('39_author_identity.sql'),
  ('40_drop_reopened_policy.sql'), ('41_event_timezone.sql'),
  ('42_registration_window.sql'), ('43_event_change_log.sql'),
  ('44_checkin.sql'), ('45_spatial_ref_sys_note.sql'),
  ('46_tickets_per_user.sql'), ('47_checkin_detail.sql'),
  ('48_ticket_mail_queue.sql'), ('49_refund_mail.sql')
on conflict (filename) do nothing;

-- ── Access ────────────────────────────────────────────────────────────────
-- Nobody using the app has any business reading these, so: admins only.
-- 19_security_advisor.sql exists because tables without RLS are a hole, and
-- these are no exception just because they hold filenames.
-- ── 50 and 51, by evidence rather than by assumption ──────────────────────
--
-- These two are not in the backfill above, because they are the ones
-- actually in doubt. But each of them ends with a self-recording line that
-- is guarded on mark_applied() existing -- so if they were pasted BEFORE
-- this file, as they were on the first database to get all three, that line
-- correctly did nothing and they look outstanding when they are not.
--
-- So look for what they do rather than take anybody's word: 50 creates a
-- policy, 51 adds a column. If the work is there, record it. If it is not,
-- this does nothing and pending_sql goes on asking for them, which is the
-- answer that keeps being useful.
do $$
begin
  if exists (select 1 from pg_policies
             where tablename = 'tickets' and policyname = 'tickets_select_admin') then
    perform mark_applied('50_admin_reads_tickets.sql');
  end if;
  if exists (select 1 from information_schema.columns
             where table_name = 'events' and column_name = 'banner_crop') then
    perform mark_applied('51_banner_crop.sql');
  end if;
end $$;

alter table known_sql   enable row level security;
alter table applied_sql enable row level security;

drop policy if exists known_sql_admin on known_sql;
create policy known_sql_admin on known_sql
  for select using (is_admin());

drop policy if exists applied_sql_admin on applied_sql;
create policy applied_sql_admin on applied_sql
  for select using (is_admin());

-- And this file records itself, like every one after it.
select mark_applied('53_applied_sql.sql');
