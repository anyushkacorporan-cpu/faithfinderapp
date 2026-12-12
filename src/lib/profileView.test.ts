import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = (...p: string[]) => readFileSync(join(here, '..', '..', ...p), 'utf8');
const own = () => read('app', '(tabs)', 'profile.tsx');
const other = () => read('app', 'user-profile.tsx');
const view = () => read('src', 'components', 'ProfileView.tsx');

test('both profile screens draw from the one component', () => {
  // The whole point. There were two layouts: your own had the photo left
  // and hanging off the cover, a Playfair name, a line of facts and the
  // icons over the photo; everybody else's was centred with a white header
  // bar and a different name size. The same person looked like two
  // different people depending on who was looking.
  for (const [src, who] of [[own(), 'your own profile'], [other(), "somebody else's"]] as const) {
    assert.match(src, /<ProfileView/, who + ' no longer uses the shared component');
    assert.match(src, /from '[^']*components\/ProfileView'/, who + ' does not import it');
  }
});

test('neither screen keeps a second copy of the header layout', () => {
  // A style defined on either screen is a layout detail that can drift
  // from the other one, which is exactly what this change exists to stop.
  for (const [src, who] of [[own(), 'your own profile'], [other(), "somebody else's"]] as const) {
    for (const style of ['coverWrap:', 'avatarWrap:', 'personalInfo:', 'infoLine:']) {
      assert.ok(!src.includes('  ' + style),
        who + ' still defines ' + style + ' itself, so the two can drift apart');
    }
  }
});

test('the owner gets the owner-only affordances, and only the owner', () => {
  const v = view();
  // Change cover and the camera badge are gated on isOwnProfile, not merely
  // on a callback being passed -- a visitor must not get them even by
  // accident.
  assert.match(v, /\{isOwnProfile && !!onPickCover && \(/,
    'Change cover is not gated on ownership');
  assert.match(v, /\{isOwnProfile && !!onPickAvatar && \(/,
    'the camera badge on the photo is not gated on ownership');
  assert.match(v, /disabled=\{!isOwnProfile \|\| !onPickAvatar\}/,
    "a visitor can tap the photo as though they could change it");
  // The lock marker says something about the owner's own settings and is
  // not a visitor's business.
  assert.match(v, /\{isOwnProfile && isPrivate && \(/,
    'the private marker is shown to visitors');
});

test('Edit Profile and Connect are the same pill in the same place', () => {
  // Same component, same slot, so they cannot drift in size or position.
  assert.match(view(), /\{!!actionPill && <View style=\{s\.actionPillSlot\}>\{actionPill\}<\/View>\}/,
    'the action pill is no longer a single slot');
  assert.match(own(), /<ProfilePill\s+icon="pencil-outline"/, 'the owner has no Edit Profile pill');
  const o = other();
  assert.match(o, /label=\{tx\('Connected'\)\}/, 'no Connected state');
  assert.match(o, /label=\{tx\('Connect'\)\}/, 'no Connect action');
  assert.ok(!/editProfile/.test(o), 'a visitor is offered Edit Profile');
});

test('Activity is private: a visitor is given one tab', () => {
  assert.match(other(), /tabs=\{\[\{ key: 'Posts', label: t\('posts'\) \}\]\}/,
    "somebody else's profile offers more than Posts");
  assert.match(own(), /tabs=\{PERSONAL_TABS\.map/, 'your own profile lost its tabs');
  // One tab is a heading, not navigation.
  assert.match(view(), /disabled=\{tabs\.length < 2\}/,
    'a single tab is still tappable, which makes it look like navigation');
});

test("the post menu is the owner's, and a visitor does not get it", () => {
  assert.match(own(), /onMenu=\{\(\) => setMenuPost\(post\)\}/, 'the owner lost the post menu');
  assert.ok(!/onMenu=/.test(other()), 'a visitor is given the post menu');
  assert.match(own(), /isOwnPost=\{true\}/, 'the owner\'s posts are not marked as theirs');
});

test('the floating icons stay outside the scroll view', () => {
  // The settings sheet is the only way into settings, so it must not
  // scroll out of reach on your own profile.
  const v = view();
  const afterScroll = v.slice(v.indexOf('</ScrollView>'));
  assert.match(afterScroll, /\{!!floatingIcons && \(/,
    'the pinned icons moved inside the scroll view');
  assert.match(own(), /floatingIcons=\{<HeaderIcons overlay \/>\}/,
    'your own profile lost its bell and gear');
  // And a visitor does not get somebody else's settings gear.
  assert.ok(!/floatingIcons=/.test(other()),
    "a visitor is shown the owner's settings icons");
});

test('the church layout is deliberately not folded into this', () => {
  // A church account has its own page, built around a directory listing.
  // Pretending it is the same thing is how the last round of bugs started.
  assert.match(view(), /The church layout is NOT this/,
    'the note explaining why churches are separate has gone');
  assert.match(own(), /if \(isChurch\) \{/,
    "a church's own profile no longer has its own branch");
});
