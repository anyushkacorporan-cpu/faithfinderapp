/**
 * When an event is over.
 *
 * Its own file because it is pure -- no store, no network, no React -- which
 * is what lets it be tested. eventsStore reaches for AsyncStorage and the
 * events API the moment it is imported, and node's test runner cannot load
 * that; the three-business-day payout hold reads from here, so being able to
 * check it matters more than keeping it beside the store.
 */
/**
 * Build an end instant from the text an organiser typed.
 *
 * create-event has date and time pickers and produces a real Date; edit-event
 * has two free-text boxes, so this is the only way back to an instant after
 * someone edits one. It reads what those screens write -- "Sun, Nov 8, 2026"
 * and "6:00 PM - 8:00 PM" -- and takes the END of a time range, since that is
 * what ends_at means.
 *
 * Returns null when the text does not parse, and callers must keep the stored
 * value in that case. Overwriting a good timestamp with a guess is worse than
 * leaving it: ends_at starts the payout clock.
 */
export function startsAtFromText(dateText: string, timeText: string): string | null {
  return instantFromText(dateText, timeText, 'start');
}

export function endsAtFromText(dateText: string, timeText: string): string | null {
  return instantFromText(dateText, timeText, 'end');
}

/**
 * WHY A STRING IS NEVER HANDED TO THE Date CONSTRUCTOR
 *
 * It used to, and that is a bug that only shows up on a phone. ECMAScript
 * requires engines to parse ISO 8601 and leaves every other format entirely
 * up to them. Node runs V8, which happily reads "Mon, Dec 8, 2026"; React
 * Native runs Hermes, which is far stricter. So the unit tests below passed
 * on every format while the same call returned NaN on the device.
 *
 * The visible symptom: an organiser edits the date of their event, the screen
 * shows the new date, and starts_at never moves. The parse returned null,
 * instantFromText's caller correctly kept the stored instant rather than
 * guessing, and nothing said a word. One event in the live database has
 * date 'Mon, Dec 8, 2026' and starts_at on the 7th for exactly this reason.
 *
 * It matters more than a wrong label. starts_at is when registration closes
 * for a paid event, and ends_at starts the organiser's payout clock.
 *
 * So the text is taken apart by hand and the Date is built from numbers,
 * which every engine agrees on.
 */

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/** Rejects Feb 30 and friends, which the Date constructor rolls forward. */
function realDay(y: number, m: number, d: number): { y: number; m: number; d: number } | null {
  if (!Number.isInteger(y) || m < 0 || m > 11 || d < 1 || d > 31) return null;
  const probe = new Date(y, m, d);
  if (probe.getFullYear() !== y || probe.getMonth() !== m || probe.getDate() !== d) return null;
  return { y, m, d };
}

/**
 * The calendar day an organiser typed.
 *
 * A year is required. "Dec 8" is a reasonable thing to type and an
 * unreasonable thing to guess at: in the last weeks of December the answer
 * is a coin flip between this year and next, and silently picking wrong
 * moves somebody's event by twelve months. Returning null makes the edit
 * screen say so instead.
 */
