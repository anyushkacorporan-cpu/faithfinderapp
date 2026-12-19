import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  renderHtml, renderText, subjectFor, esc,
} from './functions/_shared/eventEmail.ts';

const here = dirname(fileURLToPath(import.meta.url));

const event = {
  id: 'ev_1',
  title: 'Women’s Conference',
  whenText: 'Saturday, 14 March 2026, 9:00 AM (EST)',
  venueName: 'Grace Community Church',
  venueAddress: '128 Faith Street, Glen Cove, NY',
  organizer: 'Grace Community Church',
  photoUrl: 'https://fourcircle.app/img/x.jpg',
  isPaid: true,
};
const ticket = { orderId: 'FC-8KQ2', quantity: 2 };

// ── The copy a deployed function has to match ─────────────────────────────

/**
 * The dashboard editor cannot reach outside a function's own folder, and the
 * Supabase CLI will not run on the machine this is deployed from, so each
 * function carries its own copy of the template instead of importing a
 * shared one. Copies drift. This is what stops them.
 */
test('both deployed copies are identical to the canonical template', () => {
  const canonical = readFileSync(join(here, 'functions/_shared/eventEmail.ts'), 'utf8');
  // event-notify only. payments carried a copy for a while and never
  // imported it — it sends no mail itself; it writes to ticket_mail_queue
  // and event-notify sends. An unused copy is one more file to paste by
  // hand on every deploy and one more thing to drift.
  const copy = readFileSync(join(here, 'functions/event-notify/eventEmail.ts'), 'utf8');
  assert.equal(copy, canonical,
    'event-notify/eventEmail.ts has drifted from _shared/eventEmail.ts — copy it across');
});

// ── event-notify actually uses it ─────────────────────────────────────────

const notify = () => readFileSync(join(here, 'functions/event-notify/index.ts'), 'utf8');

test('event-notify sends the shared layout, not its own inline one', () => {
  const fn = notify();
  assert.match(fn, /from '\.\/eventEmail\.ts'/);
  assert.match(fn, /renderHtml\(kind, facts, ticket, changes\)/);
  assert.doesNotMatch(fn, /function changedHtml/,
    'the old inline template is back');
  assert.doesNotMatch(fn, /function cancelledHtml/,
    'the old inline template is back');
});

test('it reads the columns the details block needs', () => {
  // The email used to say the event's name and nothing else because this
  // select only asked for three columns.
  const fn = notify();
  for (const col of ['venue_name', 'venue_address', 'organizer', 'banner_image', 'timezone', 'end_time']) {
    assert.ok(fn.includes(col), `events select is missing ${col}`);
  }
});

