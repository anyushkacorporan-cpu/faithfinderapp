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
  assert.match(src, /await fetchProfileIntoDirectory\(params\.authorId\);/,
    'the screen never asks the server who this is');
  // Awaited now, not fired and forgotten: the screen holds until the
  // answer lands rather than drawing a guess and correcting it.
  // Not for yourself: your own profile reads live from userStore, and this
  // screen redirects to /profile anyway.
  assert.match(src, /if \(isSelf\) \{ setResolved\(true\); return; \}/,
    'it fetches your own profile too');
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

// ---- one layout per kind of account ----------------------------------

test('a claimed church listing rides along on the snapshot', () => {
  const snap = rowToSnapshot({
    id: 'ch-1', account_type: 'church', church_name: 'Grace Community Church',
    claimed_church_id: '0000-aaaa',
  });
  assert.equal(snap!.claimedChurchId, '0000-aaaa');
  assert.ok(PROFILE_COLUMNS.split(',').includes('claimed_church_id'),
    'the select does not ask for it');
});

test('an unclaimed church, and a person, carry no listing', () => {
  assert.equal(rowToSnapshot({
    id: 'ch-2', account_type: 'church', church_name: 'New Church',
  })!.claimedChurchId, undefined);
  assert.equal(rowToSnapshot({
    id: 'u-1', first_name: 'Annie',
  })!.claimedChurchId, undefined);
});

test('a newly learned claim is not skipped as "nothing changed"', () => {
  // publishProfile compares before writing. A field missing from that
  // comparison would make the claim land in nothing.
  const src = readFileSync(join(here, 'profilesStore.ts'), 'utf8');
  const fn = src.slice(src.indexOf('function sameProfile'));
  assert.match(fn.slice(0, fn.indexOf('\n}')), /'claimedChurchId'/,
    'sameProfile ignores claimedChurchId, so a claim would never be stored');
});

test('the account type is decided by the account, not by the route', () => {
  // It was params.type, and five call sites computed it five different
  // ways: post.authorType ('personal'), 'church':'user', a connection's
  // stored type, CommentAvatar's own, and ActivityList's nothing at all.
  const src = readFileSync(join(here, '..', '..', 'app', 'user-profile.tsx'), 'utf8');
  assert.match(src, /const isChurch = snapshot \? snapshot\.accountType === 'church' : params\.type === 'church';/,
    'the layout is chosen from the route parameter again');
  // And it must be resolved before isChurch reads it.
  assert.ok(src.indexOf('const snapshot = useProfile(') < src.indexOf('const isChurch ='),
    'isChurch reads the snapshot before it exists');
});

