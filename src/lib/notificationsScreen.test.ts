import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const screen = () =>
  readFileSync(join(here, '..', '..', 'app', 'notifications.tsx'), 'utf8');

/** One entry of the screen's StyleSheet, by name. */
function style(name: string): string {
  const src = screen();
  const at = src.indexOf('  ' + name + ':{');
  assert.ok(at > 0, 'no style called ' + name);
  // Up to the line that closes this entry: a brace and a comma at the end.
  const rest = src.slice(at);
  const end = rest.indexOf('},\n');
  assert.ok(end > 0, name + ' is not terminated');
  return rest.slice(0, end + 1);
}

test('a notification row is opaque, so the delete action stays behind it', () => {
  // The whole of the always-visible-Delete bug. ReanimatedSwipeable lays its
  // action container out with StyleSheet.absoluteFill, so the red button
  // sits BEHIND the row and is hidden only because the row covers it. The
  // row set no background colour at all, so it was a window onto the button
  // and "49 minutes ago" was printed on top of the word Delete.
  assert.match(style('notifRow'), /backgroundColor:c\.card/,
    'the row is transparent again, so the delete button shows through it');
});

test('the unread tint covers the delete action too', () => {
  // An unread row overrides the background outright rather than layering, so
  // a translucent tint here is the same window by another route. 4% of
  // anything will not hide a red button.
  const unread = style('notifRowUnread');
  assert.doesNotMatch(unread, /rgba|rgb\(|transparent/,
    'the unread tint is translucent again');
  assert.match(unread, /backgroundColor:c\.isDark\?'#\w{6}':'#\w{6}'/,
    'the unread tint is not an opaque colour per theme');
});

test('the relative time can never be squeezed out by the type label', () => {
  // The bottom row is space-between with the type pill beside the time, and
  // the Spanish labels run long. The time is the half somebody reads.
  assert.match(style('notifTime'), /flexShrink:0/,
    'the time is allowed to shrink');
  assert.match(style('typePill'), /flexShrink:1/,
    'the type pill will not give way, so it pushes the time instead');
  assert.match(screen(), /typePillTxt[^\n]*numberOfLines=\{1\}/,
    'a long type label wraps instead of ellipsising');
});

test('carrying the swipe on past the button deletes the notification', () => {
  const src = screen();
  assert.match(src, /const FULL_SWIPE =/, 'there is no full-swipe threshold');
  assert.match(src, /useAnimatedReaction/, 'nothing watches the drag distance');
  assert.match(src, /v < -FULL_SWIPE/,
    'the full swipe is not measured against the threshold');
  // The reaction fires every frame of the drag; without the latch it would
  // call delete dozens of times.
  assert.match(src, /if \(!fired\.value && v < -FULL_SWIPE\)/,
    'the full-swipe delete is not fired once only');
  // And the button itself still works on its own.
  assert.match(src, /onPress=\{onDelete\}/, 'the delete button does nothing');
});

test('the delete action is still only rendered as a swipe action', () => {
  // It must not creep back into the row itself, which is where it would be
  // permanently visible no matter what the background is.
  const src = screen();
  const rowAt = src.indexOf('<TouchableOpacity style={[s.notifRow');
  const rowEnd = src.indexOf('</TouchableOpacity>', rowAt);
  assert.ok(rowAt > 0 && rowEnd > rowAt, 'the notification row moved');
  const row = src.slice(rowAt, rowEnd);
  assert.doesNotMatch(row, /deleteAction|trash-outline/,
    'the delete button is inside the row again');
  assert.match(src, /renderRightActions=\{\(_progress, translation\)/,
    'delete is no longer a swipe action');
});

/** #rrggbb -> [r,g,b]. */
function rgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  assert.ok(m, 'not a hex colour: ' + hex);
  return [parseInt(m![1], 16), parseInt(m![2], 16), parseInt(m![3], 16)];
}

/** The theme's own `card` value for each theme, read from theme.ts. */
function cardColours(): { light: string; dark: string } {
  const src = readFileSync(join(here, 'theme.ts'), 'utf8');
  const hits = [...src.matchAll(/^\s*card: '(#[0-9a-f]{6})',/gim)].map(m => m[1]);
  assert.equal(hits.length, 2, 'expected one card colour per theme, got ' + hits.length);
  return { light: hits[0], dark: hits[1] };
}

test('an unread row is visibly different from a read one', () => {
  // It was the screen's gold at 4%, which over white comes out #fdfcf9: a
  // difference of two to six values per channel, which is no difference at
  // all. The dot beside the title was carrying the whole distinction.
  const m = /notifRowUnread:\{backgroundColor:c\.isDark\?'(#[0-9a-f]{6})':'(#[0-9a-f]{6})'\}/i
    .exec(screen());
  assert.ok(m, 'the unread background is not a pair of per-theme hex colours');
  const unread = { dark: m![1], light: m![2] };
  const card = cardColours();

  for (const theme of ['light', 'dark'] as const) {
    const a = rgb(card[theme]);
    const b = rgb(unread[theme]);
    const total = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    // The old value scored 11 in light mode. 25 is comfortably above that
    // and still well short of a block of colour.
    assert.ok(total >= 25,
      theme + ' unread tint is only ' + total + ' away from the row behind it '
      + '(' + card[theme] + ' vs ' + unread[theme] + ')');
    // And not so far that it stops looking like the same screen.
    assert.ok(total <= 140, theme + ' unread tint is a block of colour (' + total + ')');
  }
});

test('the unread dot is still there as well as the tint', () => {
  // Two signals, not one: the tint is gentle by design and a dot survives
  // being looked at on a bright pavement.
  const src = screen();
  assert.match(src, /\{!n\.read && <View style=\{s\.unreadDot\} \/>\}/,
    'the unread dot is gone');
  assert.match(style('unreadDot'), /backgroundColor:c\.gold/, 'the dot lost its colour');
});

test('tapping a notification marks it read', () => {
  const src = screen();
  const fn = src.slice(src.indexOf('function handleNotifTap'));
  assert.match(fn.slice(0, fn.indexOf('\n  }')), /markRead\(notif\.id\)/,
    'tapping a notification no longer marks it read');
});

test('Clear all asks before emptying the list', () => {
  // It asked nothing and there is no undo, with the button a thumb's width
  // from Mark all read.
  const src = screen();
  assert.doesNotMatch(src, /onPress=\{clearAllNotifications\}/,
    'Clear all fires straight away again');
  assert.match(src, /title: t\('clearAllNotificationsQ'\)/, 'no confirmation title');
  assert.match(src, /style: 'destructive', onPress: clearAllNotifications/,
    'confirming does not actually clear');
  assert.match(src, /\{ text: t\('cancel'\), style: 'cancel' \}/, 'no way to back out');
  // Mark all read is not destructive and keeps acting at once.
  assert.match(src, /onPress=\{markAllRead\}/, 'Mark all read grew a prompt it does not need');
});
