import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FILTER_OPTIONS, FILTER_GROUPS, matchesFilter, matchesFilters,
  type FilterableEvent,
} from './eventFilters.ts';

/**
 * Every chip on the Events filter sheet, checked one at a time and then in
 * combination.
 *
 * The reported symptom was "Hybrid doesn't filter correctly". Hybrid on its
 * own was fine; two chips from the same row were not, and that is what these
 * are mostly about.
 */

// A fixed clock, so "today" means something a year from now too.
const NOW = Date.parse('2026-06-15T12:00:00Z');
const at = (iso: string) => Date.parse(iso);
const hours = (n: number) => NOW + n * 3_600_000;
const days = (n: number) => NOW + n * 86_400_000;

const ev = (over: Partial<FilterableEvent> = {}): FilterableEvent => ({
  price: '$10.00',
  venueType: 'in-person',
  type: 'Conference',
  endsAt: new Date(days(2)).toISOString(),
  ...over,
});

// ── Every chip, on its own ────────────────────────────────────────────────

test('Free and Paid', () => {
  assert.equal(matchesFilter(ev({ price: 'Free' }), 'free', NOW), true);
  assert.equal(matchesFilter(ev({ price: '$10.00' }), 'free', NOW), false);
  assert.equal(matchesFilter(ev({ price: '$10.00' }), 'paid', NOW), true);
  assert.equal(matchesFilter(ev({ price: 'Free' }), 'paid', NOW), false);
});

test('In-Person, Online and Hybrid', () => {
  assert.equal(matchesFilter(ev({ venueType: 'in-person' }), 'in-person', NOW), true);
  assert.equal(matchesFilter(ev({ venueType: 'online' }), 'in-person', NOW), false);
  assert.equal(matchesFilter(ev({ venueType: 'hybrid' }), 'in-person', NOW), false);

  assert.equal(matchesFilter(ev({ venueType: 'online' }), 'online', NOW), true);
  assert.equal(matchesFilter(ev({ venueType: 'hybrid' }), 'online', NOW), false);

  assert.equal(matchesFilter(ev({ venueType: 'hybrid' }), 'hybrid', NOW), true);
  assert.equal(matchesFilter(ev({ venueType: 'in-person' }), 'hybrid', NOW), false);
  assert.equal(matchesFilter(ev({ venueType: 'online' }), 'hybrid', NOW), false);
});

test('an event with no format recorded counts as in-person', () => {
  // Made before the field existed. Every one of those was in a room, and
  // dropping them out of the commonest filter would hide real events.
  assert.equal(matchesFilter(ev({ venueType: undefined }), 'in-person', NOW), true);
  assert.equal(matchesFilter(ev({ venueType: undefined }), 'online', NOW), false);
  assert.equal(matchesFilter(ev({ venueType: undefined }), 'hybrid', NOW), false);
});

test('Today, This Week and This Month', () => {
  const laterToday = ev({ endsAt: new Date(hours(3)).toISOString() });
  const inThreeDays = ev({ endsAt: new Date(days(3)).toISOString() });
  const inTwentyDays = ev({ endsAt: new Date(days(20)).toISOString() });
  const yesterday = ev({ endsAt: new Date(days(-1)).toISOString() });

  assert.equal(matchesFilter(laterToday, 'today', NOW), true);
  assert.equal(matchesFilter(inThreeDays, 'today', NOW), false);

  assert.equal(matchesFilter(laterToday, 'week', NOW), true);
  assert.equal(matchesFilter(inThreeDays, 'week', NOW), true);
  assert.equal(matchesFilter(inTwentyDays, 'week', NOW), false);

  assert.equal(matchesFilter(inTwentyDays, 'month', NOW), true);

  // Already over: in none of them.
  for (const f of ['today', 'week', 'month']) {
    assert.equal(matchesFilter(yesterday, f, NOW), false, f + ' matched a finished event');
  }
});

test('an event with no end date is in no date filter, rather than all of them', () => {
  const undated = ev({ endsAt: null });
  for (const f of ['today', 'week', 'month']) {
    assert.equal(matchesFilter(undated, f, NOW), false, f);
  }
});

test('every category chip matches its own type and no other', () => {
  const categories = FILTER_OPTIONS.filter(o => o.group === 'Category').map(o => o.id);
  assert.ok(categories.length >= 7, 'the category chips have gone missing');
  for (const cat of categories) {
    assert.equal(matchesFilter(ev({ type: cat }), cat, NOW), true, cat + ' did not match itself');
    for (const other of categories) {
      if (other === cat) continue;
      assert.equal(matchesFilter(ev({ type: other }), cat, NOW), false,
        cat + ' wrongly matched an event of type ' + other);
    }
  }
});