test('a church account is sent to the church page from wherever it opens', () => {
  const src = readFileSync(join(here, '..', '..', 'app', 'user-profile.tsx'), 'utf8');
  assert.match(src, /pathname: '\/church-detail'/, 'a church is still drawn as a person');
  assert.match(src, /params: \{ id: churchPageId, name: snapshot\?\.name \|\| displayName \},/,
    'the church page is not given an id and a name');
  // replace, so Back goes where you came from and not through this screen.
  assert.match(src, /router\.replace\(\{\s*pathname: '\/church-detail'/,
    'the redirect is pushed, so Back lands on this screen');
  // A church with no id at all -- opened from an old post carrying only a
  // name -- has nothing to open, so it stays put. Having no claimed
  // listing is no longer one of those cases: see the test below.
  assert.match(src, /if \(isSelf \|\| !isChurch \|\| !churchPageId\) return;/,
    'a church with no id at all would be sent to a page that cannot load');
});

test('every profile link carries the id the lookup needs', () => {
  // ActivityList sent only a name, so the fetch could not run: a church
  // opened from there was drawn as a person and showed nothing.
  for (const f of [
    join('..', 'components', 'ActivityList.tsx'),
    join('..', '..', 'app', 'connections.tsx'),
    join('..', '..', 'app', '(tabs)', 'community.tsx'),
  ]) {
    const src = readFileSync(join(here, f), 'utf8');
    const at = src.indexOf("'/user-profile'");
    assert.ok(at > 0, f + ' no longer links to a profile');
    // Within the params of that first link.
    const near = src.slice(at, at + 420);
    assert.match(near, /authorId/, f + ' links to a profile without an id');
  }
});

// ---- the flash, and churches with no directory listing ----------------

const userProfile = () =>
  readFileSync(join(here, '..', '..', 'app', 'user-profile.tsx'), 'utf8');

test('a church opens the church page whether or not it claimed a listing', () => {
  // "Is a church" and "has an OSM row behind it" are different questions,
  // and only the first decides the layout. Living Church went through
  // register-church, which calls submitVerification() with no argument, so
  // it has no claimed_church_id -- and was left on the person layout for
  // it, with its own name, a pending verification and a public profile.
  const src = userProfile();
  assert.doesNotMatch(src, /if \(isSelf \|\| !isChurch \|\| !claimedChurchId\) return;/,
    'an unlinked church is refused the church layout again');
  assert.match(src, /if \(isSelf \|\| !isChurch \|\| !churchPageId\) return;/,
    'the redirect no longer guards on having somewhere to go');
  // A claimed listing still wins, so saving the church from here and from
  // the Churches tab mean the same thing.
  assert.match(src,
    /const churchPageId = claimedChurchId \? 'db_' \+ claimedChurchId : \(params\.authorId \|\| ''\);/,
    'the claimed listing no longer takes precedence over the account id');
});

test('an unlinked church still finds its posts, by name', () => {
  // The only thing the directory id was carrying for the posts list.
  const detail = readFileSync(join(here, '..', '..', 'app', 'church-detail.tsx'), 'utf8');
  assert.match(detail, /postsForChurch\(placeId \|\| params\.id, church\.name\)/,
    'church-detail no longer looks posts up by name');
  const store = readFileSync(join(here, 'postsStore.ts'), 'utf8');
  assert.match(store, /p\.churchName === churchName \|\| p\.authorName === churchName/,
    'postsForChurch no longer matches on the author name');
});

test('the person layout is not drawn before the account type is known', () => {
  // The flash: the screen drew from the route, the fetch landed, and it
  // corrected itself. Either the answer is still coming, or it is in and
  // says church -- in which case a redirect is already on its way and the
  // person layout would show for exactly one frame on the way past.
  const src = userProfile();
  assert.match(src, /const redirectPending = isChurch && !!churchPageId;/,
    'nothing holds the screen while a redirect is pending');
  assert.match(src, /if \(redirectPending \|\| \(!resolved && !snapshot && !!params\.authorId\)\)/,
    'the hold does not cover both the pending fetch and the pending redirect');
  assert.match(src, /<ActivityIndicator/, 'there is nothing to show while holding');
  // A profile already in the directory must not wait at all.
  assert.ok(src.includes('!resolved && !snapshot'),
    'a cached profile would be made to wait for a fetch it does not need');
});

test('resolving is set on every path, so the hold always ends', () => {
  const src = userProfile();
  const fn = src.slice(src.indexOf('const [resolved, setResolved]'));
  const body = fn.slice(0, fn.indexOf('}, [params.authorId, isSelf]);'));
  assert.match(body, /if \(isSelf\) \{ setResolved\(true\); return; \}/,
    'your own profile would hold forever');
  assert.match(body, /if \(!params\.authorId\) \{ setResolved\(true\); return; \}/,
    'a post carrying only a name would hold forever');
  assert.match(body, /if \(alive\) setResolved\(true\);/,
    'the fetch does not end the hold');
  // Unmounting mid-fetch must not set state on a dead component.
  assert.match(body, /let alive = true;/, 'no guard against unmounting mid-fetch');
  assert.match(body, /return \(\) => \{ alive = false; \};/, 'the guard is never cleared');
});