export function parseDayText(dateText: string): { y: number; m: number; d: number } | null {
  const s = (dateText || '').trim();
  if (!s) return null;

  // ISO first: the one spelling every engine, and every human, agrees on.
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (iso) return realDay(+iso[1], +iso[2] - 1, +iso[3]);

  // "Mon, Dec 8, 2026", "Dec 8 2026", "December 8th, 2026".
  //
  // A leading weekday is skipped, not checked. Dec 8 2026 is a Tuesday, and
  // somebody editing "Mon, Dec 7, 2026" into "Mon, Dec 8, 2026" leaves a
  // weekday that no longer matches the date. The number they changed is the
  // one they meant; refusing over the word they did not touch would be
  // pedantry with a real cost.
  const named = /(?:^|[\s,])([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\s*,?\s*(\d{4})\b/.exec(s);
  if (named) {
    const m = MONTHS[named[1].slice(0, 3).toLowerCase()];
    if (m !== undefined) return realDay(+named[3], m, +named[2]);
  }

  // "8 December 2026", which is how most of the world writes it.
  const dayFirst = /(?:^|[\s,])(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?\s*,?\s*(\d{4})\b/.exec(s);
  if (dayFirst) {
    const m = MONTHS[dayFirst[2].slice(0, 3).toLowerCase()];
    if (m !== undefined) return realDay(+dayFirst[3], m, +dayFirst[1]);
  }

  // 12/8/2026, read US-style, because that is the order the app displays.
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (slash) return realDay(+slash[3], +slash[1] - 1, +slash[2]);

  return null;
}

/** One clock time, 24-hour, or null when there is nothing usable in it. */
export function parseClockText(timeText: string): { h: number; min: number } | null {
  const s = (timeText || '').trim();
  if (!s) return null;

  const ampm = /(\d{1,2})(?::(\d{2}))?\s*([AaPp])\.?[Mm]\.?/.exec(s);
  if (ampm) {
    const raw = +ampm[1];
    const min = ampm[2] ? +ampm[2] : 0;
    // 6:96 PM is in the live database. It is not 6pm with a typo we may
    // quietly drop, it is unreadable, and the caller has a sensible default
    // for unreadable.
    if (raw < 1 || raw > 12 || min > 59) return null;
    const h = raw === 12 ? 0 : raw;
    return { h: /[Pp]/.test(ampm[3]) ? h + 12 : h, min };
  }

  const h24 = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (h24) {
    const h = +h24[1], min = +h24[2];
    if (h > 23 || min > 59) return null;
    return { h, min };
  }

  return null;
}

function instantFromText(dateText: string, timeText: string, which: 'start' | 'end'): string | null {
  const day = parseDayText(dateText);
  if (!day) return null;

  // "6:00 PM - 8:00 PM" and "6:00 PM – 8:00 PM" both mean the same thing, and
  // the app writes the en dash while a person typing writes the hyphen.
  const parts = (timeText || '').split(/\s*[-\u2013\u2014]\s*/);
  const clockText = (which === 'start' ? parts[0] : parts[parts.length - 1]) || '';
  const clock = parseClockText(clockText);

  const at = new Date(day.y, day.m, day.d, 0, 0, 0, 0);
  // A date with no usable time lands at midnight, which would end the event
  // before it started. An event with no end runs to the close of its day.
  if (clock) at.setHours(clock.h, clock.min, 0, 0);
  else setDefaultHour(at, which);
  return at.toISOString();
}

/** No usable time: a start is the beginning of its day, an end the close. */
function setDefaultHour(d: Date, which: 'start' | 'end') {
  if (which === 'start') d.setHours(0, 0, 0, 0);
  else d.setHours(23, 59, 0, 0);
}

/**
 * Whether the event has begun.
 *
 * Unknown reads as "not yet", so an event made before starts_at existed sits
 * under Upcoming rather than vanishing. Never hidden for want of a column.
 */
export function hasStarted(
  e: { startsAt?: string | null },
  now: number = Date.now(),
): boolean {
  const t = parseInstant(e.startsAt);
  return t !== null && t <= now;
}

export type MyEventsTab = 'Upcoming' | 'Active' | 'Past' | 'Drafts';

/**
 * The one tab an event belongs to.
 *
 * One function rather than five independent conditions, because the rule is
 * that an event appears in exactly one tab and that is far easier to
 * guarantee by construction than to keep true across five filters that each
 * grew their own idea of the answer. Which is what had happened:
 *
 *   Active   read `status === 'active'`, and NOTHING has ever written
 *            'active' — the tab was permanently empty, like Past before it.
 *   Upcoming was everything not draft and not ended, so an event happening
 *            right now sat in Upcoming.
 *   Past     was anything ended, drafts included, so a draft dated yesterday
 *            appeared in Past AND in Drafts.
 *
 * The order below is the rule. Draft first, because a draft is a draft
 * whatever its date. Then over, because something finished is not upcoming.
 * Then begun. Everything else is still to come.
 *
 * A cancelled event counts as over. It was showing as Upcoming, which is the
 * app saying an event is going ahead after the organiser called it off.
 */
export function tabForEvent(
  e: {
    status?: string;
    lifecycle?: string;
    startsAt?: string | null;
    endsAt?: string | null;
  },
  now: number = Date.now(),
): MyEventsTab {
  if (e.status === 'draft') return 'Drafts';
  if (e.lifecycle === 'cancelled' || hasEnded(e, now)) return 'Past';
  if (hasStarted(e, now)) return 'Active';
  return 'Upcoming';
}

/**
 * When registration stops.
 *
 * Paid closes at the start: somebody buying a $30 ticket at 7:30 for a six-to-
 * eight concert has paid full price for half an hour, and FourCircle is the
 * merchant of record when they dispute it. Free stays open to the end, because
 * walking in is the point — a worship night at six and somebody arrives at ten
 * past is not an edge case, and they are standing in the room.
 *
 * An organiser's own cutoff beats both.
 *
 * Null when the instant it needs was never recorded, which reads as "not
 * closed": refusing a real registration because nothing was written down is
 * worse than taking a late one.
 */
export function registrationClosesAt(
  e: { endsAt?: string | null; startsAt?: string | null;
       registrationClosesAt?: string | null; isPaid?: boolean },
): number | null {
  const own = parseInstant(e.registrationClosesAt);
  if (own !== null) return own;
  return e.isPaid ? parseInstant(e.startsAt) : parseInstant(e.endsAt);
}

export function registrationClosed(
  e: Parameters<typeof registrationClosesAt>[0],
  now: number = Date.now(),
): boolean {
  const closes = registrationClosesAt(e);
  return closes !== null && closes < now;
}

function parseInstant(v?: string | null): number | null {
  if (!v) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
}

export function eventEndsAt(e: { endsAt?: string | null }): number | null {
  if (!e.endsAt) return null;
  const t = Date.parse(e.endsAt);
  return Number.isNaN(t) ? null : t;
}

/**
 * Whether the event is over.
 *
 * `status` has had a 'past' value since the first schema and NOTHING has ever
 * written it — not the app, not the server, not a migration. So the Past tab
 * was always empty and no event ever left the list; a date in November was
 * still being offered in January. It is worked out from the clock now instead
 * of waiting for something to come along and set a column.
 *
 * An event we cannot date is never treated as over. Hiding something because
 * its end time was never recorded would take real events off the list, which
 * is worse than leaving an old one on it.
 */
export function hasEnded(e: { endsAt?: string | null }, now: number = Date.now()): boolean {
  const end = eventEndsAt(e);
  return end !== null && end < now;
}
