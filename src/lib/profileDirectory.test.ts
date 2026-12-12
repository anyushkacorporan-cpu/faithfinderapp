import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  rowToSnapshot, nameFor, initialsFor, PROFILE_COLUMNS,
} from './profileDirectory.ts';

const here = dirname(fileURLToPath(import.meta.url));

test("a personal profile arrives with its cover photo and bio", () => {
  // The whole of the bug: this data was on the server all along and nothing
  // ever asked for it, so another account's profile showed a name and
  // initials and nothing else.
  const snap = rowToSnapshot({
    id: 'u-1',
    account_type: 'personal',
    first_name: 'Annie',
    last_name: 'Corporan',
    bio: 'Serving at Grace.',
    location: 'Bronx, NY',
    profile_photo: 'https://img/p.jpg',
    cover_photo: 'https://img/c.jpg',
    show_location: true,
  });
  assert.ok(snap);
  assert.equal(snap!.name, 'Annie Corporan');
  assert.equal(snap!.accountType, 'personal');
  assert.equal(snap!.bio, 'Serving at Grace.');
  assert.equal(snap!.photo, 'https://img/p.jpg');
  assert.equal(snap!.cover, 'https://img/c.jpg');
  assert.equal(snap!.city, 'Bronx');
  assert.equal(snap!.state, 'NY');
  assert.equal(snap!.initials, 'AC');
});

test('a church profile goes by its church name', () => {
  const snap = rowToSnapshot({
    id: 'ch-1',
    account_type: 'church',
    church_name: 'Grace Community Church',
    first_name: 'Sam',
    last_name: 'Torres',
    bio: 'All welcome.',
  });
  assert.equal(snap!.name, 'Grace Community Church');
  assert.equal(snap!.accountType, 'church');
  assert.equal(snap!.initials, 'GC');
});

test('Show Location off publishes an empty city, not a missing one', () => {
  // publishProfile merges and skips undefined, so omitting the city would
  // leave a city published before the switch was turned off still showing.
  const snap = rowToSnapshot({
    id: 'u-1', first_name: 'Annie', location: 'Bronx, NY', show_location: false,
  });
  assert.equal(snap!.city, '', 'the city would survive being turned off');
  assert.equal(snap!.state, '');
});

test('a location with no state does not invent one', () => {
  const snap = rowToSnapshot({ id: 'u-1', first_name: 'Annie', location: 'Bronx' });
  assert.equal(snap!.city, 'Bronx');
  assert.equal(snap!.state, undefined);
});

test('absent show_location is treated as on, matching the column default', () => {
  const snap = rowToSnapshot({ id: 'u-1', first_name: 'Annie', location: 'Bronx, NY' });
  assert.equal(snap!.city, 'Bronx');
});

test('empty strings from the server become absent, not empty values', () => {
  const snap = rowToSnapshot({
    id: 'u-1', first_name: 'Annie', bio: '', profile_photo: '', cover_photo: '',
  });
  assert.equal(snap!.bio, undefined);
  assert.equal(snap!.photo, undefined, 'an empty photo would render as a broken image');
  assert.equal(snap!.cover, undefined);
});

test('colour and connection count are left alone, not blanked', () => {
  // Neither is a column on the server. publishProfile merges, so omitting
  // them keeps what the device knew; supplying undefined would too, but
  // supplying null or '' would wipe an avatar colour.
  const snap = rowToSnapshot({ id: 'u-1', first_name: 'Annie' })!;
  assert.ok(!('color' in snap) || snap.color === undefined,
    'a colour the device already had would be overwritten');
  assert.ok(!('connectionCount' in snap) || snap.connectionCount === undefined);
});

test('a row with nothing to identify it is refused', () => {
  assert.equal(rowToSnapshot(null), null);
  assert.equal(rowToSnapshot(undefined), null);
  assert.equal(rowToSnapshot({}), null, 'a row with no id was accepted');
  assert.equal(rowToSnapshot({ id: 'u-1' }), null, 'a nameless entry was accepted');
  assert.equal(rowToSnapshot({ id: 'u-1', first_name: '  ' }), null);
  // A church with no church name set yet is nameless too.
  assert.equal(rowToSnapshot({ id: 'ch-1', account_type: 'church' }), null);
});

test('one-word and long names give sensible initials', () => {
  assert.equal(initialsFor('Annie'), 'A');
  assert.equal(initialsFor('Grace Community Church'), 'GC');
  assert.equal(initialsFor('  annie   corporan  '), 'AC');
  assert.equal(initialsFor(''), '');
});

test('nameFor does not fall back across account types', () => {
  // A church row's first_name is whoever registered it, not the account's
  // name, so it must not leak out as one.
  assert.equal(nameFor({ account_type: 'church', first_name: 'Sam', church_name: '' }), '');
  assert.equal(nameFor({ account_type: 'personal', church_name: 'Grace' }), '');
});

test('the select asks for every column the mapping reads', () => {
  const cols = PROFILE_COLUMNS.split(',');
  for (const needed of ['id', 'account_type', 'first_name', 'last_name',
                        'church_name', 'bio', 'location', 'profile_photo',
                        'cover_photo', 'show_location']) {
    assert.ok(cols.includes(needed), 'the select is missing ' + needed);
  }
});

// ---- the wiring -------------------------------------------------------

test('opening somebody else fetches their profile', () => {
  const src = readFileSync(join(here, '..', '..', 'app', 'user-profile.tsx'), 'utf8');
  assert.match(src, /void fetchProfileIntoDirectory\(params\.authorId\)/,
    'the screen never asks the server who this is');
  // Not for yourself: your own profile reads live from userStore, and this
  // screen redirects to /profile anyway.
  assert.match(src, /if \(isSelf\) return;/, 'it fetches your own profile too');
});

test('privacy is left to the policy, not re-implemented in the client', () => {
  // profiles_select in 03_profiles.sql is `public_profile or auth.uid() = id`,
  // so a private profile returns no row. A check here would mean the API had
  // already handed the row over, which is the weaker place to enforce it.
  const sync = readFileSync(join(here, 'profileSync.ts'), 'utf8');
  const fn = sync.slice(sync.indexOf('export async function fetchProfileIntoDirectory'));
  const body = fn.slice(0, fn.indexOf('\n}'));
  assert.doesNotMatch(body, /public_profile/,
    'the client is second-guessing the privacy policy');
  // maybeSingle: a private profile and a deleted account are both "no row",
  // and single() would make each of them an error.
  assert.match(body, /\.maybeSingle\(\)/, 'a missing row would be logged as an error');
  assert.match(body, /if \(error \|\| !data\) return;/, 'a missing row is not handled');

  const sql = readFileSync(join(here, '..', '..', 'supabase', '03_profiles.sql'), 'utf8');
  assert.match(sql, /for select using \(public_profile or auth\.uid\(\) = id\)/,
    'the policy this relies on has changed');
});

test('the directory is still what the profile screen reads', () => {
  const src = readFileSync(join(here, '..', '..', 'app', 'user-profile.tsx'), 'utf8');
  // The fetch publishes into the directory; the screen must be reading it
  // reactively or the fetch lands after render and shows nothing.
  assert.match(src, /const snapshot = useProfile\(params\.authorId, displayName\);/,
    'the screen does not subscribe to the directory');
  for (const field of ['cover', 'photo', 'bio']) {
    assert.ok(new RegExp(field + ':\\s+isSelf \\?').test(src),
      field + ' is no longer drawn from the snapshot');
  }
});
