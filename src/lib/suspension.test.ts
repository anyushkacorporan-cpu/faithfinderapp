import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPermanent, isActive, title, detail, blockedToast, fromRow,
} from './suspension.ts';
import type { Suspension } from './suspension.ts';

const inAWeek = new Date(Date.now() + 7 * 86400_000).toISOString();
const lastWeek = new Date(Date.now() - 7 * 86400_000).toISOString();

const temporary: Suspension = { until: inAWeek, reason: 'Spam' };
const permanent: Suspension = { until: null, reason: 'Repeated spam' };

test("a suspension with an end date is not a ban", () => {
  assert.equal(isPermanent(temporary), false);
  assert.equal(isPermanent(permanent), true);
});

test("an end date nobody can read counts as a ban", () => {
  // Postgres sends 'infinity' as that literal string, which Date.parse
  // cannot read. An unreadable date is not grounds for letting somebody
  // post: failing open here would quietly undo every ban.
  assert.equal(isPermanent({ until: 'infinity', reason: 'x' }), true);
  assert.equal(isPermanent({ until: 'not a date', reason: 'x' }), true);
});

test("a suspension lifts itself when its date passes", () => {
  // The database stops applying it the moment it expires. A copy held on
  // the phone must do the same, or somebody stays locked out of an app
  // that would now let them post.
  assert.equal(isActive(temporary), true);
  assert.equal(isActive({ until: lastWeek, reason: 'Spam' }), false);
  assert.equal(isActive(null), false);
});

test("a ban does not expire", () => {
  assert.equal(isActive(permanent), true);
  const inAThousandYears = Date.now() + 1000 * 365 * 86400_000;
  assert.equal(isActive(permanent, inAThousandYears), true);
});

test("the message says what you cannot do, until when, and what you still can", () => {
  const d = detail(temporary);
  assert.match(d, /cannot post/);
  // The order is the reader's own locale -- "20 December" or "December 20"
  // depending on where they are -- which is the point of toLocaleDateString.
  // The test cares that a day and a month are there, not which comes first.
  assert.match(d, /until (\d{1,2} \w+|\w+ \d{1,2})/);
  // The part people most need: an account that is paused is not an account
  // that is gone, and somebody who thinks it is gone behaves differently.
  assert.match(d, /can still sign in and read/);
  assert.match(d, /tickets are safe/);
});

test("a ban says there is no date, and how to argue with it", () => {
  const d = detail(permanent);
  assert.ok(!/until/.test(d), d);
  assert.match(d, /reply to any FourCircle email/);
  assert.match(d, /can still sign in and read/);
});

test("the heading never gives a number away", () => {
  for (const s of [temporary, permanent]) {
    assert.ok(title(s).length < 40);
    assert.ok(!/\d/.test(title(s)));
  }
});

test("the toast names the date you can post again", () => {
  assert.match(blockedToast(temporary).body,
    /You can post again after (\d{1,2} \w+|\w+ \d{1,2})/);
  assert.ok(!/after/.test(blockedToast(permanent).body));
});

test("a row from the database becomes a suspension", () => {
  const s = fromRow({ until: inAWeek, reason: 'Spam', since: lastWeek });
  assert.ok(s);
  assert.equal(s!.reason, 'Spam');
  assert.equal(isPermanent(s!), false);
});

test("'infinity' from Postgres becomes a ban", () => {
  const s = fromRow({ until: 'infinity', reason: 'Repeated spam' });
  assert.ok(s);
  assert.equal(s!.until, null);
  assert.equal(isPermanent(s!), true);
});

test("no row means not suspended", () => {
  assert.equal(fromRow(null), null);
  assert.equal(fromRow(undefined), null);
});

test("a row whose date has passed is not a suspension", () => {
  assert.equal(fromRow({ until: lastWeek, reason: 'Spam' }), null);
});

test("a suspension with no reason written is still a suspension", () => {
  // my_suspension() only returns rows that are still running, so a blank
  // reason is somebody who forgot to write one, not an absence of one.
  // Treating it as "not suspended" would be a way out of every suspension
  // where the reason went missing.
  const s = fromRow({ until: inAWeek, reason: '' });
  assert.ok(s, 'an empty reason must not read as not suspended');
  assert.equal(s!.reason, '');
});
