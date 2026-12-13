/**
 * FourCircle — connecting an organiser's own Stripe account.
 *
 * Runs on Supabase for the same reason the payments function does: everything
 * here needs the Stripe secret key, and anything shipped inside the app can be
 * read out of it.
 *
 * Three actions:
 *
 *   link     make the organiser a Stripe account if they have none, and hand
 *            back a one-time URL to Stripe's own onboarding form
 *   status   ask Stripe where that account stands, and cache the answer
 *   login    a link into their Stripe dashboard, once they have one
 *
 * CONTROLLER PROPERTIES, NOT `type`
 *
 * This said `type: 'standard'`, which is a shorthand for four separate
 * decisions. A shorthand cannot be half-taken, so the four are stated one by
 * one:
 *
 *   stripe_dashboard.type  = express      the organiser gets Stripe's Express
 *                                         page rather than the full dashboard.
 *   requirement_collection = stripe       Stripe asks for their documents and
 *                                         decides when they are verified.
 *   losses.payments        = application  FourCircle is liable for a negative
 *                                         balance on their account.
 *   fees.payer             = application  FourCircle pays Stripe's processing
 *                                         fees.
 *
 * WHY EXPRESS, AFTER TWO ATTEMPTS AT STANDARD
 *
 * This was `type=standard`, then controller properties shaped like it. Both
 * were refused, and the two refusals together say why the shape is
 * impossible:
 *
 *     When `losses[payments]=application`, the Connect application must also
 *     control fees.
 *
 *     `fees[payer]=application` is not supported when creating an account
 *     with the full dashboard.
 *
 * Full dashboard forces fees.payer=account; pausing payouts forces
 * fees.payer=application. They cannot both be true, so a full-dashboard
 * account can never have its payouts paused. Stripe's own support said twice
 * that this combination was fine. It is not, and the API is the thing that
 * knows.
 *
 * So it is the Express dashboard or no payout hold, and the hold is the
 * arrangement: ticket money stays put until three business days after the
 * event. Without it an organiser can withdraw on the day tickets go on sale
 * and cancel the week after, and the buyers get refunded out of our balance.
 *
 * WHAT IT COSTS
 *
 * The organiser sees Stripe's simpler Express page instead of the full
 * dashboard — and fills in a shorter form to get there, which suits a church
 * secretary better than the long one did. And the 1099-K becomes ours to
 * issue rather than Stripe's, because fees.payer is no longer `account`. That
 * is a form, not a tax return: it reports what we paid them, they file their
 * own return with it, Stripe generates and e-files it for about $3, and it is
 * only required at all once an organiser passes $20,000 and 200 transactions
 * in a year.
 *
 * NONE OF THIS CAN BE CHANGED LATER
 *
 * `stripe_dashboard.type` is fixed at creation; converting an account means
 * creating a different one. So an account made before this commit cannot be
 * brought forward, and there are none — checked, the table was empty.
 *
 * MANUAL PAYOUTS
 *
 * Ticket money reaches the organiser's balance at the moment of sale, because
 * these are destination charges. It must not leave that balance until three
 * business days after the event, or a cancelled event would have nothing left
 * to refund from.
 *
 * The manual schedule set below is half of that: it stops Stripe paying the
 * balance out on its own daily rolling default. It is set at creation rather
 * than afterwards so there is never a window where an account sits on that
 * default, and the `status` action re-asserts it, because an organiser can
 * change it back.
 *
 * PAUSING IS THE OTHER HALF, AND IT IS A DASHBOARD JOB
 *
 * A manual schedule does not stop the organiser paying themselves out. What
 * does is pausing payouts on the account, which is available here only
 * because `losses.payments = application` — it is not offered on accounts
 * where Stripe carries the negative balance. That is the whole reason this
 * file gave up the full dashboard.
 *
 * Stripe has no API for it. Pausing and unpausing are done by hand on the
 * account's page in Stripe's own dashboard, so releasing an event's money
 * means unpausing, creating the payout for the exact amount, and pausing
 * again. The payouts list in the app is the record of that; it does not and
 * cannot do it.
 *
 * Until an account is paused, its balance can still be emptied by the person
 * we would be reclaiming a refund from. The terms carry that: FourCircle
 * refunds the buyer regardless and recovers from later payouts. But the
 * pause is what makes it rare rather than routine, so pause an account when
 * it connects, not when its first event ends.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';

const STRIPE_SECRET = Deno.env.get('STRIPE_SECRET_KEY') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

// Where Stripe sends the organiser when their form is done or has expired.
//
// These were deep links — `fourcircle://earnings?...` — which reads as the
// right answer, since the journey started in the app and should end there.
// Stripe refuses them: an account link's return_url and refresh_url must be
// http or https, and a custom scheme comes back as "Not a valid URL". Nobody
// found out until the first account was created, because this function had
// never been deployed.
//
// So the journey goes through one page on the website, which bounces straight
// back to the deep link and offers a button to anybody the bounce fails. See
// docs/stripe-return.html.
const RETURN_URL = 'https://fourcircle.app/stripe-return.html?connected=1';
const REFRESH_URL = 'https://fourcircle.app/stripe-return.html?refresh=1';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

/**
 * Stripe's API is form-encoded, and its errors are worth reading.
 *
 * `extra` carries the two headers a payout needs. Stripe-Account runs the
 * call against a connected account rather than the platform, and
 * Idempotency-Key is what stops a double tap sending somebody's money twice.
 */
