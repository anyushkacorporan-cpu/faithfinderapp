-- ── Suspending an account ────────────────────────────────────────────────
--
-- The Terms have promised this since launch: "We may suspend or terminate
-- your account if you violate these Terms". Nothing in the app or the
-- database could do it. The only lever was deleting individual posts through
-- Reports, which does nothing about whoever is writing them.
--
-- WHAT A SUSPENSION IS
--
-- One column, suspended_until, and three readings of it:
--
--   null                  the normal state
--   a date in the future  suspended, and it lifts itself when that passes
--   'infinity'            banned
--
-- One mechanism rather than two. A ban is a suspension with no end, which
-- means there is one rule to reason about, one function to get right, and no
-- way for the two to disagree about what an account may do. It also lifts
-- itself: a seven-day suspension needs nobody to remember to undo it.
--
-- WHAT IT DOES
--
-- Read, but not write. A suspended account can sign in and look around, and
-- cannot post, comment, like, follow, create an event or buy a ticket. That
-- is the least destructive thing that actually stops the behaviour, and it
-- is reversible in one click. Locking them out entirely would also stop them
-- reading their own tickets or finding out why, which turns a moderation
-- decision into a support problem.
--
-- WHY RESTRICTIVE POLICIES
--
-- Every write rule in this project has the shape `auth.uid() = owner_id`.
-- The obvious way to add suspension is to edit each one to say
-- `auth.uid() = owner_id and not is_suspended()`. That means dropping and
-- rewriting a dozen working policies, and getting any one of their original
-- conditions subtly wrong opens a hole that nothing would notice.
--
-- A RESTRICTIVE policy is ANDed with whatever permissive policies already
-- exist, so none of them has to be touched or even read. Each one below says
-- one thing and one thing only, and the rules they qualify stay exactly as
-- they were written and tested.

alter table profiles add column if not exists suspended_until  timestamptz;
alter table profiles add column if not exists suspended_reason text;
alter table profiles add column if not exists suspended_at     timestamptz;

comment on column profiles.suspended_until is
  'Null is a normal account. A future timestamp is a suspension that lifts '
  'itself when it passes. ''infinity'' is a ban. Written only by '
  'suspend_account() and lift_suspension(); guard_suspension() reverts any '
  'other attempt, including the account''s own.';

create index if not exists profiles_suspended_idx
  on profiles (suspended_until) where suspended_until is not null;


-- ── Is the caller suspended? ─────────────────────────────────────────────
--
-- security definer so it can read profiles without the policies below
-- calling back into themselves, exactly as is_admin() reads admins.
--
-- `> now()` is what makes a suspension expire on its own, and it is why
-- 'infinity' is a ban rather than a special case anybody has to remember.
create or replace function is_suspended()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from profiles
     where id = auth.uid()
       and suspended_until is not null
       and suspended_until > now()
  );
$$;

revoke all on function is_suspended() from public;
grant execute on function is_suspended() to authenticated;

