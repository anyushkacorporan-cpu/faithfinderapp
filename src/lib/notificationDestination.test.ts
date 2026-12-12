import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { notificationDestination } from './notificationDestination.ts';
import type { DestinationRow } from './notificationDestination.ts';

const here = dirname(fileURLToPath(import.meta.url));

/** Every type the store declares, so none can be added without a decision. */
const ALL_TYPES = [
  'like', 'church_post', 'event', 'event_cancelled', 'comment', 'share',
  'invite', 'verification', 'announcement', 'follow',
];

test('the list of types here is still the list the store declares', () => {
  // If somebody adds a type, this fails and they have to say where it leads
  // rather than letting it fall through to the feed unnoticed -- which is
  // exactly how follow went wrong.
  const store = readFileSync(join(here, 'notificationsStore.ts'), 'utf8');
  const line = store.split('\n').find(l => l.includes("type: 'like'"));
  assert.ok(line, 'the type union moved');
  const declared = (line!.match(/'[a-z_]+'/g) || []).map(s => s.slice(1, -1));
  assert.deepEqual(declared.sort(), [...ALL_TYPES].sort());
});

test('a follow opens the follower, not the feed', () => {
  // The bug. No post and no event, so it fell through to Community and
  // "Sam Torres started following you" dropped you into the feed.
  const d = notificationDestination({
    type: 'follow', actor_id: 'u-77', actor_name: 'Sam Torres',
  });
  assert.equal(d.navigateTo, '/user-profile');
  assert.deepEqual(d.navigateParams, { authorId: 'u-77', name: 'Sam Torres' });
});

test('a like, comment, reply or reshare opens the post it is about', () => {
  for (const type of ['like', 'comment', 'share', 'church_post', 'reply']) {
    const d = notificationDestination({
      type, post_id: 'p-1', actor_id: 'u-9', actor_name: 'Ana',
    });
    assert.equal(d.navigateTo, '/comments', type + ' does not open the post');
    assert.deepEqual(d.navigateParams, { postId: 'p-1' });
  }
});

test('a comment opens the thread even though it also has a comment id', () => {
  // comment_id is on the row and must not send it somewhere of its own:
  // a comment lives on its post's thread.
  const d = notificationDestination({
    type: 'comment', post_id: 'p-2', comment_id: 'c-5', actor_name: 'Ana',
  });
  assert.equal(d.navigateTo, '/comments');
  assert.deepEqual(d.navigateParams, { postId: 'p-2' });
});

test('an event, cancellation or invitation opens the event', () => {
  for (const type of ['event', 'event_cancelled', 'invite']) {
    const d = notificationDestination({
      type, event_id: 'e-3', actor_name: 'Grace Community Church',
    });
    assert.equal(d.navigateTo, '/event-detail', type + ' does not open the event');
    assert.deepEqual(d.navigateParams, { id: 'e-3' });
  }
});

test('the event wins over the post when a row somehow carries both', () => {
  // An invitation to an event discussed in a post. The event is the thing
  // being invited to, so it is the thing to open.
  const d = notificationDestination({ type: 'invite', event_id: 'e-1', post_id: 'p-1' });
  assert.equal(d.navigateTo, '/event-detail');
});

test('a verification answer opens your own profile', () => {
  const d = notificationDestination({ type: 'verification' });
  assert.equal(d.navigateTo, '/(tabs)/profile');
  assert.equal(d.navigateParams, undefined);
});

test('an announcement with no post still opens the church that made it', () => {
  const d = notificationDestination({
    type: 'announcement', actor_id: 'ch-4', actor_name: 'Grace Community Church',
  });
  assert.equal(d.navigateTo, '/user-profile');
  assert.deepEqual(d.navigateParams, { authorId: 'ch-4', name: 'Grace Community Church' });
});

test('an actor with a name but no id is still reachable', () => {
  // Older rows, and anything written before actor_id existed. The profile
  // screen matches on name when it has nothing better.
  const d = notificationDestination({ type: 'follow', actor_name: 'Grace Community Church' });
  assert.deepEqual(d.navigateParams, { name: 'Grace Community Church' });
});

