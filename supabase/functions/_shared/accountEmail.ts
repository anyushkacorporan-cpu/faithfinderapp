/**
 * The emails FourCircle sends about an ACCOUNT rather than an event.
 *
 * Three things happened and nobody was told by email.
 *
 * A church registered or claimed a listing, waited the "3 to 5 business days"
 * the app promises in four places, and the answer arrived as an in-app
 * notification (notify_verification, 17_more_notifications.sql). A person who
 * submitted a claim and then closed the app learned nothing until they opened
 * it again, which for a decision they were told to expect by a date is the
 * one place a notification is not enough.
 *
 * A payout went out and the organiser found out by looking at their bank.
 *
 * An organiser with money waiting and no Stripe account connected could not
 * be nudged at all: the admin page had a button for it that said "not wired
 * up yet".
 *
 * WHY A SECOND FILE AND NOT MORE CASES IN eventEmail.ts
 *
 * Every function in there is keyed to an EventFacts: a title, a date, a
 * venue, and a "View event in FourCircle" button. None of these four emails
 * is about an event — two are about an account, and the payout ones are about
 * money that happens to have come from one. Bending the event layout around
 * them would mean an EventFacts with an empty title for a verification
 * decision, and every existing case growing a guard.
 *
 * The chrome is the same, and the palette is imported rather than copied, so
 * the two cannot drift into looking like different products.
 *
 * The layout rules are eventEmail.ts's and for the same reasons: nested
 * tables, inline styles, no web fonts, no background images, a text part as
 * well as an HTML one.
 */

import {
  FROM, REPLY_TO, SUPPORT, esc,
  NAVY, GOLD, INK, MUTED, RULE, WHITE, SERIF, SANS,
} from './eventEmail.ts';

export { FROM, REPLY_TO, SUPPORT };

export const APP_URL = 'https://fourcircle.app';

export type AccountEmailKind =
  // The answer to a church claim or registration.
  | 'claim_approved' | 'claim_rejected'
  // Money sent to an organiser's connected account.
  | 'payout_sent'
  // You have money waiting and nowhere to send it.
  | 'connect_reminder';

export type AccountFacts = {
  /** The church or the organiser, as they should be addressed. */
  name: string;
  /** Approved claims only: did it end up in the directory? */
  listed?: boolean | null;
  /** Rejections only. Required of whoever rejects, and shown verbatim. */
  reason?: string | null;
  /** Payouts and reminders: which event the money is from. */
  eventTitle?: string | null;
  /** Already formatted with its currency, e.g. "$226.00". */
  amount?: string | null;
};

// ── The words ──────────────────────────────────────────────────────────────

export function subjectFor(kind: AccountEmailKind, f: AccountFacts): string {
  switch (kind) {
    // The church's own name, because an inbox shows the subject and nothing
    // else, and because a church that submitted weeks ago needs to know at a
    // glance which of its messages this answers.
    case 'claim_approved': return `${f.name} is verified on FourCircle`;
    case 'claim_rejected': return `About your FourCircle church registration`;
    case 'payout_sent':    return f.eventTitle
      ? `Payout sent: ${f.eventTitle}`
      : `Your FourCircle payout is on its way`;
    case 'connect_reminder': return `You have money waiting on FourCircle`;
  }
}

const hasReason = (f: AccountFacts) => !!String(f.reason ?? '').trim();

function headline(kind: AccountEmailKind, f: AccountFacts): string {
  switch (kind) {
    case 'claim_approved':   return f.name;
    case 'claim_rejected':   return 'Your church registration';
    case 'payout_sent':      return f.amount ? `${f.amount} is on its way` : 'Your payout is on its way';
    case 'connect_reminder': return 'There is money waiting for you';
  }
}

function statusLine(kind: AccountEmailKind, f: AccountFacts): string {
  switch (kind) {
    case 'claim_approved':   return "You're verified.";
    case 'claim_rejected':   return "We couldn't verify this one.";
    case 'payout_sent':      return 'Sent to your bank.';
    case 'connect_reminder': return 'We just need somewhere to send it.';
    default:                 return '';
  }
}

function bodyLine(kind: AccountEmailKind, f: AccountFacts): string {
  switch (kind) {
    case 'claim_approved':
      // What being verified actually gets them, because "approved" on its own
      // is a status and not a reason to open the app.
      return f.listed === false
        // Said plainly rather than hidden: an approved church that cannot
        // find itself in the directory will assume something is broken.
        ? "Your account is verified, so you can post and run events as your church. We haven't been able to place you on the map yet, so you won't show up in the Churches tab. Write to us with your address and we'll add you."
        : "Your account is verified. You can post as your church, run events, and people can find you in the Churches tab.";
    case 'claim_rejected':
      // A refusal with no way forward is a dead end. There is always a way
      // forward here, because the usual cause is a detail we couldn't match.
      //
      // Two versions, because "the reason is below" with nothing below it is
      // worse than not mentioning a reason at all -- and a refusal can reach
      // here with none: verification_note is set by the person refusing, and
      // a database still on an older migration has no column to set.
      return hasReason(f)
        ? "We couldn't verify this registration. The reason is below. If you think we've got it wrong, or you can send us something that settles it, just reply to this email and a person will read it."
        : "We couldn't verify this registration. If you think we've got it wrong, or you'd like to know more, just reply to this email and a person will read it.";
    case 'payout_sent':
      // No arrival date. Stripe's timing depends on the bank, and a date in
      // an email becomes a complaint the moment it slips.
      return "We've sent this to the bank account connected to your FourCircle payouts. How long it takes to land is up to your bank, usually a couple of business days.";
    case 'connect_reminder':
      return "Your event has sold tickets, and we're holding the money until you connect a payout account. It takes a few minutes in the app, and then we'll send everything you're owed.";
    default: return '';
  }
}

