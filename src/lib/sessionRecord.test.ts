import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordForSession, isAccountSwitch } from './sessionRecord.ts';
import type { SessionRecord } from './sessionRecord.ts';

const here = dirname(fileURLToPath(import.meta.url));
const NOW = () => '2026-12-11T00:00:00.000Z';
const take = (cur: SessionRecord, id: string, email?: string) =>
  recordForSession(cur, id, email, NOW);

/** A personal account, filled in, as it sits on the device after use. */
const PERSONAL: SessionRecord = {
  id: 'acct-annie',
  signedInAs: 'acct-annie',
  email: 'annie@example.com',
  firstName: 'Annie',
  lastName: 'Corporan',
  bio: 'Serving at Grace.',
  profilePhoto: 'file:///annie.jpg',
  coverPhoto: 'file:///annie-cover.jpg',
  location: 'Bronx, NY',
  accountType: 'personal',
};

test('signing in as a second account keeps none of the first one', () => {
  // The bug: a church posted under the previous account's photo, because
  // sign-in merged {id, email} over everything else.
  const out = take(PERSONAL, 'acct-church', 'church@example.com');
  assert.equal(out.id, 'acct-church');
  assert.equal(out.email, 'church@example.com');
  assert.equal(out.signedInAs, 'acct-church');
  for (const leaked of ['firstName', 'lastName', 'bio', 'profilePhoto',
                        'coverPhoto', 'location', 'accountType']) {
    assert.equal(out[leaked], undefined,
      leaked + " carried over from the previous account");
  }
  // And nothing else rides along either.
  assert.deepEqual(Object.keys(out).sort(),
    ['createdAt', 'email', 'id', 'signedInAs']);
});

test('a device that has never signed in keeps the profile typed into it', () => {
  // The other half. Before signing up, what is on the device is genuinely
  // this person's, and syncProfileAfterSignIn migrates it to the new row.
  // Wiping it here would throw away a bio, a photo and a life verse.
  const preSignup: SessionRecord = {
    id: 'local-minted-uuid',
    bio: 'New here.',
    profilePhoto: 'file:///me.jpg',
    firstName: 'Annie',
  };
  const out = take(preSignup, 'acct-new', 'annie@example.com');
  assert.equal(out.id, 'acct-new');
  assert.equal(out.signedInAs, 'acct-new');
  assert.equal(out.bio, 'New here.');
  assert.equal(out.profilePhoto, 'file:///me.jpg');
  assert.equal(out.firstName, 'Annie');
});

test('signing back in as the same account keeps everything', () => {
  const out = take(PERSONAL, 'acct-annie', 'annie@example.com');
  assert.equal(out.profilePhoto, 'file:///annie.jpg');
  assert.equal(out.bio, 'Serving at Grace.');
  assert.equal(out.signedInAs, 'acct-annie');
});

test('a sign-in with no email does not erase the one on record', () => {
  // A magic-link sign-in does not always carry it.
  const out = take(PERSONAL, 'acct-annie', undefined);
  assert.equal(out.email, 'annie@example.com');
});

test('a switch with no email leaves the field empty, not inherited', () => {
  const out = take(PERSONAL, 'acct-church', undefined);
  assert.equal(out.email, undefined, "the previous account's email carried over");
});

test('switching back and forth never reunites the two profiles', () => {
  // Annie -> church -> Annie. The church's turn must not pick anything up,
  // and coming back must not resurrect what the first switch dropped.
  const asChurch = take(PERSONAL, 'acct-church', 'church@example.com');
  assert.equal(asChurch.profilePhoto, undefined);
  const andBack = take(asChurch, 'acct-annie', 'annie@example.com');
  assert.equal(andBack.profilePhoto, undefined,
    "the first account's photo came back from somewhere");
  assert.equal(andBack.signedInAs, 'acct-annie');
});

test('a record signed out and in again starts clean', () => {
  // signOut sets { id: newId() } with no signedInAs, which reads as a device
  // that has never signed in -- correct, because there is nothing left on it.
  const afterSignOut: SessionRecord = { id: 'fresh-local-uuid' };
  const out = take(afterSignOut, 'acct-church', 'church@example.com');
  assert.equal(out.id, 'acct-church');
  assert.equal(out.profilePhoto, undefined);
  assert.equal(out.bio, undefined);
});