-- Readable by the account it is about, so the app can say why and until
-- when rather than failing silently. Nobody else's suspension is any of
-- your business, so this is not on the public profile view.
create or replace function my_suspension()
returns table (until timestamptz, reason text, since timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select suspended_until, suspended_reason, suspended_at
    from profiles
   where id = auth.uid()
     and suspended_until is not null
     and suspended_until > now();
$$;

revoke all on function my_suspension() from public;
grant execute on function my_suspension() to authenticated;


-- ── What a suspended account cannot do ───────────────────────────────────
--
-- One restrictive policy per table, each ANDed with the rules already
-- there. Inserts only: a suspended account may still DELETE its own posts,
-- which is a thing we want to stay possible, and editing an existing post
-- is covered by the freeze further down.

do $$
declare t text;
begin
  foreach t in array array[
    'posts', 'comments', 'post_likes', 'comment_likes',
    'connections', 'events', 'tickets', 'event_invites', 'church_photos'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists %I on %I', t || '_not_suspended', t);
      execute format(
        'create policy %I on %I as restrictive for insert '
        'to authenticated with check (not is_suspended())',
        t || '_not_suspended', t);
    end if;
  end loop;
end $$;

-- church_profiles is an UPDATE, not an insert: the row is created by
-- grant_church_claim when a claim is approved, and the church edits it
-- afterwards. A suspended church that could still rewrite its own public
-- page is the same hole as the bio freeze below, one level up -- the page a
-- church controls is read by more people than its profile is.
alter table church_profiles enable row level security;
drop policy if exists church_profiles_not_suspended on church_profiles;
create policy church_profiles_not_suspended on church_profiles
  as restrictive for update
  to authenticated using (not is_suspended());

-- Deliberately NOT on `reports`. Someone who has been suspended for
-- arguing can still be the person who spots something that genuinely needs
-- taking down, and a moderation tool that silences reports loses more than
-- it gains.
--
-- AND NOT ENOUGH ON `tickets`, WHICH IS WORTH KNOWING. The policy above
-- stops a FREE registration, because the phone inserts those itself. A PAID
-- ticket is inserted by the payments function as the service role, which
-- bypasses RLS entirely -- so the check for that one lives in
-- functions/payments/index.ts, before the card is charged. Two places,
-- because there are genuinely two roads in; see 48_ticket_mail_queue.sql,
-- which had to solve the same split.


-- ── What a suspended account cannot change ───────────────────────────────
--
-- A blanket block on updating profiles would also block notification
-- preferences and the privacy toggles, which are nobody's business but
-- theirs and have nothing to do with why they were suspended. It would also
-- break the first-sign-in sync.
--
-- So the public fields freeze and the rest stays writable. The point is
-- that a suspended account cannot keep talking by moving the abuse into its
-- own bio or display name, which is exactly where it would go next.
create or replace function guard_suspension()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Nobody suspends themselves, and nobody un-suspends themselves. Same
  -- exemptions as guard_verification_status: the service role and the SQL
  -- editor have no auth.uid(), and an admin is who is supposed to be doing
  -- this -- through suspend_account(), which is security definer and so
  -- arrives here as the owner anyway.
  if (new.suspended_until  is distinct from old.suspended_until
      or new.suspended_reason is distinct from old.suspended_reason
      or new.suspended_at  is distinct from old.suspended_at)
     and auth.uid() is not null
     and not is_admin()
  then
    new.suspended_until  := old.suspended_until;
    new.suspended_reason := old.suspended_reason;
    new.suspended_at     := old.suspended_at;
  end if;

  -- The freeze. Read off OLD, so the suspension that counts is the one
  -- already recorded and not one being set in this same statement.
  if old.suspended_until is not null and old.suspended_until > now()
     and auth.uid() is not null and not is_admin()
  then
    new.first_name    := old.first_name;
    new.last_name     := old.last_name;
    new.church_name   := old.church_name;
    new.bio           := old.bio;
    new.location      := old.location;
    new.profile_photo := old.profile_photo;
    new.cover_photo   := old.cover_photo;
    new.website       := old.website;
    new.life_verse    := old.life_verse;
    new.life_verse_ref := old.life_verse_ref;
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard_suspension on profiles;
create trigger profiles_guard_suspension before update on profiles
  for each row execute function guard_suspension();


-- ── Doing it ─────────────────────────────────────────────────────────────

create or replace function suspend_account(
  p_user_id uuid,
  p_days    integer,      -- null means permanent
  p_reason  text
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  ends_at timestamptz;
begin
  if not is_admin() then
    raise exception 'not an admin';
  end if;
  -- Locking yourself out of the dashboard is a mistake nobody recovers from
  -- without the SQL editor.
  if p_user_id = auth.uid() then
    raise exception 'you cannot suspend your own account';
  end if;
  if exists (select 1 from admins where user_id = p_user_id) then
    raise exception 'that account is an administrator. Remove it from the '
      'admins table first, deliberately, if that is really what you mean.';
  end if;
  if not exists (select 1 from profiles where id = p_user_id) then
    raise exception 'no such account';
  end if;
  -- Shown to them, so it is required and has to be a sentence.
  if coalesce(trim(coalesce(p_reason, '')), '') = '' then
    raise exception 'a suspension needs a reason: the account is shown it';
  end if;
  if p_days is not null and p_days < 1 then
    raise exception 'a suspension is at least a day, or permanent';
  end if;

  ends_at := case when p_days is null then 'infinity'::timestamptz
                  else now() + (p_days || ' days')::interval end;

  update profiles
     set suspended_until  = ends_at,
         suspended_reason = trim(p_reason),
         suspended_at     = now()
   where id = p_user_id;

  return ends_at;
end;
$$;

create or replace function lift_suspension(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'not an admin';
  end if;
  update profiles
     set suspended_until  = null,
         suspended_reason = null,
         suspended_at     = null
   where id = p_user_id;
end;
$$;

revoke all on function suspend_account(uuid, integer, text) from public;
revoke all on function lift_suspension(uuid) from public;
grant execute on function suspend_account(uuid, integer, text) to authenticated;
grant execute on function lift_suspension(uuid) to authenticated;


-- ── Money owed to a suspended organiser ──────────────────────────────────
--
-- Their ticket holders keep their tickets and the event goes ahead: the
-- people who bought are not the people who did anything wrong, and
-- cancelling on them cannot be undone if the suspension turns out to be a
-- mistake.
--
-- But the money waits. Paying out to an account you have just suspended is
-- the one thing that should not happen automatically, and a payout cannot
-- be pulled back once Stripe has sent it.
--
-- A view rather than a change to payouts_due, which is forty lines this does
-- not need to restate and risk getting wrong. The admin page joins it; the
-- connect function checks it before releasing anything.
create or replace view suspended_organizers as
  select p.id    as organizer_id,
         p.suspended_until,
         p.suspended_reason
    from profiles p
   where p.suspended_until is not null
     and p.suspended_until > now()
     and is_admin();

grant select on public.suspended_organizers to authenticated;

do $$ begin
  if exists (select 1 from pg_proc where proname = 'mark_applied') then
    perform mark_applied('60_suspension.sql');
  end if;
end $$;
