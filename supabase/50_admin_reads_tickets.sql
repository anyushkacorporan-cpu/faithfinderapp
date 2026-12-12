-- ── Why the payouts screen said every event had earned nothing ────────────
--
-- Payouts Due showed "$0.00 · 0 tickets" against events that had definitely
-- sold tickets. The database was right the whole time: asked directly,
-- event_payout_amounts returns gross 2.00 and 1.00 and payable to match. The
-- same view, read through the app, returned zeros.
--
-- The difference is who is asking.
--
-- 33_payouts.sql ends with
--
--     alter view event_payout_amounts set (security_invoker = on);
--
-- which is correct and deliberate: a view that reads as its owner is a hole
-- straight through row-level security, and 19_security_advisor.sql exists
-- because of exactly that. So the view reads `tickets` as whoever called it.
--
-- And tickets_select, in 10_events.sql, says:
--
--     auth.uid() = buyer_id
--     or the caller organises the event
--
-- Both of those are right. Neither mentions an admin, because when they were
-- written there was no screen where an admin needed to count somebody else's
-- ticket sales.
--
-- payouts_due is admin-only -- its body ends in `where is_admin()` -- so an
-- admin is shown every organiser's events. But the aggregate underneath is
-- computed under their own RLS, and an admin is neither the buyer of those
-- tickets nor the organiser of those events. The rows come back; the tickets
-- behind them do not. Titles, dates and account ids render perfectly while
-- every number is zero, which is precisely what was on screen.
--
-- In the SQL editor none of this applies -- that connects as the database
-- owner and bypasses RLS entirely -- which is why the same query answered
-- correctly there and hid the bug for an afternoon.
--
-- THE FIX, AND WHY THIS ONE
--
-- An admin may read tickets. Nothing else changes.
--
-- The alternative was to drop security_invoker from the view, which would
-- have worked and would have handed every caller of event_payout_amounts a
-- view of every ticket in the system, admin or not. Widening one policy for
-- the people who already have `is_admin()` is the smaller door.
--
-- Read only. An admin still cannot create, alter or delete a ticket; refunds
-- and cancellations keep going through the payments function, which checks
-- for itself and records what it did.

drop policy if exists tickets_select_admin on tickets;
create policy tickets_select_admin on tickets
  for select using (is_admin());

comment on policy tickets_select_admin on tickets is
  'Admins read every ticket. Needed by event_payout_amounts, which is '
  'security_invoker and so counts tickets as whoever asked: without this an '
  'admin sees an organiser''s events with all their totals at zero.';

-- ── Recording that this ran ───────────────────────────────────────────────
-- So `select * from pending_sql;` stops listing it. Guarded, because this
-- file has to keep working on a database that has not had
-- 53_applied_sql.sql yet -- otherwise the order they are pasted in would
-- matter, which is the sort of thing that works until the day it does not.
do $$ begin
  if exists (select 1 from pg_proc where proname = 'mark_applied') then
    perform mark_applied('50_admin_reads_tickets.sql');
  end if;
end $$;
