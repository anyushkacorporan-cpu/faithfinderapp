/**
 * What a suspended account is told, and when.
 *
 * The database stops the write (60_suspension.sql). This is only about
 * saying why: without it the Post button would simply fail, which reads as
 * a broken app and arrives as a support email rather than as a lesson.
 *
 * Kept pure and separate from the fetch so the wording can be tested. The
 * words matter more than the mechanism here — this is the only thing most
 * suspended people will ever read about it.
 */

export type Suspension = {
  /** ISO timestamp, or null for a ban that never ends. */
  until: string | null;
  reason: string;
};

/** A date far enough out that it is a ban rather than a long suspension. */
const FOREVER_AFTER = Date.UTC(9000, 0, 1);

export function isPermanent(s: Suspension): boolean {
  if (!s.until) return true;
  const at = Date.parse(s.until);
  // 'infinity' comes back from Postgres as the string "infinity", which
  // Date.parse cannot read. An unreadable end date is not an excuse to let
  // somebody post: it is the ban.
  return !Number.isFinite(at) || at >= FOREVER_AFTER;
}

/**
 * Is this suspension still running?
 *
 * A suspension lifts itself when its date passes, so a stale copy held on
 * the phone must not keep somebody locked out after it has expired.
 */
export function isActive(s: Suspension | null, now: number = Date.now()): boolean {
  if (!s) return false;
  if (isPermanent(s)) return true;
  const at = Date.parse(s.until as string);
  return Number.isFinite(at) && at > now;
}

/**
 * Everything a suspended person reads, through the app's own translator.
 *
 * Passed in rather than imported, because useTranslation is a hook and this
 * module has to stay callable from a test. The default is identity, so the
 * tests read the English and the app reads whatever tx() gives it.
 */
export type Tx = (english: string) => string;
const asIs: Tx = (e) => e;

/** "3 January", in the reader's own locale. */
function dayText(iso: string): string {
  const at = new Date(iso);
  if (isNaN(at.getTime())) return '';
  return at.toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
}

/** The heading. Short, because it sits above the reason. */
export function title(s: Suspension, tx: Tx = asIs): string {
  return tx('Your account is suspended');
}

/**
 * The sentence under it.
 *
 * It says three things, in this order: what you cannot do, until when, and
 * that you can still read. The last one matters — somebody who thinks their
 * account is gone behaves very differently from somebody who knows it is
 * paused.
 */
export function detail(s: Suspension, tx: Tx = asIs): string {
  const can = tx('You can still sign in and read, and your tickets are safe.');
  if (isPermanent(s)) {
    return tx('You cannot post, comment or join events.') + ' ' + can + ' '
      + tx('If you think this is a mistake, reply to any FourCircle email and a person will read it.');
  }
  const when = dayText(s.until as string);
  // Split so the date can sit where the sentence wants it in each language,
  // rather than being glued to the end of an English clause.
  return (when
    ? tx('You cannot post, comment or join events until') + ' ' + when + '.'
    : tx('You cannot post, comment or join events.')) + ' ' + can;
}

/** What to say when they try to do the thing they cannot do. */
export function blockedToast(s: Suspension, tx: Tx = asIs): { title: string; body: string } {
  const when = isPermanent(s) ? '' : dayText(s.until as string);
  return {
    title: tx('Your account is suspended'),
    body: when ? tx('You can post again after') + ' ' + when + '.'
               : tx('You cannot post while your account is suspended.'),
  };
}

/** The row my_suspension() returns → the shape above, or null. */
export function fromRow(row: unknown): Suspension | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const until = r.until == null ? null : String(r.until);
  const reason = String(r.reason ?? '').trim();
  // A row at all means suspended: my_suspension() already filters to
  // suspensions that are still running, so an empty reason is a reason
  // somebody forgot to write, not an absence of suspension.
  const s: Suspension = { until: until === 'infinity' ? null : until, reason };
  return isActive(s) ? s : null;
}
