import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../../scripts/sync-shared.mjs';
import {
  renderHtml, renderText, subjectFor,
  type AccountEmailKind, type AccountFacts,
} from '../../supabase/functions/_shared/accountEmail.ts';

const approved: AccountFacts = { name: 'Grace Community Church', listed: true };
const unlisted: AccountFacts = { name: 'Living Church', listed: false };
const refused: AccountFacts = {
  name: 'Living Church',
  reason: 'We could not match this address to the church at that name.',
};
const paid: AccountFacts = {
  name: 'Grace Community Church',
  eventTitle: 'Women’s Conference 2026', amount: '$226.00',
};
const nudge: AccountFacts = {
  name: 'Sam Torres', eventTitle: 'Bible Study in the Bronx', amount: '$55.00',
};

const ALL: [AccountEmailKind, AccountFacts][] = [
  ['claim_approved', approved], ['claim_approved', unlisted],
  ['claim_rejected', refused], ['payout_sent', paid],
  ['connect_reminder', nudge],
];

test("every email has a subject that says what it is", () => {
  // An inbox shows the subject and nothing else, so a subject that could
  // belong to any of the four is a subject nobody opens.
  const seen = new Set<string>();
  for (const [kind, f] of ALL) {
    const s = subjectFor(kind, f);
    assert.ok(s.length > 0 && s.length < 80, kind + ': ' + s);
    seen.add(s);
  }
  assert.equal(seen.size, 5, 'two emails share a subject line');
});

test("every email has a text part as well as HTML", () => {
  // A message with no text part is scored as spam by most filters, so this
  // is deliverability, not decoration.
  for (const [kind, f] of ALL) {
    const txt = renderText(kind, f);
    assert.ok(txt.trim().length > 120, kind + ' text is too thin');
    assert.match(txt, /FourCircle/);
    assert.match(txt, /support@fourcircle\.app/);
  }
});

test("the HTML survives a mail client", () => {
  for (const [kind, f] of ALL) {
    const html = renderHtml(kind, f);
    assert.match(html, /^<!doctype html>/, kind);
    // Nested tables and inline styles are the only layout Outlook, Gmail and
    // Apple Mail all render the same way.
    assert.ok(!/<style[\s>]/i.test(html), kind + ' has a <style> block; Gmail strips them');
    assert.ok(!/display:\s*flex/i.test(html), kind + ' uses flexbox');
    assert.ok(!/fonts\.googleapis|@import/i.test(html), kind + ' loads a web font');
    assert.ok(!/background-image/i.test(html), kind + ' uses a background image');
  }
});

test("a refusal carries its reason, and says so", () => {
  const html = renderHtml('claim_rejected', refused);
  const text = renderText('claim_rejected', refused);
  assert.match(text, /could not match this address/);
  assert.match(html, /could not match this address/);
  assert.match(text, /The reason is below/);
});

test("a refusal with nobody's reason does not promise one", () => {
  // It can reach here with none: verification_note is written by whoever
  // refuses, and a database still on an older migration has no column to
  // write. "The reason is below" with nothing below it is worse than not
  // mentioning one.
  const text = renderText('claim_rejected', { name: 'Living Church' });
  assert.ok(!/reason is below/.test(text), text);
  assert.match(text, /reply to this email/);
});

test("a reason never leaks onto an email it is not about", () => {
  // The layout checks this as well as the caller. A sentence written about
  // one account printing on another's is the kind of mistake that cannot be
  // taken back, so it is guarded in both places.
  const leaky = { ...approved, reason: 'Private note about somebody else' };
  for (const kind of ['claim_approved', 'payout_sent', 'connect_reminder'] as AccountEmailKind[]) {
    assert.ok(!renderText(kind, leaky).includes('Private note'), kind);
    assert.ok(!renderHtml(kind, leaky).includes('Private note'), kind);
  }
});

test("an approved church is told whether it is in the directory", () => {
  // The difference between these two is the difference between a church that
  // can be found and one that cannot, and a church that is verified but
  // missing from the Churches tab will assume something is broken.
  const yes = renderText('claim_approved', approved);
  assert.match(yes, /find you in the Churches tab/);
  assert.match(yes, /In the directory: Yes/);

  const no = renderText('claim_approved', unlisted);
  assert.match(no, /won't show up in the Churches tab/);
  assert.match(no, /In the directory: Not yet/);
  assert.ok(!/people can find you in the Churches tab/.test(no));
});

test("a payout email promises no arrival date", () => {
  // Stripe's timing depends on the receiving bank. A date in an email
  // becomes a complaint the moment it slips.
  const text = renderText('payout_sent', paid);
  assert.match(text, /\$226\.00/);
  assert.match(text, /up to your bank/);
  assert.ok(!/\b\d{1,2} (business )?days\b/.test(text.replace('a couple of business days', '')),
    'a specific number of days was promised: ' + text);
});

test("the reminder says what is waiting and what to do", () => {
  const text = renderText('connect_reminder', nudge);
  assert.match(text, /\$55\.00/);
  assert.match(text, /Bible Study in the Bronx/);
  assert.match(text, /Connect your payouts: https:\/\/fourcircle\.app/);
});

test("a refusal offers no button into an empty app", () => {
  // The next step is a reply to a person. A button would send somebody into
  // an app that has nothing to show them about this.
  assert.ok(!/fourcircle\.app(?!\/|\w)/.test(renderText('claim_rejected', refused)
    .replace('support@fourcircle.app', '')));
});

test("everything a reader sees is escaped", () => {
  const nasty: AccountFacts = {
    name: '<script>alert(1)</script>',
    reason: '"quoted" & <b>bold</b>',
  };
  const html = renderHtml('claim_rejected', nasty);
  assert.ok(!html.includes('<script>'), 'a name went in unescaped');
  assert.ok(!html.includes('<b>bold</b>'), 'a reason went in unescaped');
  assert.match(html, /&lt;script&gt;/);
});

test("the copies the functions deploy match _shared", () => {
  // Supabase uploads a function's folder, so a shared module has to sit
  // beside the index.ts that imports it. The event-notify copy had already
  // drifted once -- a difference that deploys cleanly and fails at runtime,
  // where nobody is watching.
  const stale = check();
  assert.deepEqual(stale, [], 'run: node scripts/sync-shared.mjs');
});
