/**
 * The end instant, rebuilt from typed text.
 *
 * edit-event has two free-text boxes where create-event has pickers, so this
 * is the only route back to a real instant after an edit. It feeds the
 * three-business-day payout hold, which is why a wrong answer matters more
 * than no answer: null means "keep what is stored".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  endsAtFromText, hasEnded, eventEndsAt,
  startsAtFromText, registrationClosesAt, registrationClosed,
  tabForEvent, hasStarted,
} from './eventTime.ts';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const local = (iso: string | null) => (iso === null ? null : new Date(iso).toString());

test('it reads what create-event writes', () => {
  // formatDate() -> "Sun, Nov 8, 2026", displayTime() -> "6:00 PM - 8:00 PM".
  const got = endsAtFromText('Sun, Nov 8, 2026', '6:00 PM - 8:00 PM');
  assert.ok(got, 'did not parse the app’s own format');
  const d = new Date(got!);
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 10);          // November
  assert.equal(d.getDate(), 8);
  assert.equal(d.getHours(), 20);          // the END of the range, not the start
  assert.equal(d.getMinutes(), 0);
});

test('an en dash works as well as a hyphen', () => {
  assert.equal(
    local(endsAtFromText('Sun, Nov 8, 2026', '6:00 PM – 8:00 PM')),
    local(endsAtFromText('Sun, Nov 8, 2026', '6:00 PM - 8:00 PM')),
  );
});

test('a single time is the end, not the start of a range', () => {
  const d = new Date(endsAtFromText('Nov 8, 2026', '7:00 PM')!);
  assert.equal(d.getHours(), 19);
});

test('no time means the end of that day, never midnight at the start of it', () => {
  const d = new Date(endsAtFromText('Jan 15, 2026', '')!);
  assert.equal(d.getDate(), 15);
  assert.equal(d.getHours(), 23);
  assert.equal(d.getMinutes(), 59);
});

test('the placeholder format a person is shown parses', () => {
  // edit-event's placeholders: "e.g. Jan 15, 2026" and "e.g. 3:00 PM".
  const d = new Date(endsAtFromText('Jan 15, 2026', '3:00 PM')!);
  assert.equal(d.getDate(), 15);
  assert.equal(d.getHours(), 15);
});

test('nonsense returns null so the stored instant is kept', () => {
  for (const [day, clock] of [['', '6:00 PM'], ['next Tuesday-ish', '6:00 PM'],
                              ['   ', ''], ['not a date', 'not a time']]) {
    assert.equal(endsAtFromText(day, clock), null, `${day} / ${clock}`);
  }
});

test('an unparseable time still gives the right day', () => {
  const d = new Date(endsAtFromText('Nov 8, 2026', 'doors at sevenish')!);
  assert.equal(d.getDate(), 8);
  assert.equal(d.getHours(), 23);
});

// ── Parsed by hand, because engines disagree ──────────────────────────────
//
// These passed before this parser existed, and that was the problem: they
// ran on V8, which reads almost anything, while the app runs on Hermes,
// which does not. A green suite said the edit screen worked while the live
// database held an event dated Dec 8 that still started on the 7th.

test('nothing here builds a Date out of a sentence', () => {
  // The whole bug in one line: new Date(`${day} ${clock}`). ECMAScript only
  // promises ISO 8601; everything else is per-engine. If this regex ever
  // matches again, the device and the tests have gone back to disagreeing.
  const src = readFileSync(join(here, 'eventTime.ts'), 'utf8');
  assert.doesNotMatch(src, /new Date\(`/,
    'a Date is being built from an interpolated string again');
  assert.doesNotMatch(src, /new Date\((?!\s*\w+\.y\b)[a-z]\w*\s*\)/,
    'a Date is being built from a free-text variable again');
});

test('the exact event this was found on', () => {
  // date 'Mon, Dec 8, 2026', starts_at on the 7th, registration shut on an
  // event four days away. Dec 8 2026 is a Tuesday, so the weekday is wrong —
  // she edited the 7 to an 8 and left the 'Mon'. The number wins.
  const d = new Date(startsAtFromText('Mon, Dec 8, 2026', '8:00 AM – 11:00 AM')!);
  assert.equal(d.getMonth(), 11);
  assert.equal(d.getDate(), 8);
  assert.equal(d.getHours(), 8);
  assert.equal(d.getMinutes(), 0);
});

test('the formats a person might reasonably type', () => {
  const day = (text: string) => {
    const got = startsAtFromText(text, '9:00 AM');
    return got ? new Date(got).getDate() : null;
  };
  assert.equal(day('Dec 8, 2026'), 8);
  assert.equal(day('December 8th, 2026'), 8);
  assert.equal(day('8 December 2026'), 8);
  assert.equal(day('2026-12-08'), 8);
  assert.equal(day('12/8/2026'), 8);
});

test('a date with no year is refused rather than guessed at', () => {
  // In late December the guess is a coin flip between this year and next,
  // and getting it wrong moves the event by twelve months.
  assert.equal(startsAtFromText('Dec 8', '9:00 AM'), null);
});

test('a day that does not exist is refused', () => {
  // The Date constructor would roll Feb 30 forward to March 2 without a word.
  assert.equal(startsAtFromText('Feb 30, 2026', '9:00 AM'), null);
  assert.equal(startsAtFromText('Nov 31, 2026', '9:00 AM'), null);
});

test('midnight and noon land where they should', () => {
  const at = (clock: string) => new Date(startsAtFromText('Jan 15, 2026', clock)!).getHours();
  assert.equal(at('12:00 AM'), 0);
  assert.equal(at('12:30 PM'), 12);
  assert.equal(at('11:59 PM'), 23);
  assert.equal(at('14:30'), 14);
});

// ── A finished event has to leave, and stay found ────────────────────────
//
// tabForEvent and hasEnded are unit-tested above; these check that the three
// screens actually ask them. Each screen had its own idea of 'past' and all
// three were wrong in a different way on the same November event.

test('the Events tabs all drop a finished event, counts included', () => {
  const src = readFileSync(join(here, '..', '..', 'app', '(tabs)', 'events.tsx'), 'utf8');
  // One base list for List, Attending and Saved. When the filter was applied
  // to only one of them, the tab read "Attending (1)" over an empty list.
  assert.match(src, /const eventsForTab[\s\S]{0,300}?const base = allEvents\.filter\(\(e: any\) => !hasEnded\(e\)\);/,
    'a finished event can still reach one of the tabs');
  assert.doesNotMatch(src, /tab === 'List' \? allEvents\.filter/,
    'List is being treated differently from the other tabs again');
});

test('the My Events pill is worked out, not read from a stored column', () => {
  const src = readFileSync(join(here, '..', '..', 'app', 'my-events.tsx'), 'utf8');
  // Nothing has ever written 'past' to events.status, so a November event
  // announced itself UPCOMING in December while sitting in the Past tab.
  assert.doesNotMatch(src, /statusColor\(event\.status\)/,
    'the pill is reading events.status again, which nothing maintains');
  assert.match(src, /tabForEvent/,
    'the pill no longer shares tabForEvent with the tabs');
});

test('My Tickets keeps the history, below the line rather than in it', () => {
  const src = readFileSync(join(here, '..', '..', 'app', 'my-tickets.tsx'), 'utf8');
  assert.match(src, /const pastTickets = tickets\.filter\(ticketIsPast\)/,
    'past tickets are no longer separated out');
  assert.match(src, /hasEnded\(ev\)/,
    'the split must come from the event, not the date frozen on the ticket');
  // The receipt is the point. A past ticket is never dropped from the list.
  assert.match(src, /\{pastTickets\.map\(ticketRow\)\}/,
    'past tickets are being hidden instead of moved');
});

test('My Tickets orders by when the event is, not when it was bought', () => {
  // The store sorts by purchasedAt, which is the one order nobody standing
  // outside a church cares about. Soonest first above the line, most
  // recent first below it.
  const src = readFileSync(join(here, '..', '..', 'app', 'my-tickets.tsx'), 'utf8');
  assert.match(src, /\.sort\(\(a, b\) => startOf\(a\) - startOf\(b\)\)/,
    'upcoming tickets are not sorted soonest first');
  assert.match(src, /\.sort\(\(a, b\) => startOf\(b\) - startOf\(a\)\)/,
    'past tickets are not sorted most recent first');
  // startsAt is the stored instant; the typed date and time are the
  // fallback for an event made before it was recorded.
  assert.match(src, /ev\.startsAt \|\| startsAtFromText\(ev\.date, ev\.time\)/,
    'the order is not being read from the event start');
});

test('a My Tickets row says the event, when, where and how it stands', () => {
  const src = readFileSync(join(here, '..', '..', 'app', 'my-tickets.tsx'), 'utf8');
  // Date AND time. The row showed the day only, which is no use for an
  // event at 7pm.
  assert.match(src, /\[liveEvent\?\.date \|\| ticket\.eventDate, liveEvent\?\.time\]/,
    'the row is not showing the time next to the date');
  assert.match(src, /ticket\.eventLocation/, 'the row is not showing where');
  // Every state a holder can be in has a word for it.
  for (const key of ['ticketActive', 'refundRequested', 'refundApproved',
                     'refundDeclined', 'refundedWord']) {
    assert.ok(src.includes("t('" + key + "')"),
      'no row status for ' + key);
  }
  // Solid, not tinted -- the same complaint that filled in the event-card
  // badges. A colour with an alpha suffix here would reopen it.
  assert.doesNotMatch(src, /bg: c\.\w+ \+ '/, 'the status pill is see-through again');
  // The codes, the price, the policy and the refund button live behind the
  // tap now, not inline in the list.
  assert.match(src, /onPress=\{\(\) => setOpenId\(ticket\.id\)\}/,
    'tapping a row no longer opens the full ticket');
  assert.match(src, /visible=\{!!openTicket\}/, 'there is no full-ticket sheet');
  assert.match(src, /\{!!openTicket && ticketCard\(openTicket\)\}/,
    'the full ticket is not drawn in the sheet');
});

test('the event page shows what the organiser typed, not a template', () => {
  // `details` was a hardcoded object, so every event in the app had the
  // same What to Expect and the same "All are welcome", and the schedule,
  // parking, venue instructions and notes were never drawn at all.
  const src = readFileSync(join(here, '..', '..', 'app', 'event-detail.tsx'), 'utf8');
  for (const [field, expr] of [
    ['experience', 'fullEvent?.experience ?? []'],
    ['speakers', 'fullEvent?.speakers ?? []'],
    ['audience', "fullEvent?.audience || ''"],
    ['agenda', 'fullEvent?.agenda ?? []'],
    ['parking', "fullEvent?.parking || ''"],
    ['venueInstructions', "fullEvent?.venueInstructions || ''"],
    ['notes', "fullEvent?.notes || ''"],
  ] as const) {
    assert.ok(src.includes(field + ': ' + expr),
      field + ' is not being read from the event');
  }
  // The invented content is gone, not merely overridden.
  assert.doesNotMatch(src, /\['Worship', 'Teaching', 'Fellowship', 'Prayer'\]/,
    'the template What to Expect is back');
  assert.doesNotMatch(src, /audience: 'All are welcome'/,
    'the template audience is back');
  // A blank section is hidden rather than filled in with something
  // plausible: inventing an agenda for somebody else's event is worse than
  // leaving the question unanswered.
  assert.match(src, /\{details\.experience\.length > 0 && \(/,
    'What to Expect still draws when the organiser left it blank');
  assert.match(src, /\{!!details\.audience && \(/,
    'Who Should Attend still draws when the organiser left it blank');
  assert.match(src, /\{details\.agenda\.length > 0 && \(/, 'the schedule has no section');
  assert.match(src, /\{\(!!details\.parking \|\| !!details\.venueInstructions\) && \(/,
    'parking and venue instructions have no section');
  // notes is a string in the store and always has been; the old loop
  // expected {icon,label,value} rows and could never have drawn it.
  assert.match(src, /\{!!details\.notes && \(/, 'notes are not drawn');
  assert.doesNotMatch(src, /details\.notes\.map/, 'notes are still being looped over');
});

test('every event detail field makes the round trip to the database', () => {
  // Saving was never the broken half -- but nothing pinned it, and a
  // column dropped from either direction of the mapping would look exactly
  // like the display bug this test sits next to.
  const api = readFileSync(join(here, 'eventsApi.ts'), 'utf8');
  const sql = readFileSync(join(here, '..', '..', 'supabase', '10_events.sql'), 'utf8');
  const fields: [string, string][] = [
    ['speakers', 'speakers'],
    ['agenda', 'agenda'],
    ['experience', 'experience'],
    ['audience', 'audience'],
    ['venueInstructions', 'venue_instructions'],
    ['parking', 'parking'],
    ['notes', 'notes'],
  ];
  for (const [prop, column] of fields) {
    assert.ok(new RegExp('\\b' + column + '\\s*:\\s*e\\.' + prop).test(api),
      prop + ' is not written to the row');
    assert.ok(new RegExp('\\b' + prop + '\\s*:\\s*r\\.' + column).test(api),
      prop + ' is not read back off the row');
    assert.ok(new RegExp('^\\s*' + column + '\\s', 'm').test(sql),
      column + ' is not a column in 10_events.sql');
  }
  // An edit must not drop the fields the edit screen does not collect.
  const store = readFileSync(join(here, 'eventsStore.ts'), 'utf8');
  assert.match(store, /events\.map\(e => e\.id === id \? \{ \.\.\.e, \.\.\.updates \} : e\)/,
    'updateEvent no longer merges, so editing an event wipes its detail fields');
});

test('both event screens share one date and time picker', () => {
  // edit-event had two free-text boxes where create-event had wheels, and
  // that asymmetry is what produced an event reading Dec 8 whose stored
  // start was the 7th. Shared rather than copied so they cannot drift back
  // apart.
  const edit = readFileSync(join(here, '..', '..', 'app', 'edit-event.tsx'), 'utf8');
  const create = readFileSync(join(here, '..', '..', 'app', 'create-event.tsx'), 'utf8');
  for (const [name, src] of [['edit-event', edit], ['create-event', create]] as const) {
    assert.match(src, /from '\.\.\/src\/components\/DateTimeSheet'/,
      name + ' is not using the shared picker');
  }
  // A TextInput here would raise the keyboard over the wheel it opens.
  assert.doesNotMatch(edit, /onChangeText=\{setDate\}|onChangeText=\{setTime\}/,
    'the date or time can be typed into again');
  assert.match(edit, /minutesOf\(picked\) <= minutesOf\(startTime\)/,
    'an end time before the start is no longer refused');
});

test('the edit screen refuses a date it cannot read', () => {
  // The parser above makes the common formats work. This is the other half:
  // when something still will not parse, the organiser has to be told. The
  // old screen saved the text, kept the old instant and said nothing, which
  // is how an event came to show one date and behave as another.
  const src = readFileSync(join(here, '..', '..', 'app', 'edit-event.tsx'), 'utf8');
  assert.match(src, /parseDayText/,
    'the edit screen does not check the date before saving');
  assert.match(src, /if \(date\.trim\(\) && !parseDayText\(date\)\)[\s\S]{0,600}?return;/,
    'an unreadable date no longer blocks the save');
});

test('an impossible clock falls back to the day, it is not half-read', () => {
  // '6:96 PM' is in the live database. Reading it as 6pm would be inventing
  // a time nobody typed.
  const d = new Date(endsAtFromText('Nov 17, 2026', '6:96 PM')!);
  assert.equal(d.getDate(), 17);
  assert.equal(d.getHours(), 23);
  assert.equal(d.getMinutes(), 59);
});

test('an event is over only once its end has passed', () => {
  const past = { endsAt: new Date('2020-01-01T12:00:00Z').toISOString() };
  const soon = { endsAt: new Date(Date.now() + 3_600_000).toISOString() };
  assert.equal(hasEnded(past), true);
  assert.equal(hasEnded(soon), false);
});

test('an event nobody can date is never treated as over', () => {
  // Events made before ends_at existed. Hiding them would take real events
  // off the list, which is worse than leaving an old one on it.
  assert.equal(hasEnded({ endsAt: undefined }), false);
  assert.equal(hasEnded({ endsAt: '' }), false);
  assert.equal(hasEnded({ endsAt: 'not a timestamp' }), false);
  assert.equal(eventEndsAt({ endsAt: 'not a timestamp' }), null);
});

// ── When registration closes ──────────────────────────────────────────────

const at = (iso: string) => Date.parse(iso);
const EVENING = {
  startsAt: '2026-11-08T23:00:00Z',   // 6pm ET
  endsAt:   '2026-11-09T01:00:00Z',   // 8pm ET
};

test('a paid event closes at its start', () => {
  const e = { ...EVENING, isPaid: true };
  assert.equal(registrationClosesAt(e), at(EVENING.startsAt));
  // Ten minutes in: shut.
  assert.equal(registrationClosed(e, at('2026-11-08T23:10:00Z')), true);
  // Ten minutes before: open.
  assert.equal(registrationClosed(e, at('2026-11-08T22:50:00Z')), false);
});

test('a free event stays open until it ends', () => {
  const e = { ...EVENING, isPaid: false };
  assert.equal(registrationClosesAt(e), at(EVENING.endsAt));
  // Ten past six, somebody walks in. Still open.
  assert.equal(registrationClosed(e, at('2026-11-08T23:10:00Z')), false);
  // After eight, done.
  assert.equal(registrationClosed(e, at('2026-11-09T01:30:00Z')), true);
});

test("the organiser's own cutoff beats both defaults", () => {
  const cutoff = '2026-11-08T20:00:00Z';   // 3pm ET, doors at six
  for (const isPaid of [true, false]) {
    const e = { ...EVENING, isPaid, registrationClosesAt: cutoff };
    assert.equal(registrationClosesAt(e), at(cutoff), `isPaid ${isPaid}`);
    assert.equal(registrationClosed(e, at('2026-11-08T21:00:00Z')), true);
    assert.equal(registrationClosed(e, at('2026-11-08T19:00:00Z')), false);
  }
});

test('an event nobody can time is never closed', () => {
  // Events made before these columns existed. Refusing a real registration
  // because nothing was recorded is worse than taking a late one.
  assert.equal(registrationClosesAt({ isPaid: true }), null);
  assert.equal(registrationClosed({ isPaid: true }), false);
  assert.equal(registrationClosed({ isPaid: false, endsAt: 'nonsense' }), false);
  // A paid event with no start falls through to nothing, not to its end.
  assert.equal(registrationClosesAt({ isPaid: true, endsAt: EVENING.endsAt }), null);
});

test('a start is parsed from the beginning of a range, not the end', () => {
  const d = new Date(startsAtFromText('Sun, Nov 8, 2026', '6:00 PM - 8:00 PM')!);
  assert.equal(d.getHours(), 18);
  assert.equal(d.getDate(), 8);
});

test('a start with no time is the beginning of its day, not the close', () => {
  const d = new Date(startsAtFromText('Nov 8, 2026', '')!);
  assert.equal(d.getHours(), 0);
  assert.equal(d.getMinutes(), 0);
});

// ── The My Events tabs: the ten cases, one per test ───────────────────────
// Against the real tabForEvent, at fixed instants, so "today" and "next week"
// mean the same thing every time this runs.

// A Thursday. Events below are built around it in New York time.
const NOW = Date.parse('2026-11-05T19:00:00-05:00');   // Thu 5 Nov, 7:00 PM ET
const ny = (iso: string) => new Date(iso).toISOString();

const published = (startsAt: string, endsAt: string) =>
  ({ status: 'upcoming', startsAt: ny(startsAt), endsAt: ny(endsAt) });

test('1. a published event next week is Upcoming', () => {
  const e = published('2026-11-12T18:00:00-05:00', '2026-11-12T20:00:00-05:00');
  assert.equal(tabForEvent(e, NOW), 'Upcoming');
});

test('2. a published event today is Active before, at and after its start', () => {
  const e = published('2026-11-05T18:00:00-05:00', '2026-11-05T22:00:00-05:00');
  // Before it starts it is still to come.
  assert.equal(tabForEvent(e, Date.parse('2026-11-05T17:00:00-05:00')), 'Upcoming');
  // On the hour, and an hour in: Active, not Past.
  assert.equal(tabForEvent(e, Date.parse('2026-11-05T18:00:00-05:00')), 'Active');
  assert.equal(tabForEvent(e, NOW), 'Active');
});

test('3. a published event today whose end time has passed is Past', () => {
  const e = published('2026-11-05T14:00:00-05:00', '2026-11-05T16:00:00-05:00');
  assert.equal(tabForEvent(e, NOW), 'Past');
});

test('4. no end time: Active until the end of the day, Past the next', () => {
  // create-event writes 23:59 of the day when no end time is given.
  const e = published('2026-11-05T18:00:00-05:00', '2026-11-05T23:59:00-05:00');
  assert.equal(tabForEvent(e, Date.parse('2026-11-05T23:50:00-05:00')), 'Active');
  assert.equal(tabForEvent(e, Date.parse('2026-11-06T00:30:00-05:00')), 'Past');
});

test('5. a published event dated yesterday is Past', () => {
  const e = published('2026-11-04T18:00:00-05:00', '2026-11-04T23:59:00-05:00');
  assert.equal(tabForEvent(e, NOW), 'Past');
});

test('6. a draft is only ever in Drafts, future or past', () => {
  const future = { status: 'draft', startsAt: ny('2026-12-01T18:00:00-05:00'),
                   endsAt: ny('2026-12-01T20:00:00-05:00') };
  const past   = { status: 'draft', startsAt: ny('2026-10-01T18:00:00-05:00'),
                   endsAt: ny('2026-10-01T20:00:00-05:00') };
  assert.equal(tabForEvent(future, NOW), 'Drafts');
  // This is the one that was in two tabs at once: Past and Drafts.
  assert.equal(tabForEvent(past, NOW), 'Drafts');
});

test('7. a multi-day event mid-run is Active', () => {
  const e = published('2026-11-03T09:00:00-05:00', '2026-11-08T17:00:00-05:00');
  assert.equal(tabForEvent(e, NOW), 'Active');
  // And on its last day, before the end.
  assert.equal(tabForEvent(e, Date.parse('2026-11-08T12:00:00-05:00')), 'Active');
});

test('8. publishing a draft moves it to Upcoming, or Active if it has begun', () => {
  const dates = { startsAt: ny('2026-11-12T18:00:00-05:00'),
                  endsAt: ny('2026-11-12T20:00:00-05:00') };
  assert.equal(tabForEvent({ status: 'draft', ...dates }, NOW), 'Drafts');
  assert.equal(tabForEvent({ status: 'upcoming', ...dates }, NOW), 'Upcoming');

  const running = { startsAt: ny('2026-11-05T18:00:00-05:00'),
                    endsAt: ny('2026-11-05T22:00:00-05:00') };
  assert.equal(tabForEvent({ status: 'upcoming', ...running }, NOW), 'Active');
});

test('10. every event lands in exactly one tab, and never none', () => {
  // Case 9 is a deletion, which removes the row and is not this function's
  // to answer. This is the invariant the whole thing exists for.
  const samples = [
    published('2026-11-12T18:00:00-05:00', '2026-11-12T20:00:00-05:00'),
    published('2026-11-05T18:00:00-05:00', '2026-11-05T22:00:00-05:00'),
    published('2026-11-04T18:00:00-05:00', '2026-11-04T23:59:00-05:00'),
    { status: 'draft', startsAt: ny('2026-10-01T18:00:00-05:00'), endsAt: ny('2026-10-01T20:00:00-05:00') },
    { status: 'upcoming', lifecycle: 'cancelled', startsAt: ny('2026-11-12T18:00:00-05:00'), endsAt: ny('2026-11-12T20:00:00-05:00') },
    { status: 'upcoming' },                                   // no dates at all
    { status: 'upcoming', startsAt: null, endsAt: 'nonsense' },
  ];
  const tabs = ['Upcoming', 'Active', 'Past', 'Drafts'];
  for (const e of samples) {
    const landed = tabs.filter(tab => tabForEvent(e as never, NOW) === tab);
    assert.equal(landed.length, 1, `${JSON.stringify(e)} landed in ${landed.length} tabs`);
  }
});

test('a cancelled event is not Upcoming', () => {
  // It was. The app told you an event was going ahead after it was called off.
  const e = { status: 'upcoming', lifecycle: 'cancelled',
              startsAt: ny('2026-11-12T18:00:00-05:00'),
              endsAt: ny('2026-11-12T20:00:00-05:00') };
  assert.equal(tabForEvent(e, NOW), 'Past');
});

test('an event with no dates stays visible rather than disappearing', () => {
  assert.equal(tabForEvent({ status: 'upcoming' }, NOW), 'Upcoming');
  assert.equal(hasStarted({ startsAt: undefined }, NOW), false);
});

test('no profile screen shows a Faith Gallery any more', () => {
  // It went from a person's own profile tab and from Edit Profile first,
  // which left user-profile.tsx -- the page you get when you tap somebody
  // else's name -- as the only place it still appeared, showing photos
  // their owner could no longer see or manage on their own profile.
  for (const file of ['user-profile.tsx', 'edit-profile.tsx',
                      join('(tabs)', 'profile.tsx')]) {
    const src = readFileSync(join(here, '..', '..', 'app', file), 'utf8');
    assert.doesNotMatch(src, /t\('faithGallery'\)/,
      file + ' still draws a Faith Gallery heading');
    assert.doesNotMatch(src, /showAllGallery/,
      file + ' still has the gallery see-more toggle');
  }
});

test('a reshared post is a white card, not a dark panel', () => {
  // repostCard was filled with cardAlt -- a grey inset in light mode and a
  // genuinely dark panel in dark mode -- so a quoted repost was a block of
  // shadow in the middle of the feed, with the event and church cards
  // nested inside it already drawn on c.card.
  const src = readFileSync(join(here, '..', 'components', 'PostCard.tsx'), 'utf8');
  const style = src.split('\n').find(l => l.includes('repostCard:{'));
  assert.ok(style, 'the repostCard style is gone');
  assert.match(style!, /backgroundColor:c\.card\}/,
    'the quoted repost is not on the card surface');
  assert.doesNotMatch(style!, /backgroundColor:c\.cardAlt/,
    'the quoted repost is filled again');
  // With no fill the outline is all that marks the quote out, and c.border
  // is too faint in light mode to carry it alone.
  assert.match(style!, /borderColor:c\.isDark\?c\.border:'#ECE8E0'/,
    'the quoted repost has no visible outline in light mode');
});