test('an actor with an id but no name is still reachable', () => {
  const d = notificationDestination({ type: 'follow', actor_id: 'u-5' });
  assert.deepEqual(d.navigateParams, { authorId: 'u-5' });
});

test('empty strings are not passed on as parameters', () => {
  // A blank authorId on the route reads as "this is who it is" and matches
  // nothing; absent reads as "fall back to the name", which is right.
  const d = notificationDestination({
    type: 'follow', actor_id: '', actor_name: 'Ana',
  });
  assert.deepEqual(d.navigateParams, { name: 'Ana' });
});

test('nothing to open lands on the feed rather than nowhere', () => {
  const d = notificationDestination({ type: 'announcement' });
  assert.equal(d.navigateTo, '/(tabs)/community');
});

test('every declared type leads somewhere, and never to the bare feed', () => {
  // The feed is the giving-up answer. With the fields a type actually
  // arrives with, no type should ever need it.
  const rowFor = (type: string): DestinationRow => {
    if (['event', 'event_cancelled', 'invite'].includes(type)) {
      return { type, event_id: 'e-1', actor_name: 'A Church' };
    }
    if (['like', 'comment', 'share', 'church_post'].includes(type)) {
      return { type, post_id: 'p-1', actor_name: 'Ana' };
    }
    if (type === 'verification') return { type };
    return { type, actor_id: 'u-1', actor_name: 'Ana' };
  };
  for (const type of ALL_TYPES) {
    const d = notificationDestination(rowFor(type));
    assert.notEqual(d.navigateTo, '/(tabs)/community',
      type + ' still falls through to the feed');
    assert.ok(d.navigateTo.startsWith('/'), type + ' has no route');
  }
});

// ---- the screens a route can land on ---------------------------------

test('a deleted post opens a notice with a way out, not a blank screen', () => {
  // `if (!post) return null` renders literally nothing: no header, no back
  // button, so the only way out was the system swipe.
  const src = readFileSync(join(here, '..', '..', 'app', 'comments.tsx'), 'utf8');
  assert.doesNotMatch(src, /if \(!post\) return null;/,
    'a deleted post renders a blank screen again');
  assert.match(src, /if \(!post\) return <GoneNotice message=\{t\('postGone'\)\}/,
    'a deleted post does not show the notice');
});

test('a deleted event opens the same notice', () => {
  const src = readFileSync(join(here, '..', '..', 'app', 'event-detail.tsx'), 'utf8');
  assert.match(src, /if \(eventGone\) \{/, 'a deleted event shows no notice');
  // And it must not fire while the store is merely still loading, or a live
  // event opened from a notification would claim to be deleted.
  assert.match(src, /!fullEvent && allEvents\.length > 0 && !params\.title/,
    'the deleted test would also catch an event that has not loaded yet');
  assert.match(src, /const allEvents = useEvents\(\);/,
    'the screen does not subscribe, so a late-arriving event never appears');
});

test('the notice has a back button, so Notifications is one tap away', () => {
  const src = readFileSync(
    join(here, '..', 'components', 'GoneNotice.tsx'), 'utf8');
  assert.equal((src.match(/router\.back\(\)/g) || []).length, 2,
    'the notice has no way back, or has lost one of its two');
});

test("the notification's avatar opens the person it is from", () => {
  const src = readFileSync(join(here, '..', '..', 'app', 'notifications.tsx'), 'utf8');
  assert.match(src, /function openActor\(notif: any\)/, 'there is no actor handler');
  assert.match(src, /<NotifActor n=\{n\} onPress=\{\(\) => openActor\(n\)\}/,
    'the avatar is not wired to it');
  assert.match(src, /pathname: '\/user-profile'/, 'the avatar does not open a profile');
  // Dealing with it either way round marks it read.
  const fn = src.slice(src.indexOf('function openActor'));
  assert.match(fn.slice(0, fn.indexOf('\n  }')), /markRead\(notif\.id\)/,
    'opening the person does not mark the notification read');
});
