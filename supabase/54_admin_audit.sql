-- ── A record of what an admin did ─────────────────────────────────────────
--
-- Approvals, takedowns and payouts all happen on somebody's say-so, and
-- until now nothing wrote down whose. That matters least on the day it
-- happens and most six months later, when a church asks why it was
-- rejected or an organiser asks when their money went.
--
-- WHY THE CLIENT CANNOT WRITE THIS
--
-- A log the admin page fills in by hand is a log that is wrong the moment
-- somebody forgets a call, and forgeable by anyone who can reach the
-- table. So there is no insert policy at all. The only way in is
-- log_admin_action(), which is security definer and stamps auth.uid()
-- itself -- an admin cannot write an entry naming somebody else, and
-- cannot write one at all without being an admin.
--
-- Read-only afterwards, by design: no update policy and no delete policy.
-- A record that can be edited is not a record.

create table if not exists admin_actions (
  id          uuid primary key default gen_random_uuid(),

  -- Who. Not deleted with the account: the point of the log is to survive
  -- the people in it, so this keeps the id even if the admin is gone.
  admin_id    uuid not null references auth.users (id) on delete set null,

  -- What, as a short stable name: 'church.approve', 'church.reject',
  -- 'report.dismiss', 'account.suspend', 'payout.send'. Dotted so the list
  -- can be filtered by its first half.
  action      text not null,

  -- What it was done to. target_type is free text rather than a check
  -- constraint so a new kind of action does not need a migration to be
  -- recordable; target_id is text for the same reason reports.target_id is.
  target_type text,
  target_id   text,

  -- Anything worth keeping that is not the above: the reason typed into a
  -- rejection, the amount of a payout, the length of a suspension.
  detail      jsonb not null default '{}'::jsonb,

  created_at  timestamptz not null default now()
);

create index if not exists admin_actions_created_idx
  on admin_actions (created_at desc);
create index if not exists admin_actions_target_idx
  on admin_actions (target_type, target_id);

comment on table admin_actions is
  'Who did what, and when. Written only by log_admin_action(); there is no '
  'insert, update or delete policy, because a record that can be edited is '
  'not a record.';

-- ── Writing one ───────────────────────────────────────────────────────────
-- security definer so it can insert where the caller cannot, and so the
-- admin_id is the caller's real identity rather than whatever they passed.
create or replace function log_admin_action(
  p_action      text,
  p_target_type text default null,
  p_target_id   text default null,
  p_detail      jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  if not is_admin() then
    raise exception 'not an admin';
  end if;
  insert into admin_actions (admin_id, action, target_type, target_id, detail)
  values (auth.uid(), p_action, p_target_type, p_target_id,
          coalesce(p_detail, '{}'::jsonb))
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function log_admin_action(text, text, text, jsonb) from public;
grant execute on function log_admin_action(text, text, text, jsonb) to authenticated;

-- ── Reading it ────────────────────────────────────────────────────────────
alter table admin_actions enable row level security;

drop policy if exists admin_actions_select on admin_actions;
create policy admin_actions_select on admin_actions
  for select using (is_admin());

-- Deliberately no insert, update or delete policy. See the note above.

-- ── What needs attention, in one question ─────────────────────────────────
--
-- The admin home shows three counts. Asking for three of them separately
-- is three round trips before anything is on screen, and each one would
-- need its own permission reasoning; this is one call that answers them
-- all and ends in is_admin() like the other admin views.
create or replace function admin_counts()
returns table (
  churches_pending bigint,
  reports_open     bigint,
  payouts_ready    bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from profiles
      where verification_status = 'pending'),
    (select count(*) from reports
      where status = 'open'),
    (select count(*) from payouts_due
      where is_due and payable > 0)
  where is_admin();
$$;

revoke all on function admin_counts() from public;
grant execute on function admin_counts() to authenticated;

do $$ begin
  if exists (select 1 from pg_proc where proname = 'mark_applied') then
    perform mark_applied('54_admin_audit.sql');
  end if;
end $$;
