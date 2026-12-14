-- ── Mail about an account, rather than about an event ────────────────────
--
-- Three things happened and nobody was told by email.
--
-- 1. A church claim or registration was answered. The app promises an answer
--    "within 3 to 5 business days" in four places, and the answer arrived as
--    an in-app notification and nothing else (notify_verification,
--    17_more_notifications.sql). Somebody who submitted a claim and closed
--    the app found out when they next opened it. For a decision they were
--    told to expect by a date, that is the one case where a notification on
--    its own is not enough.
--
-- 2. A payout was released. The organiser found out by looking at their bank.
--
-- 3. An organiser with money waiting and no Stripe account connected could
--    not be nudged at all. The admin page had the button; it alerted "not
--    wired up yet".
--
-- WHY A QUEUE, AGAIN
--
-- Same bargain as ticket_mail_queue in 48 and event_change_log in 43, for the
-- same reason: there is no scheduler on this project. The row is written by a
-- trigger inside the same transaction as the thing it is about, so the email
-- is owed the instant the decision is real and cannot be lost by a function
-- that was not deployed, a browser tab that was closed, or a request that
-- never landed. account-notify sends whatever is unsent, called by whoever is
-- around. A notice is late rather than lost.
--
-- WHY THE ADDRESS IS COPIED IN
--
-- The recipient is written into the row at the moment the decision is made,
-- not looked up at send time. An approval is addressed to the account that
-- asked for it; if that account changes its email afterwards, the answer
-- should still go where the question came from. It also means the row is
-- self-contained, so nothing about who gets this email can be changed later
-- by changing something else.

-- ── Somewhere to put the reason for a refusal ────────────────────────────
--
-- The admin page already asks for one and writes it to admin_actions, which
-- is an audit log nobody outside the dashboard reads. The person who most
-- needs it is the church that was turned down, and the email says "the
-- reason is below" -- so there has to be a reason, and it has to travel with
-- the decision rather than beside it.
alter table profiles add column if not exists verification_note text;

comment on column profiles.verification_note is
  'Why a church claim was refused, written by whoever refused it, in the '
  'same update that set verification_status. Emailed to the church verbatim, '
  'so it is written to be read by them and not as a note to self. Guarded by '
  'guard_verification_status(): an account cannot write its own.';

-- The guard, extended. It already reverts a verification_status that a
-- signed-in non-admin tries to change; the note is the same kind of column
-- and needs the same treatment, or an account could write itself a reason
-- and have FourCircle email it back in our voice.
create or replace function guard_verification_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.verification_status is distinct from old.verification_status
     and auth.uid() is not null
     and not is_admin()
     and not (old.verification_status in ('none', 'rejected')
              and new.verification_status = 'pending')
  then
    new.verification_status := old.verification_status;
  end if;

  -- Nobody writes their own refusal. Same exemptions as above, for the same
  -- reasons: the service role and the SQL editor have no auth.uid(), and an
  -- admin is the one who is supposed to be writing it.
  if new.verification_note is distinct from old.verification_note
     and auth.uid() is not null
     and not is_admin()
  then
    new.verification_note := old.verification_note;
  end if;

  -- Stamped on the way into pending, after the revert above: a status change
  -- that was just put back is not a submission and must not look like one.
  if new.verification_status = 'pending'
     and coalesce(old.verification_status, '') <> 'pending' then
    new.verification_submitted_at := now();
  end if;

  return new;
end $$;


create table if not exists account_mail_queue (
  id          uuid primary key default gen_random_uuid(),

  kind        text not null check (kind in
                ('claim_approved', 'claim_rejected',
                 'payout_sent', 'connect_reminder')),

  -- Who it is about. Kept for the audit trail and for the uniqueness rules
  -- below; the address is what is actually mailed.
  user_id     uuid references auth.users (id) on delete cascade,
  event_id    text references events (id) on delete cascade,

  email       text not null,
  -- Everything the layout needs, resolved now rather than at send time, for
  -- the same reason as the address: the email should say what was true when
  -- the decision was made.
  name        text,
  listed      boolean,
  reason      text,
  event_title text,
  amount      numeric(10,2),

  created_at  timestamptz not null default now(),

  -- Null until it has gone. Claimed before the send, so a retry cannot mail
  -- the same person twice.
  sent_at     timestamptz,
  send_error  text
);

create index if not exists account_mail_queue_unsent_idx
  on account_mail_queue (created_at) where sent_at is null;

-- One payout, one email. The payout trigger fires on any update that lands on
-- 'released', and a retry of a release that already succeeded would otherwise
-- tell somebody twice that their money is on its way.
create unique index if not exists account_mail_queue_payout_once
  on account_mail_queue (event_id) where kind = 'payout_sent';

alter table account_mail_queue enable row level security;

-- Nobody reads this but the server and an admin. It holds email addresses.
drop policy if exists account_mail_queue_admin on account_mail_queue;
create policy account_mail_queue_admin on account_mail_queue
  for all using (is_admin()) with check (is_admin());


