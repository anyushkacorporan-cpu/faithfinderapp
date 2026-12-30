-- What is already on the database that a refund test could use.
--
-- Read-only. It writes nothing and changes nothing; it only answers the
-- question "do I have to build a test from scratch, or is there already a
-- paid ticket sitting here I can refund?"
--
-- Two columns, because scripts/run-sql.mjs prints the first two of whatever
-- the last statement returns.

select thing, detail from (

  select 1 as ord, 'PAID EVENTS' as thing, '' as detail
  union all
  select 2, '  ' || e.title,
         '$' || e.ticket_price || ' · organiser '
         || coalesce(nullif(trim(p.first_name || ' ' || coalesce(p.last_name,'')), ''),
                     p.church_name, '(unnamed)')
         || case when s.stripe_account_id is null then ' · NO STRIPE ACCOUNT'
                 when s.charges_enabled is not true then ' · stripe not ready'
                 else ' · stripe ok' end
         || case when e.lifecycle = 'cancelled' then ' · CANCELLED' else '' end
    from events e
    left join profiles p on p.id = e.organizer_id
    left join stripe_accounts s on s.user_id = e.organizer_id
   where e.is_paid is true

  union all
  select 3, '', ''
  union all
  select 4, 'PAID TICKETS you could refund', ''
  union all
  select 5, '  ' || coalesce(t.event_title, t.event_id),
         'paid $' || t.total_paid || ' (ticket $' || t.price_per_ticket
         || ' + service $' || t.platform_fee || ' + card $' || t.processing_fee || ')'
         || ' · would refund $'
         || to_char(t.price_per_ticket * t.quantity + t.platform_fee, 'FM999999.00')
    from tickets t
   where t.status = 'paid'
     and t.payment_intent_id is not null
     and coalesce(t.total_paid, 0) > 0

  union all
  select 6, '', ''
  union all
  select 7, 'REFUND REQUESTS already open', ''
  union all
  select 8, '  ' || r.status,
         'asked ' || to_char(r.created_at, 'Mon DD')
         || case when r.escalated_at is not null then ' · ESCALATED to you' else '' end
         || ' · policy required: '
         || case when r.policy_required is null then 'not recorded'
                 when r.policy_required then 'yes' else 'no' end
    from refund_requests r
   where r.status in ('requested', 'declined')

  union all
  select 9, '', ''
  union all
  select 10, 'TOTALS',
         (select count(*) from events where is_paid)::text || ' paid events, '
         || (select count(*) from tickets
              where status = 'paid' and coalesce(total_paid,0) > 0)::text
         || ' refundable tickets'

) t order by ord, thing;