test('two orders from one person become one email, with both counted', () => {
  // The old code deduplicated addresses and threw the orders away. The email
  // now names a ticket count, so they are folded instead.
  const fn = notify();
  assert.match(fn, /perAddress\.set\(address, \{/);
  assert.match(fn, /quantity: \(seen\?\.quantity \?\? 0\) \+/);
});

test('the time range never uses a dash', () => {
  // A dash in an email reads as a typo or a hyphen depending on the client's
  // font, which is why whenText joins with the word.
  const fn = notify();
  assert.match(fn, /\$\{time\} to \$\{end\}/);
});

// ── The confirmation and the refund actually get sent ─────────────────────

const sql48 = () => readFileSync(join(here, '48_ticket_mail_queue.sql'), 'utf8');

test('a free registration queues a confirmation too', () => {
  // A free ticket is INSERTed already paid by the phone; a paid one is
  // inserted pending by the server and UPDATEd when the card clears. A
  // trigger that only watched one road would email half the people.
  const sql = sql48();
  assert.match(sql, /tg_op = 'INSERT' and new\.status = 'paid'/);
  assert.match(sql, /tg_op = 'UPDATE' and new\.status = 'paid' and old\.status is distinct from 'paid'/);
});

test('cancelling an event does not also send everyone a refund email', () => {
  // Cancelling refunds every ticket, so without this an attendee gets two
  // emails a second apart. The cancellation already says the money is
  // coming back, and it says why.
  assert.match(sql48(), /if ev\.lifecycle is distinct from 'cancelled' then/);
});

test('the refund email quotes the ticket price, not what was paid', () => {
  // total_paid includes the platform and processing fees. The email says
  // fees are not returned, so the number beside it must not include them.
  assert.match(sql48(), /round\(coalesce\(t\.price_per_ticket, 0\) \* coalesce\(t\.quantity, 1\), 2\)/);
  const fn = notify();
  assert.match(fn, /amount: kind === 'refunded' \? money\(row\.price_paid/);
});

test('event-notify flushes the ticket queue as well as the change log', () => {
  const fn = notify();
  assert.match(fn, /rpc\('pending_ticket_mail'/);
  assert.match(fn, /from\('ticket_mail_queue'\)/);
});

test('a queued row is claimed before it is sent', () => {
  // Same bargain as the change log: a function that dies halfway has already
  // told the next caller not to repeat it.
  const fn = notify();
  const claim = /update\(\{ sent_at: new Date\(\)\.toISOString\(\) \}\)\s*\.eq\('id', row\.id\)\.is\('sent_at', null\)/;
  assert.ok(claim.test(fn), 'the ticket queue claim is missing');
});

test('buying a ticket flushes the queue', () => {
  // The queue was only ever flushed when an organiser edited or cancelled an
  // event, so a confirmation would have sat there until that happened to
  // somebody else's event. Checked on the checkout screen, which is the one
  // place both the free and the paid path pass through.
  const checkout = readFileSync(
    join(here, '..', 'app', 'event-checkout.tsx'), 'utf8');
  assert.match(checkout, /function goToTicket[\s\S]{0,800}flushEventNotices/,
    'nothing nudges the server after a purchase');
});

test('every refund path flushes the queue too', () => {
  // The same hole as the test above, left open on the three screens that
  // 48 and 49 added mail to. A trigger writes the row; nothing on this
  // project runs on a timer, so the row waits for a screen to call
  // event-notify. Buying, editing and cancelling an event all did. Asking
  // for a refund, approving one and declining one did not.
  //
  // It was visible in ticket_mail_queue rather than reasoned about: a
  // refund notice written at 00:57 was sent at 01:27:48, the same second as
  // an unrelated purchase, because that purchase was the next flush of any
  // kind. The refund_requested and refunded rows written after it had
  // sent_at null and stayed that way.
  //
  // A scheduled drain is the real answer and belongs on the server. These
  // calls are the belt to its braces: they cost nothing, they cannot fail
  // in a way the user sees, and they close the gap today.
  const tickets = readFileSync(join(here, '..', 'app', 'my-tickets.tsx'), 'utf8');
  assert.match(tickets, /await requestRefund\([\s\S]{0,1800}?flushEventNotices/,
    "asking for a refund leaves the organiser's notice sitting in the queue");
  assert.match(tickets, /await cancelRegistration\([\s\S]{0,900}?flushEventNotices/,
    'giving up a seat does not flush');

  const decide = readFileSync(join(here, '..', 'app', 'refund-requests.tsx'), 'utf8');
  assert.match(decide, /await decideRefund\(request\.id, true\)[\s\S]{0,900}?flushEventNotices/,
    "approving a refund leaves the buyer's refund email in the queue");
  assert.match(decide, /await decideRefund\(declining\.id, false[\s\S]{0,900}?flushEventNotices/,
    'declining a refund does not flush');
});

test('a queued row with no address is claimed, not retried forever', () => {
  assert.match(notify(), /if \(!address\) \{/);
});

// ── The two refund-request emails ─────────────────────────────────────────

const sql49 = () => readFileSync(join(here, '49_refund_mail.sql'), 'utf8');

test('a refund request emails the organizer, not the person who asked', () => {
  // Sending it to the attendee would tell them what they already know and
  // tell the organiser nothing, which is the whole bug.
  assert.match(sql49(), /when q\.kind = 'refund_requested' then[\s\S]{0,400}au\.email/);
});

test('approving queues nothing extra', () => {
  // The refund marks the ticket refunded and 48 sends the refund email off
  // the back of that. A second email would say less and arrive first.
  const sql = sql49();
  assert.match(sql, /new\.status = 'declined'/);
  assert.doesNotMatch(sql, /new\.status = 'approved'/);
});

test('the organizer is told the clock, and the attendee is told the reason', () => {
  const r = renderText('refund_requested', event, { reason: 'Childcare fell through' });
  assert.match(r, /5 business days/);
  assert.match(r, /Childcare fell through/);

  const d = renderText('refund_declined', event, { declineReason: 'Catering is already paid' });
  assert.match(d, /Catering is already paid/);
});

test('neither person is read back their own words', () => {
  // The attendee's reason belongs in the organiser's email and nowhere else.
  const d = renderText('refund_declined', event, { reason: 'Childcare fell through' });
  assert.doesNotMatch(d, /Childcare/);
});

test('every kind has a subject naming the event', () => {
  for (const kind of ['refund_requested', 'refund_declined'] as const) {
    assert.match(subjectFor(kind, 'Spring Retreat'), /Spring Retreat/);
  }
});

// ── Giving up a free seat ─────────────────────────────────────────────────

test('a registration cannot be cancelled after the event has happened', () => {
  // Found by cancelling a registration for an event twelve days past. No
  // money is involved, which is why it slipped through: the thing at stake
  // is the attendance record. Marking the ticket refunded makes it look as
  // though that person was never registered, so an organiser looking back
  // at who came finds one fewer than was there.
  const fn = readFileSync(join(here, 'functions/payments/index.ts'), 'utf8');
  const action = fn.slice(fn.indexOf("action === 'registration_cancel'"));
  const body = action.slice(0, action.indexOf("action === 'refund_decide'"));
  assert.match(body, /ends_at/, 'nothing checks whether the event is over');
  assert.match(body, /That event has already happened/);
});

test('an event with no recorded end is not treated as ended', () => {
  // Refusing a real cancellation because a column was never filled is worse
  // than allowing a pointless one, and it is the same rule the create action
  // applies to a missing registration deadline.
  const fn = readFileSync(join(here, 'functions/payments/index.ts'), 'utf8');
  assert.match(fn, /if \(evRow\?\.ends_at\) \{/);
});

// ── Subjects ──────────────────────────────────────────────────────────────

test('every subject names the event', () => {
  for (const kind of ['registered', 'changed', 'cancelled', 'refunded'] as const) {
    assert.match(subjectFor(kind, 'Women’s Conference'), /Women’s Conference/);
  }
});

test('the subjects are the ones that were asked for', () => {
  assert.equal(subjectFor('registered', 'X'), "You're registered: X");
  assert.equal(subjectFor('changed', 'X'), 'Update: X has changed');
  assert.equal(subjectFor('cancelled', 'X'), 'Cancelled: X');
});

// ── The layout contract ───────────────────────────────────────────────────

test('600px, white, and a serif heading', () => {
  const html = renderHtml('registered', event, ticket);
  assert.match(html, /width="600"/);
  assert.match(html, /background:#ffffff/);
  assert.match(html, /font-family:Georgia/);
});

test('the cover photo is there, full width, with alt text', () => {
  const html = renderHtml('registered', event, ticket);
  assert.match(html, /<img src="https:\/\/fourcircle\.app\/img\/x\.jpg"/);
  // A typographic apostrophe is not an ASCII one, so esc() leaves it alone.
  // Checking for &#39; here was a wrong assumption in this test, not a bug.
  assert.match(html, /alt="Women\u2019s Conference"/);
  assert.match(html, /width:100%/);
});

test('no photo leaves no broken image behind', () => {
  const html = renderHtml('registered', { ...event, photoUrl: null }, ticket);
  assert.doesNotMatch(html, /<img/);
});

test('an app-only path is not used as a photo', () => {
  // A relative path or a file:// URL renders as a broken image icon, which
  // is worse than no photo.
  for (const bad of ['/img/x.jpg', 'file:///x.jpg', 'http://x/y.jpg', 'x.jpg']) {
    assert.doesNotMatch(renderHtml('registered', { ...event, photoUrl: bad }, ticket), /<img/,
      `${bad} was used as a cover photo`);
  }
});

test('the details block carries what somebody needs at a door', () => {
  const html = renderHtml('registered', event, ticket);
  for (const want of [
    'Saturday, 14 March 2026, 9:00 AM (EST)',
    'Grace Community Church',
    '128 Faith Street, Glen Cove, NY',
    '2 tickets',
    'FC-8KQ2',
  ]) {
    assert.ok(html.includes(esc(want)), `details block is missing ${want}`);
  }
});

test('one ticket is not called tickets', () => {
  assert.match(renderHtml('registered', event, { quantity: 1 }), /1 ticket</);
});

test('there is a button and a footer', () => {
  const html = renderHtml('cancelled', event, ticket);
  assert.match(html, /View event in FourCircle/);
  assert.match(html, /support@fourcircle\.app/);
});

// ── What each email says ──────────────────────────────────────────────────

test('a cancelled paid event promises everything back, fees included', () => {
  // Checked on the text part, so an apostrophe escaped into &#39; in the HTML
  // cannot fail a test that is really about the promise being made.
  const text = renderText('cancelled', event, ticket);
  assert.match(text, /This event has been cancelled/);
  assert.match(text, /fees included/);
  assert.match(text, /5 to 10 business days/);
});

test('a cancelled free event does not promise a refund', () => {
  const html = renderHtml('cancelled', { ...event, isPaid: false }, ticket);
  assert.match(html, /This event has been cancelled/);
  assert.doesNotMatch(html, /refunded to/);
  assert.match(html, /nothing to refund/);
});

test('an approved refund says the service fee IS coming back, and which one is not', () => {
  // The difference between this and a cancellation is now exactly Stripe's
  // cut. An approved refund returns the ticket price and our service fee;
  // the card processing fee is the only thing kept, and only because the
  // card network keeps it.
  const text = renderText('refunded', event, { ...ticket, amount: '$48.00' });
  assert.match(text, /service fee back/);
  assert.match(text, /processing fee isn't included/);
  // The reason matters as much as the fact. Without it, a fee we did not
  // keep reads as a fee we kept.
  assert.match(text, /card network doesn't return it/);
  assert.match(renderHtml('refunded', event, { ...ticket, amount: '$48.00' }), /\$48\.00/);
});

test('a cancellation still returns absolutely everything', () => {
  // The one case where FourCircle absorbs Stripe's fee, because the event
  // not happening is not the buyer's doing.
  const text = renderText('cancelled', event, ticket);
  assert.match(text, /all of your money back, fees included/);
});

test('only the fields that changed are listed', () => {
  const html = renderHtml('changed', event, ticket, [
    { field: 'time', old: '9:00 AM', new: '10:00 AM' },
  ]);
  assert.match(html, /9:00 AM/);
  assert.match(html, /10:00 AM/);
  assert.doesNotMatch(html, /Location/);
});

// ── Both parts, every time ────────────────────────────────────────────────

test('there is a plain text version of each', () => {
  for (const kind of ['registered', 'changed', 'cancelled', 'refunded'] as const) {
    const text = renderText(kind, event, ticket);
    assert.ok(text.length > 40, `${kind} has no text part`);
    assert.doesNotMatch(text, /</, `${kind} text part contains markup`);
    assert.match(text, /support@fourcircle\.app/);
  }
});

test('a name with a quote in it cannot break out of an attribute', () => {
  const html = renderHtml('registered', { ...event, title: '"><script>x</script>' }, ticket);
  assert.doesNotMatch(html, /<script>/);
});