test('an id belonging to no chip matches nothing', () => {
  // Returning true would make a typo into a filter that silently passes
  // everything, which reads as "the filter is broken" and is unfindable.
  assert.equal(matchesFilter(ev(), 'nonsense', NOW), false);
});

// ── The bug: two chips from one row ───────────────────────────────────────

test('two chips in the same group widen the search instead of emptying it', () => {
  const online = ev({ venueType: 'online' });
  const hybrid = ev({ venueType: 'hybrid' });
  const room = ev({ venueType: 'in-person' });

  // This is what was broken. `.every()` required both, so nothing passed.
  assert.equal(matchesFilters(online, ['online', 'hybrid'], NOW), true);
  assert.equal(matchesFilters(hybrid, ['online', 'hybrid'], NOW), true);
  assert.equal(matchesFilters(room, ['online', 'hybrid'], NOW), false);
});

test('Free and Paid together means either, not neither', () => {
  assert.equal(matchesFilters(ev({ price: 'Free' }), ['free', 'paid'], NOW), true);
  assert.equal(matchesFilters(ev({ price: '$10.00' }), ['free', 'paid'], NOW), true);
});

test('two categories together means either', () => {
  assert.equal(matchesFilters(ev({ type: 'Concert' }), ['Concert', 'Revival'], NOW), true);
  assert.equal(matchesFilters(ev({ type: 'Revival' }), ['Concert', 'Revival'], NOW), true);
  assert.equal(matchesFilters(ev({ type: 'Workshop' }), ['Concert', 'Revival'], NOW), false);
});

// ── Between groups it stays AND ───────────────────────────────────────────

test('chips from different groups must all hold', () => {
  const freeHybrid = ev({ price: 'Free', venueType: 'hybrid' });
  const paidHybrid = ev({ price: '$5.00', venueType: 'hybrid' });
  const freeRoom = ev({ price: 'Free', venueType: 'in-person' });

  assert.equal(matchesFilters(freeHybrid, ['free', 'hybrid'], NOW), true);
  assert.equal(matchesFilters(paidHybrid, ['free', 'hybrid'], NOW), false);
  assert.equal(matchesFilters(freeRoom, ['free', 'hybrid'], NOW), false);
});

test('a group that is OR inside still has to hold against the others', () => {
  // Free, and either online or hybrid.
  const active = ['free', 'online', 'hybrid'];
  assert.equal(matchesFilters(ev({ price: 'Free', venueType: 'online' }), active, NOW), true);
  assert.equal(matchesFilters(ev({ price: 'Free', venueType: 'hybrid' }), active, NOW), true);
  assert.equal(matchesFilters(ev({ price: 'Free', venueType: 'in-person' }), active, NOW), false);
  assert.equal(matchesFilters(ev({ price: '$9.00', venueType: 'online' }), active, NOW), false);
});

test('all four groups at once', () => {
  const active = ['week', 'paid', 'in-person', 'Workshop'];
  const bullseye = ev({
    price: '$12.00', venueType: 'in-person', type: 'Workshop',
    endsAt: new Date(days(3)).toISOString(),
  });
  assert.equal(matchesFilters(bullseye, active, NOW), true);

  // Each one broken in turn must fail.
  assert.equal(matchesFilters({ ...bullseye, price: 'Free' }, active, NOW), false);
  assert.equal(matchesFilters({ ...bullseye, venueType: 'online' }, active, NOW), false);
  assert.equal(matchesFilters({ ...bullseye, type: 'Revival' }, active, NOW), false);
  assert.equal(matchesFilters({ ...bullseye, endsAt: new Date(days(20)).toISOString() }, active, NOW), false);
});

// ── Clearing ──────────────────────────────────────────────────────────────

test('no chips selected lets everything through', () => {
  assert.equal(matchesFilters(ev(), [], NOW), true);
  assert.equal(matchesFilters(ev({ venueType: 'online', price: 'Free' }), [], NOW), true);
});

// ── The list itself ───────────────────────────────────────────────────────

test('every chip belongs to a group the sheet draws', () => {
  for (const o of FILTER_OPTIONS) {
    assert.ok(FILTER_GROUPS.includes(o.group),
      o.id + ' is in group ' + o.group + ', which the filter sheet does not show');
  }
});

test('the fifteen chips are exactly the ones that were there before', () => {
  // The brief was to make the existing filters work, not to change which
  // ones exist. Pinned so a later edit has to be deliberate.
  assert.deepEqual(FILTER_OPTIONS.map(o => o.id), [
    'today', 'week', 'month',
    'free', 'paid',
    'in-person', 'online', 'hybrid',
    'Conference', 'Festival', 'Workshop', 'Revival', 'Service', 'Concert', 'Retreat',
  ]);
});
