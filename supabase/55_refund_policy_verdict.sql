-- ── Was a refund owed when they asked? ───────────────────────────────────
--
-- payments/index.ts already works this out. policyAllows() reads the policy
-- the organiser promised and answers whether the refund was *required*
-- rather than merely possible, and its own comment says what that is for:
--
--   "The difference matters at escalation: it is the test FourCircle
--    applies when deciding against an organiser who said no."
--
-- The answer was returned to the buyer's phone and then dropped on the
-- floor. This is where it goes instead.
--
-- WHY IT CANNOT JUST BE RECOMPUTED LATER
--
-- policyAllows measures hours until the event STARTS:
--
--   if (policy === 'flexible') return hoursLeft >= 24 * 7;
--   if (policy === 'standard') return hoursLeft >= 48;
--
-- An organiser has five business days to answer before the buyer may
-- escalate, so by the time an escalation reaches an admin the event has
-- usually happened. hoursLeft is then negative and every policy returns
-- false -- including for somebody who asked three weeks early and was
-- wrongly refused. Recomputing it at review time would quietly tell the
-- admin the opposite of the truth in the commonest case. It has to be
-- judged when it is asked, and kept.
--
-- NULL IS NOT FALSE
--
-- Every request filed before this column existed has no recorded answer,
-- and guessing one would be worse than admitting it. Null means "nobody
-- wrote it down", and the admin screen says exactly that rather than
-- showing a verdict it does not have.

alter table refund_requests
  add column if not exists policy_required boolean;

comment on column refund_requests.policy_required is
  'Whether the refund policy on the ticket REQUIRED a refund at the moment '
  'the buyer asked, from policyAllows() in payments/index.ts. Null on rows '
  'filed before this column existed: unknown, not no. Not recomputable '
  'later, because the test counts hours until the event starts and the '
  'event has normally passed by the time anything is escalated.';

do $$ begin
  if exists (select 1 from pg_proc where proname = 'mark_applied') then
    perform mark_applied('55_refund_policy_verdict.sql');
  end if;
end $$;