async function stripe(
  path: string,
  method: 'GET' | 'POST',
  form?: Record<string, string>,
  extra?: Record<string, string>,
) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${STRIPE_SECRET}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(extra ?? {}),
    },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Stripe ${res.status}`);
    // Carried so the caller can tell "the money has not settled yet" apart
    // from a real failure. They read very differently to a person.
    (err as Error & { code?: string }).code = String(data?.error?.code ?? '');
    throw err;
  }
  return data;
}

/** Stripe's view of an account, written down as ours. */
type Snapshot = {
  charges_enabled: boolean;
  payouts_enabled: boolean;
  details_submitted: boolean;
  requirements_due: string[];
};

function snapshot(account: Record<string, unknown>): Snapshot {
  const req = (account.requirements ?? {}) as Record<string, unknown>;
  // `currently_due` is what Stripe is waiting on now; `past_due` is what it has
  // waited too long for. Both stop money moving, so both are worth showing.
  const due = [
    ...((req.currently_due as string[]) ?? []),
    ...((req.past_due as string[]) ?? []),
  ];
  return {
    charges_enabled: account.charges_enabled === true,
    payouts_enabled: account.payouts_enabled === true,
    details_submitted: account.details_submitted === true,
    requirements_due: [...new Set(due)],
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  if (!STRIPE_SECRET) {
    return json({ error: 'Payouts are not configured on the server yet.' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const asCaller = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user } } = await asCaller.auth.getUser();
  if (!user) return json({ error: 'You need to be signed in.' }, 401);

  const admin = createClient(SUPABASE_URL, SERVICE_KEY);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const action = String(body.action ?? '');

  const { data: existing } = await admin
    .from('stripe_accounts')
    .select('stripe_account_id')
    .eq('user_id', user.id)
    .maybeSingle();

  // ── Start or resume onboarding ───────────────────────────────────────────
  if (action === 'link') {
    try {
      let accountId = existing?.stripe_account_id ?? '';

      if (!accountId) {
        // Created once and kept. Making a second account for someone who
        // abandoned the form halfway would strand the first one, and Stripe
        // counts both against the platform.
        const account = await stripe('accounts', 'POST', {
          // No `type`. It and `controller` are two ways of saying the same
          // thing and Stripe takes one or the other.
          'controller[stripe_dashboard][type]': 'express',
          'controller[requirement_collection]': 'stripe',
          'controller[fees][payer]': 'application',
          'controller[losses][payments]': 'application',
          email: user.email ?? '',
          'business_profile[product_description]': 'Event tickets sold through FourCircle',
          'metadata[user_id]': user.id,
          // Set at creation rather than afterwards, so there is no window in
          // which an account exists on Stripe's daily rolling default and
          // pays an event out before we ever meant to.
          'settings[payouts][schedule][interval]': 'manual',
        });
        accountId = String(account.id);

        const { error: insErr } = await admin.from('stripe_accounts').insert({
          user_id: user.id,
          stripe_account_id: accountId,
          ...snapshot(account),
        });
        // A failure here would lose the account id while Stripe keeps the
        // account, so it is worth saying so rather than carrying on and
        // creating another one on the next tap.
        if (insErr) return json({ error: 'Could not save the new account. Try again.' }, 500);
      }

      // Single use and short lived, by Stripe's design. This is why the app
      // asks for one each time rather than storing it.
      const link = await stripe('account_links', 'POST', {
        account: accountId,
        refresh_url: REFRESH_URL,
        return_url: RETURN_URL,
        type: 'account_onboarding',
      });

      return json({ url: link.url });
    } catch (err) {
      return json({ error: String((err as Error).message || 'Could not start setup.') }, 502);
    }
  }

  // ── Where does the account stand ─────────────────────────────────────────
  if (action === 'status') {
    if (!existing?.stripe_account_id) {
      return json({ connected: false, charges_enabled: false, payouts_enabled: false, requirements_due: [] });
    }
    try {
      let account = await stripe(`accounts/${existing.stripe_account_id}`, 'GET');

      // A safety net, not the main mechanism: accounts are created on a
      // manual schedule above. This catches one created before that was
      // true, and one an organiser has switched back to automatic from their
      // own Dashboard — which they can do, and which would quietly start
      // paying out events we have not been paid for yet.
      //
      // Read before write so the common case costs nothing, and failure here
      // never fails the status call: an organiser should still see where
      // their onboarding stands even if this could not be set.
      const schedule = ((account.settings as Record<string, unknown> | undefined)
        ?.payouts as Record<string, unknown> | undefined)
        ?.schedule as Record<string, unknown> | undefined;
      if (schedule && schedule.interval !== 'manual') {
        try {
          account = await stripe(`accounts/${existing.stripe_account_id}`, 'POST', {
            'settings[payouts][schedule][interval]': 'manual',
          });
        } catch (_) {
          // Left alone deliberately. Worth a log, not a failed screen.
          console.error('could not set manual payouts', existing.stripe_account_id);
        }
      }

      const snap = snapshot(account);

      await admin.from('stripe_accounts')
        .update({ ...snap, updated_at: new Date().toISOString() })
        .eq('user_id', user.id);

      return json({ connected: true, ...snap });
    } catch (err) {
      // Stripe is unreachable or the account is gone. Report the cached row
      // rather than nothing: a screen that says "we cannot tell right now"
      // beats one that says "not connected" to someone who is.
      const { data: cached } = await admin
        .from('stripe_accounts')
        .select('charges_enabled, payouts_enabled, details_submitted, requirements_due')
        .eq('user_id', user.id)
        .maybeSingle();
      return json({
        connected: true,
        stale: true,
        error: String((err as Error).message || 'Could not reach Stripe.'),
        ...(cached ?? { charges_enabled: false, payouts_enabled: false, requirements_due: [] }),
      });
    }
  }

  // ── A way into their own Stripe dashboard ────────────────────────────────
  if (action === 'login') {
    if (!existing?.stripe_account_id) return json({ error: 'No payout account yet.' }, 400);
    try {
      // This pointed at dashboard.stripe.com, which was right for a Standard
      // account — those own their dashboard and sign in there themselves. An
      // Express account cannot: it has no password of its own, and the only
      // way in is a single-use link the platform mints for it.
      const link = await stripe(`accounts/${existing.stripe_account_id}/login_links`, 'POST');
      return json({ url: String(link.url) });
    } catch (err) {
      return json({ error: String((err as Error).message || 'Could not open Stripe.') }, 502);
    }
  }

  // ── Actually sending an organiser their money ────────────────────────────
  //
  // The step that was missing. A destination charge moves the ticket price
  // into the organiser's Stripe balance the moment the card clears, and
  // every connected account here is set to a MANUAL payout schedule on
  // purpose (see 'status' above), so Stripe will never move it on to their
  // bank by itself. Until this existed, nothing else did either: the owner's
  // "Mark released" button wrote a row in event_payouts and no money left
  // Stripe, ever.
  //
  // The hold is deliberate -- it stops an organiser taking three thousand
  // dollars for an event that never happens -- but a hold with no release is
  // just keeping their money.
  if (action === 'payout_release') {
    const eventId = String(body.eventId ?? '');
    if (!eventId) return json({ error: 'Missing event.' }, 400);

    // Authorisation, borrowed rather than reinvented. payouts_due ends in
    // `where is_admin()`, so this read comes back empty for anybody who is
    // not FourCircle, and there is one definition of who may do this.
    const { data: due, error: dueErr } = await asCaller
      .from('payouts_due')
      .select('event_id, title, payable, status, payout_due_at, open_disputes, ' +
              'organizer_id, stripe_account_id, stripe_payout_id')
      .eq('event_id', eventId)
      .maybeSingle();

    // Told apart on purpose. No row means not an admin, or no such event --
    // a real answer. An error means the read itself did not work, and
    // reporting that as "not yours" would send somebody hunting for a
    // permissions problem that is not there.
    if (dueErr) {
      console.error('payouts_due read failed', dueErr.message);
      return json({ error: 'Could not check that payout. Please try again.' }, 502);
    }
    if (!due) return json({ error: 'No such payout, or not yours to release.' }, 403);

    // Already sent. Answered as success with the existing id rather than as
    // an error: the caller wanted this event paid, and it is.
    if (due.status === 'released') {
      return json({ ok: true, alreadyReleased: true, payoutId: due.stripe_payout_id ?? null });
    }
    if (due.status === 'held') {
      return json({ error: 'That payout is on hold. Take it off hold first.' }, 409);
    }
    // 'pending' and 'failed' both carry on. A failure here is usually Stripe
    // being temporarily unable, and the retry is the whole reason the status
    // is recorded.
    if (due.status !== 'pending' && due.status !== 'failed') {
      return json({ error: `That payout is '${due.status}' and cannot be sent.` }, 409);
    }
    if (!due.stripe_account_id) {
      return json({ error: 'That organiser has not finished setting up payouts.' }, 409);
    }

    // A suspended organiser's money waits. The dashboard hides the button,
    // but a hidden button is not a rule: this is the only place that can
    // actually stop it, and a payout cannot be pulled back once Stripe has
    // sent it.
    //
    // Their ticket holders keep their tickets and the event goes ahead --
    // the people who bought are not the people who did anything wrong.
    // Only the money waits, and only until the suspension is lifted.
    //
    // Read as the caller, through the same admin-only view the dashboard
    // uses, so there is one definition of who counts as suspended.
    const { data: outRow, error: outErr } = await asCaller
      .from('suspended_organizers')
      .select('organizer_id')
      .eq('organizer_id', String(due.organizer_id ?? ''))
      .maybeSingle();
    if (outErr) {
      console.error('suspension check failed', outErr.message);
      return json({ error: 'Could not check that organiser. Please try again.' }, 502);
    }
    if (outRow) {
      return json({
        error: 'That organiser is suspended, so their payout is waiting. '
             + 'Lift the suspension in Accounts to pay them.',
      }, 409);
    }

    // Payouts here are USD only. events.currency permits CAD, create-event
    // pins every new event to USD, and the gap between those two is exactly
    // where a silent mispayment would live. Refused loudly instead.
    const { data: ev } = await admin
      .from('events').select('currency').eq('id', eventId).maybeSingle();
    const eventCurrency = String(ev?.currency ?? 'USD').toUpperCase();
    if (eventCurrency !== 'USD') {
      return json({
        error: `That event sold tickets in ${eventCurrency}. Payouts only handle USD so far — send this one by hand in Stripe.`,
      }, 409);
    }

    const cents = Math.round(Number(due.payable ?? 0) * 100);
    if (!(cents > 0)) return json({ error: 'There is nothing to send for that event.' }, 409);

    // Money that may have to come back is money that should not go out. A
    // dispute reverses the charge, and a payout already in a bank account
    // cannot be reversed with it -- the platform would be left covering it.
    if (Number(due.open_disputes ?? 0) > 0) {
      return json({ error: 'That event has an open dispute. Settle it before paying out.' }, 409);
    }

    // The hold, read from the date rather than from the view's `is_due`.
    //
    // is_due also requires the status to be 'pending', which was the wrong
    // thing to gate on here: one transient Stripe failure writes 'failed',
    // is_due goes false, and this branch then refuses the retry forever --
    // with the words "not due yet", which would not even be why. A failed
    // payout is precisely the one that has to be tryable again.
    const dueAt = due.payout_due_at ? Date.parse(String(due.payout_due_at)) : NaN;
    if (!Number.isFinite(dueAt)) {
      return json({ error: 'That event has no end date, so its payout has no due date yet.' }, 409);
    }
    if (dueAt > Date.now()) {
      return json({ error: 'That payout is not due yet.' }, 409);
    }

    try {
      const payout = await stripe('payouts', 'POST', {
        amount: String(cents),
        // Hard-coded, and checked above rather than assumed. events.currency
        // allows CAD and create-event pins it to USD today; the day that
        // changes, a connected account holds a CAD balance and a payout
        // asking for USD is the wrong question entirely.
        currency: 'usd',
        'metadata[event_id]': eventId,
        'metadata[event_name]': String(due.title ?? '').slice(0, 500),
      }, {
        // Paid out of the organiser's own balance, not the platform's.
        'Stripe-Account': String(due.stripe_account_id),
        // Two taps, a retry, a double-submitted screen: Stripe returns the
        // first payout rather than making a second.
        //
        // Bucketed by the hour, and that is the whole subtlety. Stripe saves
        // the first response under a key whether it succeeded or FAILED and
        // keeps it 24 hours, so a key fixed per event replays this morning's
        // balance_insufficient all afternoon -- long after the funds have
        // actually cleared -- and the owner cannot tell a stale answer from
        // a real one.
        //
        // An hour is long enough that every accidental double tap lands in
        // one bucket, and short enough that a deliberate retry later in the
        // day is a real attempt. The guard that actually prevents paying
        // twice is the stored 'released' status above, which never expires;
        // this only has to cover two requests in flight at once.
        'Idempotency-Key':
          `fourcircle_payout_${eventId}_${Math.floor(Date.now() / 3_600_000)}`,
      });

      // Written after the money moves, deliberately. If this write fails the
      // payout still happened, and the next attempt returns that same payout
      // through the idempotency key and records it then. The opposite order
      // would mark an event paid that Stripe had refused.
      const { error: writeErr } = await admin.from('event_payouts').upsert({
        event_id: eventId,
        status: 'released',
        stripe_payout_id: String(payout.id ?? ''),
        amount: cents / 100,
        released_at: new Date().toISOString(),
        note: null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'event_id' });

      // Said out loud rather than swallowed. The money HAS gone; only the
      // record of it failed. Left unsaid, the event stays 'pending' on the
      // due list and somebody sends it again -- and the idempotency key only
      // covers the next 24 hours, so a week later that second tap is a
      // second real payout.
      if (writeErr) {
        console.error('payout sent but not recorded', eventId, payout.id, writeErr.message);
        return json({
          ok: true,
          payoutId: String(payout.id ?? ''),
          amount: cents / 100,
          notRecorded: true,
          // `warning`, not `error`. The client's helper turns any response
          // carrying `error` into a failure, which made this one surface as
          // "Stripe refused that payout" -- the exact opposite of what
          // happened, and an invitation to send it a second time. The one
          // answer in this function that must not read as a failure.
          warning: 'The money was sent, but this could not be written down. ' +
                   'Do not send it again — check the payout in Stripe first.',
        });
      }

      return json({
        ok: true,
        payoutId: String(payout.id ?? ''),
        amount: cents / 100,
        arrivalDate: payout.arrival_date ?? null,
      });
    } catch (err) {
      const e = err as Error & { code?: string };

      // The expected one, and not a fault. Stripe holds new accounts' funds
      // for days before they are available to pay out, so an event that
      // ended this morning often cannot be settled this afternoon. Left as
      // 'pending' so it can simply be tried again later.
      if (e.code === 'balance_insufficient') {
        return json({
          error: "That money has not cleared Stripe yet. It usually takes a couple of days after the sale. Try again then.",
          retryable: true,
        }, 409);
      }

      await admin.from('event_payouts').upsert({
        event_id: eventId,
        status: 'failed',
        amount: cents / 100,
        note: String(e.message ?? '').slice(0, 500),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'event_id' });

      return json({ error: String(e.message || 'Stripe refused that payout.') }, 502);
    }
  }

  return json({ error: 'Unknown action.' }, 400);
});