test('the switch test itself', () => {
  assert.equal(isAccountSwitch({ signedInAs: 'a' }, 'b'), true);
  assert.equal(isAccountSwitch({ signedInAs: 'a' }, 'a'), false);
  assert.equal(isAccountSwitch({}, 'a'), false, 'never signed in is not a switch');
  assert.equal(isAccountSwitch({ id: 'a' }, 'b'), false,
    'id alone must not decide it: a locally minted id looks like a server one');
});

test('the input is never mutated', () => {
  const before = JSON.stringify(PERSONAL);
  take(PERSONAL, 'acct-church', 'church@example.com');
  assert.equal(JSON.stringify(PERSONAL), before);
});

// ---- the wiring -------------------------------------------------------

test('every sign-in path takes up the account rather than merging into it', () => {
  for (const [file, where] of [
    [join('..', '..', 'app', 'login.tsx'), 'login'],
    [join('authLinking.ts'), 'the magic-link handler'],
    [join('..', '..', 'app', 'signup.tsx'), 'signup'],
  ] as const) {
    const src = readFileSync(join(here, file), 'utf8');
    assert.match(src, /beginSession\(/, where + ' does not call beginSession');
    assert.doesNotMatch(src, /setUser\(\{ id: u\.id/,
      where + ' merges an account id over the previous record again');
  }
});

test('signing out forgets which account it was', () => {
  // Left behind, signedInAs would make the next sign-in as that same account
  // look like a continuation and resurrect a profile that is no longer there.
  const src = readFileSync(join(here, 'userStore.ts'), 'utf8');
  const fn = src.slice(src.indexOf('export async function signOut'));
  const body = fn.slice(0, fn.indexOf('\n}'));
  assert.match(body, /user = \{ id: newId\(\) \}/,
    'signOut no longer replaces the record outright');
  assert.doesNotMatch(body, /signedInAs:/, 'signOut keeps signedInAs');
});

test('a post draws its author from the directory, not from its snapshot', () => {
  // authorPhoto is frozen at the moment the post was written, and was wrong
  // on everything written while sign-in was merging. The directory is keyed
  // on the author and refreshed whenever they publish, which is how
  // CommentAvatar and NotifActor have always done it.
  const src = readFileSync(join(here, '..', 'components', 'PostCard.tsx'), 'utf8');
  assert.match(src, /function AuthorAvatar\(/, 'there is no shared avatar rule');
  assert.match(src, /const profile = useProfile\(authorId, name\);/,
    'the avatar does not look the author up');
  assert.match(src, /const photo = profile \? profile\.photo : snapshot;/,
    'the snapshot can still win over the directory');
  // Both the author and the quoted author of a reshare.
  assert.equal((src.match(/<AuthorAvatar/g) || []).length, 2,
    'the post and the reshare do not both use it');
  // And no raw snapshot renders left behind.
  assert.doesNotMatch(src, /source=\{\{uri:post\.authorPhoto\}\}/,
    'the post still renders its snapshot directly');
  assert.doesNotMatch(src, /source=\{\{uri:post\.repostOf\.authorPhoto\}\}/,
    'the reshare still renders its snapshot directly');
});

test('a reshare carries the original author id so it can be looked up', () => {
  const src = readFileSync(join(here, 'postsStore.ts'), 'utf8');
  const type = src.slice(src.indexOf('  repostOf?: {'));
  assert.match(type.slice(0, type.indexOf('\n  }')), /authorId\?: string;/,
    'repostOf cannot carry an author id');
  assert.match(src, /authorId: original\.authorId,/,
    'reposting does not copy the original author id across');
});

test('no photo anywhere means initials, never a stand-in image', () => {
  const src = readFileSync(join(here, '..', 'components', 'PostCard.tsx'), 'utf8');
  const fn = src.slice(src.indexOf('function AuthorAvatar('));
  const body = fn.slice(0, fn.indexOf('\n}\n'));
  assert.match(body, /if \(photo\) \{/, 'the photo case is not guarded');
  assert.match(body, /\{letters\}/, 'there is no initials fallback');
  // A default avatar asset here is exactly the "shared default image" that
  // would look like somebody else's picture.
  assert.doesNotMatch(body, /require\(|placeholder|default-avatar/,
    'a stand-in image crept into the fallback');
});
