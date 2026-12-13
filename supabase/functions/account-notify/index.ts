/**
 * FourCircle — sending the mail that is about an account rather than an event.
 *
 * Drains account_mail_queue (59_account_mail.sql): a verification decision, a
 * payout that has gone, a nudge to connect a payout account. Every row was
 * written by a trigger inside the same transaction as the thing it is about,
 * or by queue_connect_reminder(), so by the time this runs the email is
 * already owed and this function only has to deliver it.
 *
 * WHY IT IS A FLUSH RATHER THAN A SEND
 *
 * Same as event-notify, and for the same reason: there is no scheduler here.
 * The admin page calls this after approving, rejecting or paying, and if that
 * call never lands -- tab closed, function not deployed, no signal -- the row
 * waits with sent_at null and goes out on the next flush by anybody. The
 * approval never depends on the mail working, and a notice is late rather
 * than lost.
 *
 * sent_at is claimed BEFORE the send, not after. A function that dies
 * mid-send has already told the next caller not to repeat it: sending nothing
 * is a better failure than telling a church three times that it is verified.
 * send_error records what went wrong so a silent nothing is still findable.
 *
 * WHO GETS MAIL
 *
 * Only the address written into the queue row, by a trigger, at the moment
 * the decision was made. There is no recipient in the request and no lookup
 * here, so this cannot be pointed at anybody: the worst a caller can do is
 * make FourCircle deliver its own true answer slightly sooner.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import {
  FROM, REPLY_TO, renderHtml, renderText, subjectFor,
  type AccountEmailKind, type AccountFacts,
} from './accountEmail.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const RESEND_KEY = Deno.env.get('RESEND_API_KEY') ?? '';

/** See waitlist-welcome for why both names have to be tried. */
function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const raw = Deno.env.get('SUPABASE_SECRET_KEYS');
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'string') return parsed;
    const found = Object.values(parsed).find(v => typeof v === 'string' && v);
    return typeof found === 'string' ? found : '';
  } catch { return ''; }
}

const SERVICE_KEY = serviceKey();
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

const KINDS: AccountEmailKind[] = [
  'claim_approved', 'claim_rejected', 'payout_sent', 'connect_reminder',
];

/** "$226.00". */
function money(amount: unknown): string {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return '';
  return `$${n.toFixed(2)}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: 'Not configured.' }, 500);

  const admin = createClient(SUPABASE_URL, SERVICE_KEY);

  const { data: pending, error: readErr } = await admin
    .from('account_mail_queue')
    .select('id, kind, email, name, listed, reason, event_title, amount')
    .is('sent_at', null)
    .order('created_at', { ascending: true })
    .limit(50);
  if (readErr) return json({ error: readErr.message }, 500);

  let sent = 0, failed = 0;

  async function post(address: string, subject: string, text: string, html: string) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM, to: [address], reply_to: REPLY_TO, subject, text, html,
      }),
    });
    if (res.ok) return true;
    console.error('resend refused', res.status, await res.text());
    return false;
  }

  for (const row of pending ?? []) {
    const address = String(row.email ?? '').trim().toLowerCase();
    // A row with no address cannot be sent and must not be read again on
    // every flush from now on, so it is closed with its reason.
    if (!address) {
      await admin.from('account_mail_queue')
        .update({ sent_at: new Date().toISOString(), send_error: 'no address' })
        .eq('id', row.id);
      continue;
    }

    // Claimed first. The .is('sent_at', null) is what makes two flushes
    // running at once safe: the second one's update matches no row.
    const { data: claimed, error: claimErr } = await admin
      .from('account_mail_queue')
      .update({ sent_at: new Date().toISOString() })
      .eq('id', row.id).is('sent_at', null).select('id');
    if (claimErr || !claimed?.length) continue;

    const kind = KINDS.includes(row.kind as AccountEmailKind)
      ? row.kind as AccountEmailKind
      : 'claim_approved';
    const facts: AccountFacts = {
      name: String(row.name ?? 'Your church'),
      // Only the kind it belongs to carries it. The layout checks this too;
      // both do, because a reason written about one account printing on
      // another's email is the kind of mistake that cannot be taken back.
      listed: kind === 'claim_approved' ? row.listed !== false : null,
      reason: kind === 'claim_rejected' ? (row.reason as string) ?? null : null,
      eventTitle: (row.event_title as string) ?? null,
      amount: money(row.amount),
    };

    try {
      const ok = await post(
        address, subjectFor(kind, facts),
        renderText(kind, facts), renderHtml(kind, facts),
      );
      if (ok) sent += 1;
      else {
        failed += 1;
        await admin.from('account_mail_queue')
          .update({ send_error: 'resend refused' }).eq('id', row.id);
      }
    } catch (err) {
      failed += 1;
      await admin.from('account_mail_queue')
        .update({ send_error: String((err as Error).message).slice(0, 500) })
        .eq('id', row.id);
    }
  }

  return json({ ok: true, sent, failed });
});
