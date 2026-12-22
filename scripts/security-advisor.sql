-- What Supabase's security advisor is complaining about, named exactly.
--
-- Read-only. The email says "a view" and "a table" without saying which, and
-- the two findings are different in kind:
--
--   auth_users_exposed     a view in `public` reads auth.users, and anyone
--                          who can query the view gets what it selected --
--                          because a view runs as its OWNER unless it is
--                          declared security_invoker, and the owner is
--                          postgres, who is above every policy.
--
--   rls_disabled_in_public a table in `public` with row-level security off.
--                          The API exposes `public` wholesale, so a table
--                          with no RLS is readable and writable by anybody
--                          holding the anon key, which ships in the app.
--
-- Two columns, because run-sql.mjs prints the first two of the last result.

select thing, detail from (

  select 1 as ord, 'VIEWS THAT READ auth.users' as thing, '' as detail
  union all
  select 2, '  ' || c.relname,
         case when 'security_invoker=on' = any(coalesce(c.reloptions, '{}'))
                or 'security_invoker=true' = any(coalesce(c.reloptions, '{}'))
              then 'security_invoker ON (runs as the caller, safe)'
              else 'runs as OWNER' end
         || ' · granted to: '
         || coalesce((select string_agg(distinct g.grantee, ', ')
                        from information_schema.role_table_grants g
                       where g.table_schema = 'public'
                         and g.table_name = c.relname
                         and g.grantee in ('anon', 'authenticated')), 'nobody')
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_views v on v.viewname = c.relname and v.schemaname = 'public'
   where n.nspname = 'public' and c.relkind = 'v'
     and v.definition ilike '%auth.users%'

  union all select 3, '', ''
  union all select 4, 'TABLES IN public WITH RLS OFF', ''
  union all
  select 5, '  ' || t.tablename,
         'readable by: '
         || coalesce((select string_agg(distinct g.grantee, ', ')
                        from information_schema.role_table_grants g
                       where g.table_schema = 'public'
                         and g.table_name = t.tablename
                         and g.privilege_type = 'SELECT'
                         and g.grantee in ('anon', 'authenticated')), 'nobody')
         || ' · writable by: '
         || coalesce((select string_agg(distinct g.grantee, ', ')
                        from information_schema.role_table_grants g
                       where g.table_schema = 'public'
                         and g.table_name = t.tablename
                         and g.privilege_type in ('INSERT','UPDATE','DELETE')
                         and g.grantee in ('anon', 'authenticated')), 'nobody')
    from pg_tables t
   where t.schemaname = 'public' and t.rowsecurity is false

  union all select 6, '', ''
  union all select 7, 'TABLES WITH RLS ON BUT NO POLICY AT ALL', ''
  union all
  select 8, '  ' || t.tablename,
         'RLS on, zero policies: refuses everyone, which may be deliberate'
    from pg_tables t
   where t.schemaname = 'public' and t.rowsecurity is true
     and not exists (select 1 from pg_policies p
                      where p.schemaname = 'public' and p.tablename = t.tablename)

  union all select 9, '', ''
  union all select 10, 'TOTALS',
    (select count(*)::text from pg_tables
      where schemaname='public' and rowsecurity is false) || ' tables with RLS off, '
    || (select count(*)::text from pg_views v join pg_class c
          on c.relname = v.viewname
        join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
        where v.schemaname='public' and v.definition ilike '%auth.users%')
    || ' views reading auth.users'

) t order by ord, thing;
