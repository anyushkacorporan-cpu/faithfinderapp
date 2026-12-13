-- ── Two more numbers for the admin home ──────────────────────────────────
--
-- REFUNDS. The section was built and nothing linked to it. It was reachable
-- only by typing #refunds on the end of the address, which means that in
-- practice an escalated refund sat there until somebody went looking. The row
-- needs a count like the others, and the count has to agree with what the
-- section shows when you tap it -- a home screen that says "none" over a list
-- of three is worse than no count at all.
--
-- So refunds_waiting counts exactly what loadRefunds() lists by default:
-- requested and declined. refunds_escalated is the subset that is actually
-- hers to answer -- the organiser's window has passed, or the buyer pushed it
-- up -- because those two numbers mean different things and the row says both.
--
-- WAITLIST. Live since 27_waitlist.sql, and nothing has ever shown the figure
-- anywhere. It is not a queue: there is nothing to do about it and nothing to
-- tap into, so it is a figure on the home screen rather than a row.
--
-- admin_counts has to be dropped rather than replaced: create or replace
-- cannot change a function's return type. Dropping it revokes the grant with
-- it, so the grant is re-made below.

drop function if exists admin_counts();

create function admin_counts()
returns table (
  churches_pending   bigint,
  reports_open       bigint,
  payouts_ready      bigint,
  refunds_waiting    bigint,
  refunds_escalated  bigint,
  waitlist_total     bigint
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
      where is_due and payable > 0),
    -- The same rows loadRefunds() lists with no filter chosen.
    (select count(*) from refund_requests
      where status in ('requested', 'declined')),
    -- The same rows its "Escalated" filter lists.
    (select count(*) from refund_requests
      where escalated_at is not null),
    (select count(*) from waitlist)
  -- Still the whole guard: a non-admin gets no row, which is what sends them
  -- to the "not an administrator" screen rather than an empty dashboard.
  where is_admin();
$$;

revoke all on function admin_counts() from public;
grant execute on function admin_counts() to authenticated;

do $$ begin
  if exists (select 1 from pg_proc where proname = 'mark_applied') then
    perform mark_applied('58_admin_counts_v2.sql');
  end if;
end $$;
