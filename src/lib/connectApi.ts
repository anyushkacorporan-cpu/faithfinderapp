import { supabase } from './supabase';

/**
 * An organiser's own Stripe account, through the server.
 *
 * Everything here needs the Stripe secret key, so nothing here talks to Stripe
 * — it talks to the `connect` edge function, which does.
 *
 * The account belongs to the organiser, not to FourCircle. They sign up with
 * Stripe directly and ticket money lands in their account rather than ours.
 * We take a fee from each sale and never hold the rest — though we do decide
 * when it leaves their balance, which is what the payout hold is for.
 */

export type PayoutStatus = {
  /** Whether a Stripe account exists at all. */
  connected: boolean;
  /** The one that gates money: Stripe will accept charges for this account. */
  chargesEnabled: boolean;
  /** Stripe will move the money on to their bank. */
  payoutsEnabled: boolean;
  /** They finished the form — which is not the same as being approved. */
  detailsSubmitted: boolean;
  /** What Stripe is still waiting for, in Stripe's own words. */
  requirementsDue: string[];
  /** Stripe could not be reached, so this is the last known answer. */
  stale?: boolean;
};

export const NO_PAYOUT_ACCOUNT: PayoutStatus = {
  connected: false,
  chargesEnabled: false,
  payoutsEnabled: false,
  detailsSubmitted: false,
  requirementsDue: [],
};

async function call(body: Record<string, unknown>): Promise<{ data?: any; error?: string }> {
  const db = supabase();
  if (!db) return { error: 'The app is not connected to its server yet.' };

  const { data, error } = await db.functions.invoke('connect', { body });

  if (error) {
    // Same reasoning as paymentsApi: the function puts a readable message in
    // the body for the failures people actually hit, so reach for that before
    // falling back to something generic.
    //
    // The BODY comes back too, not just its message. This returned `{ error }`
    // alone, which quietly made every extra field a failure carries
    // unreachable: releasePayout reads `retryable` to tell "the funds have
    // not settled yet" from a real refusal, and because data was never here
    // it was always false. The gentler of the two messages could not be
    // reached at all, for what is the commonest outcome there is.
    const fromBody = (data as any)?.error;
    if (fromBody) return { data, error: String(fromBody) };
    try {
      const parsed = await (error as any).context?.json?.();
      if (parsed?.error) return { data: parsed, error: String(parsed.error) };
    } catch { /* fall through to the generic message */ }
    return { error: 'Could not reach the payouts service. Please try again.' };
  }

  if (data?.error && !data?.stale) return { data, error: String(data.error) };
  return { data };
}

/**
 * A one-time link into Stripe's onboarding form.
 *
 * Fetched fresh each time rather than stored: Stripe expires these quickly and
 * single-use, which is the point of them.
 */
export async function startPayoutSetup(): Promise<{ url?: string; error?: string }> {
  const { data, error } = await call({ action: 'link' });
  if (error) return { error };
  if (!data?.url) return { error: 'Stripe did not return a setup link.' };
  return { url: String(data.url) };
}

/**
 * Where the account stands, asked of Stripe rather than remembered.
 *
 * Worth re-asking whenever the screen appears: approval continues after the
 * form is submitted and can be withdrawn later, so an answer from last week is
 * not an answer.
 */
export async function fetchPayoutStatus(): Promise<{ status: PayoutStatus; error?: string }> {
  const { data, error } = await call({ action: 'status' });
  if (error) return { status: NO_PAYOUT_ACCOUNT, error };

  return {
    status: {
      connected: data?.connected === true,
      chargesEnabled: data?.charges_enabled === true,
      payoutsEnabled: data?.payouts_enabled === true,
      detailsSubmitted: data?.details_submitted === true,
      requirementsDue: Array.isArray(data?.requirements_due) ? data.requirements_due : [],
      stale: data?.stale === true,
    },
    // A stale answer is worth showing with its reason attached, rather than
    // being reported as a failure that leaves the screen blank.
    error: data?.stale ? String(data.error || 'Could not reach Stripe just now.') : undefined,
  };
}

/**
 * Send an organiser the money an event earned them.
 *
 * Owner-only, and enforced on the server: the function reads `payouts_due`,
 * which ends in `where is_admin()`, so for anybody else there is simply
 * nothing there to release.
 *
 * The amount is NOT passed from here. Whatever this screen is showing could
 * be stale or tampered with, and the one number that may move money is the
 * one the server works out for itself.
 *
 * `retryable` marks the ordinary case where Stripe has not finished holding
 * the funds yet -- worth saying differently from a real refusal, because
 * the answer is "come back in a day", not "something is broken".
 */
export async function releasePayout(eventId: string): Promise<{
  ok?: true;
  payoutId?: string;
  amount?: number;
  alreadyReleased?: boolean;
  /** Sent, but not written down. The one answer that must not read as a
   *  failure: a second attempt would be a second real payout. */
  notRecorded?: boolean;
  warning?: string;
  retryable?: boolean;
  error?: string;
}> {
  const { data, error } = await call({ action: 'payout_release', eventId });
  if (error) return { error, retryable: data?.retryable === true };
  return {
    ok: true,
    payoutId: data?.payoutId ? String(data.payoutId) : undefined,
    amount: typeof data?.amount === 'number' ? data.amount : undefined,
    alreadyReleased: data?.alreadyReleased === true,
    notRecorded: data?.notRecorded === true,
    warning: data?.warning ? String(data.warning) : undefined,
  };
}

/** Stripe's own words for what it is waiting on, in plainer ones. */
export function describeRequirement(key: string): string {
  const plain: Record<string, string> = {
    'business_profile.url': 'a website or social media page for the church',
    'business_profile.mcc': 'what kind of organisation this is',
    'business_type': 'whether this is an individual or an organisation',
    'company.tax_id': 'the organisation’s tax ID (EIN)',
    'external_account': 'a bank account to be paid into',
    'individual.verification.document': 'a photo of your ID',
    'individual.id_number': 'your social security number',
    'individual.address.line1': 'your address',
    'individual.dob.day': 'your date of birth',
    'tos_acceptance.date': 'accepting Stripe’s terms',
  };
  if (plain[key]) return plain[key];
  // Unknown keys still beat showing nothing, but Stripe's dotted names read
  // like code, so soften them rather than printing them raw.
  return key.replace(/_/g, ' ').replace(/\./g, ' → ');
}