/** The one thing we want them to do, and where it goes. */
function action(kind: AccountEmailKind): { label: string; url: string } | null {
  switch (kind) {
    case 'claim_approved':   return { label: 'Open FourCircle', url: APP_URL };
    // Deliberately none. The next step is a reply to a person, and a button
    // would send them into an app that has nothing to show them.
    case 'claim_rejected':   return null;
    case 'payout_sent':      return null;
    case 'connect_reminder': return { label: 'Connect your payouts', url: APP_URL };
    default: return null;
  }
}

/** Label/value pairs, in the order they should be read. */
function details(kind: AccountEmailKind, f: AccountFacts): [string, string][] {
  const rows: [string, string][] = [];
  if (kind === 'claim_approved') {
    rows.push(['Church', String(f.name ?? '')]);
    rows.push(['In the directory', f.listed === false ? 'Not yet' : 'Yes']);
  }
  if (kind === 'claim_rejected') {
    rows.push(['Church', String(f.name ?? '')]);
    // The whole point of the email. Shown verbatim and on no other kind: a
    // reason written about one account must never print on another's.
    rows.push(['Why', String(f.reason ?? '')]);
  }
  if (kind === 'payout_sent' || kind === 'connect_reminder') {
    rows.push(['Event', String(f.eventTitle ?? '')]);
    rows.push([kind === 'payout_sent' ? 'Amount' : 'Waiting', String(f.amount ?? '')]);
  }
  return rows.filter(([, v]) => !!v);
}

// ── The layout ─────────────────────────────────────────────────────────────

function detailsBlock(rows: [string, string][]): string {
  if (!rows.length) return '';
  const body = rows.map(([label, value]) => `
    <tr>
      <td style="padding:7px 14px 7px 0;font-family:${SANS};font-size:13px;color:${MUTED};white-space:nowrap;vertical-align:top">${esc(label)}</td>
      <td style="padding:7px 0;font-family:${SANS};font-size:14px;color:${INK};vertical-align:top">${esc(value)}</td>
    </tr>`).join('');
  return `
  <tr><td style="padding:0 28px">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
           style="border-collapse:collapse;border-top:1px solid ${RULE};border-bottom:1px solid ${RULE};margin:4px 0">
      ${body}
    </table>
  </td></tr>`;
}

function buttonBlock(kind: AccountEmailKind): string {
  const a = action(kind);
  if (!a) return '';
  return `
    <tr><td style="padding:22px 28px 0">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td
        style="background:${GOLD};border-radius:8px">
        <a href="${esc(a.url)}" style="display:inline-block;padding:12px 22px;font-family:${SANS};font-size:15px;font-weight:700;color:${NAVY};text-decoration:none">${esc(a.label)}</a>
      </td></tr></table>
    </td></tr>`;
}

export function renderHtml(kind: AccountEmailKind, f: AccountFacts): string {
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(subjectFor(kind, f))}</title>
</head>
<body style="margin:0;padding:0;background:${WHITE}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${WHITE};border-collapse:collapse">
<tr><td align="center" style="padding:0">

  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600"
         style="width:600px;max-width:600px;border-collapse:collapse;background:${WHITE}">
    <tr><td style="padding:28px 28px 0">
      <h1 style="margin:0;font-family:${SERIF};font-size:26px;line-height:1.25;font-weight:normal;color:${NAVY}">${esc(headline(kind, f))}</h1>
      <p style="margin:8px 0 0;font-family:${SANS};font-size:15px;font-weight:600;color:${GOLD}">${esc(statusLine(kind, f))}</p>
      <p style="margin:12px 0 18px;font-family:${SANS};font-size:14px;line-height:1.55;color:${INK}">${esc(bodyLine(kind, f))}</p>
    </td></tr>
${detailsBlock(details(kind, f))}
${buttonBlock(kind)}

    <tr><td style="padding:26px 28px 30px">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse">
        <tr><td style="border-top:1px solid ${RULE};padding-top:16px;font-family:${SANS};font-size:12px;line-height:1.6;color:${MUTED}">
          FourCircle<br>
          <a href="mailto:${SUPPORT}" style="color:${MUTED};text-decoration:underline">${SUPPORT}</a>
        </td></tr>
      </table>
    </td></tr>
  </table>

</td></tr>
</table>
</body></html>`;
}

/** The same email as text. A message with no text part is scored as spam. */
export function renderText(kind: AccountEmailKind, f: AccountFacts): string {
  const lines: string[] = [
    headline(kind, f),
    statusLine(kind, f),
    '',
    bodyLine(kind, f),
  ];
  const rows = details(kind, f);
  if (rows.length) {
    lines.push('');
    for (const [k, v] of rows) lines.push(`${k}: ${v}`);
  }
  const a = action(kind);
  if (a) lines.push('', `${a.label}: ${a.url}`);
  lines.push('', 'FourCircle', SUPPORT);
  return lines.join('\n');
}