-- ── 1 and 2. The answer to a claim ───────────────────────────────────────
create or replace function queue_verification_mail()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  addr text;
begin
  -- Only the move into a decision, and only out of something else: an
  -- approved church whose profile is saved again has not been approved twice.
  if new.verification_status not in ('approved', 'rejected')
     or coalesce(old.verification_status, '') = new.verification_status then
    return new;
  end if;

  select u.email into addr from auth.users u where u.id = new.id;
  -- No address, no email. Not an error: the decision stands either way, and
  -- failing the approval over a missing address would be the worse outcome.
  if coalesce(trim(addr), '') = '' then
    return new;
  end if;

  insert into account_mail_queue (kind, user_id, email, name, listed, reason)
  values (
    case when new.verification_status = 'approved'
         then 'claim_approved' else 'claim_rejected' end,
    new.id, addr,
    coalesce(nullif(trim(coalesce(new.church_name, '')), ''), 'Your church'),
    -- Approvals only, and it is the difference between "people can find you
    -- in the Churches tab" and "we could not place you on the map yet".
    case when new.verification_status = 'approved'
         then new.claimed_church_id is not null else null end,
    -- Refusals only. An approval has no reason to give and the layout
    -- would print an empty row; more to the point, a sentence written
    -- about a refusal must never appear on an approval.
    case when new.verification_status = 'rejected'
         then nullif(trim(coalesce(new.verification_note, '')), '') end
  );
  return new;
end;
$$;

drop trigger if exists profiles_queue_verification_mail on profiles;
create trigger profiles_queue_verification_mail after update on profiles
  for each row execute function queue_verification_mail();


-- ── 3. A payout that has gone ────────────────────────────────────────────
create or replace function queue_payout_mail()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ev   record;
  addr text;
begin
  if new.status <> 'released'
     or coalesce(old.status, '') = 'released' then
    return new;
  end if;

  select e.title, e.organizer_id into ev
    from events e where e.id = new.event_id;
  if ev.organizer_id is null then return new; end if;

  select u.email into addr from auth.users u where u.id = ev.organizer_id;
  if coalesce(trim(addr), '') = '' then return new; end if;

  insert into account_mail_queue (kind, user_id, event_id, email, name,
                                  event_title, amount)
  values ('payout_sent', ev.organizer_id, new.event_id, addr,
          coalesce(nullif(trim(coalesce(ev.title, '')), ''), 'Your event'),
          ev.title, new.amount)
  -- The index above. A second release of the same payout is a retry, not a
  -- second payout, and must not send a second email.
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists event_payouts_queue_mail on event_payouts;
create trigger event_payouts_queue_mail after insert or update on event_payouts
  for each row execute function queue_payout_mail();


-- ── 4. The nudge ─────────────────────────────────────────────────────────
--
-- The only one of the four with no event behind it: an admin looks at the
-- payouts screen, sees money held against an organiser with no connected
-- account, and presses a button. So it is a function rather than a trigger,
-- and it is the one that needs a rate limit -- nothing in the database stops
-- an admin pressing a button twice, and the difference between a reminder and
-- harassment is how often it arrives.
create or replace function queue_connect_reminder(p_event_id text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  ev   record;
  addr text;
  last timestamptz;
begin
  if not is_admin() then
    raise exception 'not an admin';
  end if;

  select e.title, e.organizer_id into ev from events e where e.id = p_event_id;
  if not found or ev.organizer_id is null then
    raise exception 'no such event';
  end if;

  -- Only when it is actually true. A reminder to connect an account, sent to
  -- somebody who has one, reads as a bug in the product.
  if exists (select 1 from stripe_accounts s
              where s.user_id = ev.organizer_id
                and coalesce(trim(s.stripe_account_id), '') <> '') then
    raise exception 'that organiser already has a payout account connected';
  end if;

  select u.email into addr from auth.users u where u.id = ev.organizer_id;
  if coalesce(trim(addr), '') = '' then
    raise exception 'that organiser has no email address';
  end if;

  select max(created_at) into last from account_mail_queue
   where kind = 'connect_reminder' and event_id = p_event_id;
  if last is not null and last > now() - interval '3 days' then
    -- No '--' in the text. The Supabase SQL editor strips what it thinks
    -- are comments before Postgres sees the script, and it does not know
    -- that a '--' inside a string is not one; the string then ends early
    -- and the rest of the line becomes loose SQL.
    raise exception 'they were reminded about this event on %, so give it a few days',
      to_char(last, 'Mon DD');
  end if;

  insert into account_mail_queue (kind, user_id, event_id, email, name,
                                  event_title, amount)
  values ('connect_reminder', ev.organizer_id, p_event_id, addr,
          coalesce(nullif(trim(coalesce(ev.title, '')), ''), 'Your event'),
          ev.title,
          (select d.payable from payouts_due d where d.event_id = p_event_id));
  return addr;
end;
$$;

revoke all on function queue_connect_reminder(text) from public;
grant execute on function queue_connect_reminder(text) to authenticated;

do $$ begin
  if exists (select 1 from pg_proc where proname = 'mark_applied') then
    perform mark_applied('59_account_mail.sql');
  end if;
end $$;
