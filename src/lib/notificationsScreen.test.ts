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
