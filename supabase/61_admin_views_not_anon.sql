-- ── Admin-only views should not be granted to signed-out visitors ───────
--
-- Supabase's advisor reported auth_users_exposed against pending_claims,
-- and checking it turned up something I had not intended: the view is
-- granted to `anon` as well as `authenticated`. I granted it only to
-- authenticated. Supabase sets default privileges on the public schema for
-- both roles, so every view created there picks up `anon` whether or not
-- anybody asked.
--
-- IS ANYTHING ACTUALLY LEAKING? NO, AND THAT IS NOT A REASON TO LEAVE IT
--
-- Every one of these views ends in `and is_admin()`. is_admin() reads
-- auth.uid(), which is null for anon, so an anonymous caller selects zero
-- rows. The data is behind a real gate and the gate works.
--
-- But the grant is still wrong, for two reasons that have nothing to do
-- with today. A view in `public` that reads auth.users runs as its owner,
-- which is postgres, which is above every row-level policy -- so the WHERE
-- clause is the only thing standing between an anonymous request and every
-- claimant's email address. One careless edit to that clause, by anybody,
-- at any point in the future, and the grant decides what happens next.
-- Defence in depth is exactly this: do not rely on one clause when the
-- second lock costs nothing.
--
-- And it makes the advisor's report readable. A finding that is always
-- there is a finding nobody looks at.
--
-- WHY THIS IS A LOOP AND NOT A LIST
--
-- Naming the views means remembering to add the next one, and the next one
-- will be added by somebody who is thinking about churches or payouts and
-- not about grants. Any view whose body calls is_admin() is by definition
-- an admin-only view, so the database can find them itself, including the
-- ones that do not exist yet when this runs. Re-running it after adding a
-- view does the right thing with no edit.

do $$
declare v record;
begin
  for v in
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      join pg_views pv on pv.viewname = c.relname and pv.schemaname = 'public'
     where n.nspname = 'public'
       and c.relkind = 'v'
       and pv.definition ilike '%is_admin()%'
  loop
    execute format('revoke all on public.%I from anon', v.relname);
    raise notice 'revoked anon on %', v.relname;
  end loop;
end $$;

-- The same for admin-only FUNCTIONS. Same reasoning, same blind spot:
-- `grant execute ... to authenticated` is what every one of these says, and
-- the default privileges hand `anon` execute anyway.
--
-- Listed rather than discovered, because a function body is not readable
-- from pg_views and matching on prosrc would also catch the triggers and
-- helpers that legitimately call is_admin() while being nobody's entry
-- point. These are the ones a client can call.
--
-- The grant is re-made afterwards because revoking from PUBLIC takes it
-- from authenticated too, and the dashboard calls every one of these.
do $$
declare f text;
begin
  foreach f in array array[
    'admin_counts()',
    'log_admin_action(text, text, text, jsonb)',
    'approve_church_registration(uuid, double precision, double precision, text, text, text, text)',
    'suspend_account(uuid, integer, text)',
    'lift_suspension(uuid)',
    'queue_connect_reminder(text)'
  ] loop
    if to_regprocedure(f) is not null then
      -- PUBLIC first, and that is not belt and braces: Postgres grants
      -- EXECUTE on a new function to PUBLIC automatically, so revoking
      -- `anon` alone leaves anon holding it through PUBLIC and the
      -- function still callable. Found by testing this migration and
      -- watching an anonymous caller run admin_counts() afterwards.
      execute format('revoke all on function %s from public', f);
      execute format('revoke all on function %s from anon', f);
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
end $$;

-- is_admin() itself stays executable by anon, deliberately. It answers
-- "false" to an anonymous caller, which is the answer, and the policies on
-- half the tables in this database call it. Revoking it would be the one
-- change here that could actually break something.

do $$ begin
  if exists (select 1 from pg_proc where proname = 'mark_applied') then
    perform mark_applied('61_admin_views_not_anon.sql');
  end if;
end $$;

-- ── Did it work? ────────────────────────────────────────────────────────
select thing, detail from (
  select 1 as ord, 'ADMIN VIEWS STILL REACHABLE BY anon' as thing, '' as detail
  union all
  select 2, '  ' || c.relname, 'STILL GRANTED — look at this'
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_views pv on pv.viewname = c.relname and pv.schemaname = 'public'
   where n.nspname = 'public' and c.relkind = 'v'
     and pv.definition ilike '%is_admin()%'
     and exists (select 1 from information_schema.role_table_grants g
                  where g.table_schema = 'public' and g.table_name = c.relname
                    and g.grantee = 'anon')
  union all
  select 3, 'Admin views anon can still reach',
         (select count(*)::text from pg_class c
            join pg_namespace n on n.oid = c.relnamespace
            join pg_views pv on pv.viewname = c.relname and pv.schemaname = 'public'
           where n.nspname = 'public' and c.relkind = 'v'
             and pv.definition ilike '%is_admin()%'
             and exists (select 1 from information_schema.role_table_grants g
                          where g.table_schema = 'public'
                            and g.table_name = c.relname and g.grantee = 'anon'))
         || '  (should be 0)'
  union all
  select 4, 'Admin views authenticated can still reach',
         (select count(*)::text from pg_class c
            join pg_namespace n on n.oid = c.relnamespace
            join pg_views pv on pv.viewname = c.relname and pv.schemaname = 'public'
           where n.nspname = 'public' and c.relkind = 'v'
             and pv.definition ilike '%is_admin()%'
             and exists (select 1 from information_schema.role_table_grants g
                          where g.table_schema = 'public'
                            and g.table_name = c.relname and g.grantee = 'authenticated'))
         || '  (should NOT be 0 — the dashboard needs these)'
) t order by ord, thing;
