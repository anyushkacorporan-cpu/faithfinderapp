-- ── Approving a church that is not in the directory yet ──────────────────
--
-- There are two ways to become a church and only one of them worked.
--
-- claim-church.tsx calls submitVerification(churchUuid(...)), so the profile
-- names a row in `churches` and grant_church_claim() links it on approval.
-- register-church.tsx calls submitVerification() with no argument, so there
-- is nothing to link -- and grant_church_claim requires
-- `new.claimed_church_id is not null`, so approving a registration marked it
-- approved and conferred nothing. Living Church is exactly that: a real
-- church account, verification pending, with no listing behind it.
--
-- Approving one should put the church in the Churches tab beside the other
-- 235,147. That needs a row in `churches`, and that needs two things nobody
-- had: permission, and coordinates.
--
-- PERMISSION
--
-- `churches` has one policy, churches_readable. Nobody could insert at all,
-- which was right while the table was only ever filled by the OSM import.
--
-- COORDINATES
--
-- lat and lng are NOT NULL and `location` is generated from them, because
-- the Churches tab's default view is a distance search. A church types an
-- address, not a latitude, so the admin page geocodes the address and passes
-- what it found. They are arguments here rather than something this function
-- looks up: a database function has no business making an outbound request,
-- and the admin confirms the match on screen before it is used.
--
-- WHY ONE FUNCTION AND NOT THREE CALLS
--
-- Creating the row, linking it to the account and marking the account
-- approved have to happen together or not at all. Done as three calls from a
-- browser, a dropped connection between the first and the second leaves a
-- directory listing nobody owns, and between the second and third an
-- approved church with no account type.

alter table churches enable row level security;

drop policy if exists churches_insert_admin on churches;
create policy churches_insert_admin on churches
  for insert with check (is_admin());

comment on policy churches_insert_admin on churches is
  'Admins may add a church the OSM import does not have -- a new church that '
  'registered rather than claiming an existing listing. Everyone else reads '
  'only; the import itself runs as the owner.';

create or replace function approve_church_registration(
  p_profile_id uuid,
  p_lat        double precision,
  p_lng        double precision,
  p_address    text default null,
  p_city       text default null,
  p_state      text default null,
  p_zip        text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  prof    record;
  new_id  uuid;
begin
  if not is_admin() then
    raise exception 'not an admin';
  end if;
  if p_lat is null or p_lng is null then
    raise exception 'a church needs coordinates to appear in the directory';
  end if;

  select id, church_name, phone, website, denomination, claimed_church_id
    into prof
    from profiles where id = p_profile_id;
  if not found then
    raise exception 'no such account';
  end if;
  -- churches.name is NOT NULL, and a nameless listing would be unfindable
  -- and unremovable by anyone looking for it.
  if coalesce(trim(prof.church_name), '') = '' then
    raise exception 'that account has no church name to list it under';
  end if;
  -- Already claiming a listing: that is the other path, and
  -- grant_church_claim handles it. Making a second row would split one
  -- church across two entries in the directory.
  if prof.claimed_church_id is not null then
    raise exception 'that account already names a church in the directory';
  end if;

  -- source_id is unique, so re-approving returns the row already made
  -- rather than a duplicate. 'fc:' keeps these apart from 'osm:node/123'
  -- at a glance and in a query.
  insert into churches (source_id, source, name, address, city, state, zip,
                        lat, lng, denomination, phone, website)
  values ('fc:' || p_profile_id::text, 'fourcircle', trim(prof.church_name),
          nullif(trim(coalesce(p_address, '')), ''),
          nullif(trim(coalesce(p_city, '')), ''),
          nullif(trim(coalesce(p_state, '')), ''),
          nullif(trim(coalesce(p_zip, '')), ''),
          p_lat, p_lng, prof.denomination, prof.phone, prof.website)
  on conflict (source_id) do update
    set name = excluded.name, address = excluded.address,
        city = excluded.city, state = excluded.state, zip = excluded.zip,
        lat = excluded.lat, lng = excluded.lng
  returning id into new_id;

  -- One statement, so grant_church_claim sees an approved profile that
  -- already names its church and can link church_profiles in the same
  -- breath. account_type is set here because nothing else ever set it:
  -- approval marked a church approved and left it typed as a person.
  update profiles
     set claimed_church_id   = new_id,
         account_type        = 'church',
         verification_status = 'approved'
   where id = p_profile_id;

  -- grant_church_claim fires on the update above and does exactly this, but
  -- only on the move INTO approved. An account someone already marked approved
  -- while it had no listing -- which is the whole reason this function exists
  -- -- is not moving, so the trigger stays silent and the church would own
  -- nothing. Repeating it here is idempotent: whichever runs first wins and
  -- the second finds claimed_at already set and does nothing.
  insert into church_profiles (church_id, claimed_by, claimed_at)
  values (new_id, p_profile_id, now())
  on conflict (church_id) do update
    set claimed_by = excluded.claimed_by,
        claimed_at = excluded.claimed_at
    where church_profiles.claimed_at is null;

  return new_id;
end;
$$;

revoke all on function approve_church_registration(uuid, double precision, double precision, text, text, text, text) from public;
grant execute on function approve_church_registration(uuid, double precision, double precision, text, text, text, text) to authenticated;

do $$ begin
  if exists (select 1 from pg_proc where proname = 'mark_applied') then
    perform mark_applied('56_church_registration.sql');
  end if;
end $$;
