import { eventEndsAt } from './eventTime.ts';

/**
 * The filter chips on the Events tab, and the rule for who passes them.
 *
 * Lifted out of the screen so it can be tested. The screen imports the list
 * from here and draws it exactly as before -- no option is added, removed or
 * renamed.
 *
 * WHY IT WAS WRONG
 *
 * Every selected chip had to match:
 *
 *     activeFilters.every(f => ...)
 *
 * which is right between groups and wrong inside one. No event is both Free
 * and Paid, or both In-Person and Hybrid, or both a Conference and a
 * Festival, so picking two chips from the same row always returned nothing
 * at all. Tapping a second format to widen the search silently emptied it.
 *
 * Inside a group the chips are alternatives, so they are OR. Between groups
 * they are conditions, so they stay AND: Free + Hybrid means a free hybrid
 * event, and Free + Paid means either, which is the same as neither being
 * selected.
 */

export type FilterOption = { id: string; label: string; group: string };

export const FILTER_OPTIONS: FilterOption[] = [
  { id: 'today', label: 'Today', group: 'Date' },
  { id: 'week', label: 'This Week', group: 'Date' },
  { id: 'month', label: 'This Month', group: 'Date' },
  { id: 'free', label: 'Free Events', group: 'Price' },
  { id: 'paid', label: 'Paid Events', group: 'Price' },
  { id: 'in-person', label: 'In-Person', group: 'Format' },
  { id: 'online', label: 'Online', group: 'Format' },
  { id: 'hybrid', label: 'Hybrid', group: 'Format' },
  { id: 'Conference', label: 'Conference', group: 'Category' },
  { id: 'Festival', label: 'Festival', group: 'Category' },
  { id: 'Workshop', label: 'Workshop', group: 'Category' },
  { id: 'Revival', label: 'Revival', group: 'Category' },
  { id: 'Service', label: 'Service', group: 'Category' },
  { id: 'Concert', label: 'Concert', group: 'Category' },
  { id: 'Retreat', label: 'Retreat', group: 'Category' },
];

export const FILTER_GROUPS = ['Date', 'Price', 'Format', 'Category'];

const GROUP_OF: Record<string, string> =
  Object.fromEntries(FILTER_OPTIONS.map(o => [o.id, o.group]));

/** What a filter needs to know about an event. */
export type FilterableEvent = {
  price?: string;
  venueType?: string;
  type?: string;
  endsAt?: string | null;
};

const DAY = 86_400_000;

/**
 * Measured against the event's own end, the only real instant it has.
 * `date` is free text the organiser typed and will not parse reliably.
 */
function endsWithin(e: FilterableEvent, days: number, now: number): boolean {
  const end = eventEndsAt(e);
  if (end === null) return false;
  if (end < now) return false;
  return end < now + days * DAY;
}

function endsToday(e: FilterableEvent, now: number): boolean {
  const end = eventEndsAt(e);
  if (end === null) return false;
  const d = new Date(end), t = new Date(now);
  return d.getFullYear() === t.getFullYear()
      && d.getMonth() === t.getMonth()
      && d.getDate() === t.getDate();
}

/** One chip against one event. */
export function matchesFilter(e: FilterableEvent, id: string, now: number): boolean {
  switch (id) {
    case 'free':  return e.price === 'Free';
    case 'paid':  return e.price !== 'Free';
    // An event with no format recorded was made before the field existed,
    // and every one of those was in a room.
    case 'in-person': return !e.venueType || e.venueType === 'in-person';
    case 'online':    return e.venueType === 'online';
    case 'hybrid':    return e.venueType === 'hybrid';
    case 'today': return endsToday(e, now);
    case 'week':  return endsWithin(e, 7, now);
    case 'month': return endsWithin(e, 31, now);
    default:
      // Everything left is a category, and it is only a category if this
      // list says so. An unknown id matching everything is how a typo turns
      // into a filter that quietly does nothing.
      return GROUP_OF[id] === 'Category' ? e.type === id : false;
  }
}

/**
 * Every active chip, grouped: OR within a group, AND between them.
 *
 * No chips selected means everything passes, which is what an untouched
 * filter sheet should do.
 */
export function matchesFilters(
  e: FilterableEvent,
  active: string[],
  now: number = Date.now(),
): boolean {
  if (!active || active.length === 0) return true;

  const byGroup = new Map<string, string[]>();
  for (const id of active) {
    // An id from no known group is still honoured on its own rather than
    // dropped, so a chip added to the screen and forgotten here fails
    // visibly instead of silently passing everything.
    const g = GROUP_OF[id] ?? `__${id}`;
    byGroup.set(g, [...(byGroup.get(g) ?? []), id]);
  }

  for (const ids of byGroup.values()) {
    if (!ids.some(id => matchesFilter(e, id, now))) return false;
  }
  return true;
}
