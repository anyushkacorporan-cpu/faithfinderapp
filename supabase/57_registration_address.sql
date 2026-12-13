-- ── The address a church types at registration ───────────────────────────
--
-- register-church.tsx asks for an address and marks it required. It never
-- reached the server.
--
-- handleSubmit() calls setUser({ churchName, address, denomination,
-- serviceTimes, website, phone }) and then submitVerification(), which pushes
-- the profile. But toRow() in profileSync.ts sends church_name and phone and
-- nothing else of those -- and profiles had no address column at all, so
-- there was nowhere for it to go. The church filled the field in, pressed
-- submit, and the only person who would ever have read it saw nothing.
--
-- website and denomination are a smaller version of the same thing: the
-- columns have existed since 03_profiles.sql and nothing has ever written to
-- them, so every registration reviewed so far showed "Website —,
-- Denomination —" regardless of what was typed.
--
-- This matters more now than it did last week. Approving a registration
-- creates its directory listing, and a listing needs an address to geocode.
-- Without this the reviewer has to find the church's address themselves, off
-- its website or by writing to ask.
--
-- The app half of the fix is in profileSync.ts: three fields added to toRow()
-- so they go up, and to toUser() so they come back down and a later edit
-- cannot blank them.

alter table profiles add column if not exists address text;

comment on column profiles.address is
  'The street address a church typed when it registered. Churches only -- a '
  'person''s whereabouts is `location`, a free-text "City, ST" that the '
  'show_location toggle governs. This one is the address of a building that '
  'wants to be found, so it is not private in the same way, but nothing '
  'renders it to other users: it exists to be reviewed, and to be geocoded '
  'into a directory listing on approval.';


-- ── The queue, with the address in it ────────────────────────────────────
-- Recreated rather than replaced: create or replace view can only add columns
-- at the end, and claimed_address belongs beside the other things the church
-- said about itself.
drop view if exists pending_claims;

create view pending_claims as
  select
    p.id                                           as profile_id,
    trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, ''))
                                                   as claimant_name,
    u.email                                        as claimant_email,
    p.church_name                                  as claimed_name_typed,
    -- What the church typed. The reviewer checks it on the map before it
    -- becomes a listing, so this is a starting point, not an answer.
    p.address                                      as claimed_address,
    p.phone,
    p.website,
    p.denomination,
    p.claimed_church_id,
    -- What the directory already knows, to check the claim against.
    c.name                                         as directory_name,
    c.address                                      as directory_address,
    c.state                                        as directory_state,
    -- Null means the claim names no row in our directory: a Google result or
    -- a hand-typed church. Approving one of these creates the listing --
    -- see approve_church_registration in 56_church_registration.sql.
    (p.claimed_church_id is null)                  as unmatched,
    -- Already owned by somebody else, so approving will NOT transfer it --
    -- grant_church_claim() leaves an existing claim alone on purpose.
    (cp.claimed_at is not null and cp.claimed_by <> p.id)
                                                   as already_claimed_by_other,
    p.verification_submitted_at                    as submitted_at,
    case when p.verification_submitted_at is null then null
         else add_business_days(p.verification_submitted_at, 5) end
                                                   as answer_due_at
  from profiles p
  join auth.users u            on u.id = p.id
  left join churches c         on c.id = p.claimed_church_id
  left join church_profiles cp on cp.church_id = p.claimed_church_id
  where p.verification_status = 'pending'
    and is_admin()
  order by p.verification_submitted_at nulls first;

grant select on public.pending_claims to authenticated;

do $$ begin
  if exists (select 1 from pg_proc where proname = 'mark_applied') then
    perform mark_applied('57_registration_address.sql');
  end if;
end $$;
