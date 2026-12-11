import { useState, useEffect } from 'react';
import type { PhotoCrop } from './photoCrop';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as api from './eventsApi';
import { hasEnded } from './eventTime';
import { stripSampleEvents } from './purgeSampleData';
import { getUser } from './userStore';
import { platformFeePerTicket, organizerPayoutPerTicket } from './ticketPricing';

const EVENTS_KEY = 'fourcircle_events_v1';

export type AgendaItem = { time: string; activity: string };
export type Speaker = { name: string; role: string; initials: string; color: string };
export type VenueType = 'in-person' | 'online' | 'hybrid';
export type RecurrenceType = 'once' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly';
export type EventStatus = 'upcoming' | 'active' | 'past' | 'draft';

/**
 * The two currencies the app is released in. Stored per event rather than
 * inferred at display time: an event's price is set once, in the organiser's
 * own money, and must keep meaning that no matter who is looking at it.
 */
export type Currency = 'USD' | 'CAD';
export type RefundPolicy = 'flexible' | 'standard' | 'none';
export type Lifecycle = 'scheduled' | 'postponed' | 'rescheduled' | 'cancelled';

/** What the symbol alone cannot say, since both countries write it '$'. */
export function formatPrice(amount: number, currency: Currency = 'USD'): string {
  const n = amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === 'CAD' ? `CA$${n}` : `$${n}`;
}

export type AppEvent = {
  id: string;
  status: EventStatus;
  title: string;
  description: string;
  summary: string;
  organizer: string;
  /**
   * The server id of the account that created this event.
   *
   * `organizer` above is a display name, which is not an identity: two
   * churches can share one and nobody can be matched by it. Without this the
   * app could not tell its own events from anybody else's, and My Events
   * listed the whole directory with Cancel and Delete on every row.
   *
   * Absent on an event made on this device and not yet pushed. Absent means
   * mine — it was made here — which is why getUserEvents treats it that way.
   */
  organizerId?: string;
  date: string;
  time: string;
  endTime: string;
  location: string;
  city: string;
  state: string;
  zip: string;
  type: string;
  price: string;
  isPaid: boolean;
  /** 'flexible' | 'standard' | 'none'. What the organiser promised. */
  refundPolicy: RefundPolicy;
  /** Whether the event is still happening. Separate from `status`, which says
   *  where it sits in time: an event can be past and cancelled at once. */
  lifecycle: Lifecycle;
  /**
   * When the event actually finishes, as an ISO timestamp, for payout timing.
   * `date` and `time` stay the text the organiser typed — see 33_payouts.sql
   * for why both exist. Undefined on events made before this was recorded.
   */
  endsAt?: string;
  /**
   * IANA zone of the device that set the date and time, e.g. America/New_York.
   * Recorded so endsAt can be corrected later; nothing reads it yet.
   */
  timezone?: string;
  /** When the event begins. Undefined on events made before it was recorded. */
  startsAt?: string;
  /** An organiser's own cutoff, earlier than the default. */
  registrationClosesAt?: string;
  ticketPrice: number;
  platformFee: number;
  creatorPayout: number;
  ticketsSold: number;
  /**
   * Seats available, or 0 for uncapped.
   *
   * Optional because every event stored before this existed has no value for
   * it, and those are uncapped by definition rather than sold out.
   */
  capacity?: number;
  currency?: Currency;
  bannerImage?: string;
  /**
   * Which part of bannerImage to show, chosen in PhotoCropper.
   *
   * Undefined on every event made before the cropper existed, and on
   * any banner whose owner skipped it; those draw cover-fitted the way
   * they always did. Stored rather than burned into the file because
   * re-encoding needs expo-image-manipulator, a native module.
   */
  bannerCrop?: PhotoCrop;
  venueLayoutImage?: string;
  bannerColor: [string, string];
  speakers: Speaker[];
  agenda: AgendaItem[];
  experience: string[];
  audience: string;
  venueType: VenueType;
  venueName: string;
  venueAddress: string;
  venueInstructions: string;
  parking: string;
  liveStreamUrl: string;
  meetingUrl: string;
  platform: string;
  hasLiveStream: boolean;
  recurrence: RecurrenceType;
  notes: string;
  /**
   * Dead. Nothing has ever written this, on the server or the phone.
   *
   * The column exists, the API maps it, and it is always 0. Registrations —
   * free and paid alike — are counted by the claim_seats trigger into
   * `ticketsSold`, because every registration inserts a ticket row, a free
   * one at a price of zero. Read `ticketsSold` for "how many people are
   * coming"; this field is kept only so a row round-trips unchanged.
   */
  attending: number;
  createdAt: number;
};

const GRADIENTS: [string,string][] = [
  ['#667eea','#764ba2'],
  ['#f093fb','#f5576c'],
  ['#4facfe','#00f2fe'],
  ['#43e97b','#38f9d7'],
  ['#fa709a','#fee140'],
  ['#c9a96e','#1a1a2e'],
];

// No seed. Five invented events used to be merged in here so they were
// findable by id the way real ones are. They showed in the events tab, in
// search, and in an organiser's earnings, indistinguishable from anything
// somebody had actually created.
const INITIAL_EVENTS: AppEvent[] = [];

let events: AppEvent[] = INITIAL_EVENTS;
let hydrated = false;
const listeners: Array<() => void> = [];
/**
 * Notify subscribers over a copy of the list.
 *
 * A subscriber's setState can unmount a component, whose cleanup splices itself
 * out of `listeners` while forEach is still walking it — every listener after
 * the removed index is then skipped and silently misses that update. Iterating
 * a snapshot means the removal takes effect on the next notify instead of
 * halfway through this one.
 */
function notify() { [...listeners].forEach(fn => fn()); }

async function persist() {
  try { await AsyncStorage.setItem(EVENTS_KEY, JSON.stringify(events)); } catch {}
}

async function hydrate() {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = await AsyncStorage.getItem(EVENTS_KEY);
    let stored: AppEvent[] = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) stored = parsed;
    }
    // Merge: keep any real stored events, and backfill seed/demo events for
    // any IDs not already present, so demo events stay findable even for
    // users who already had (possibly empty) event data saved.
    // Drop the sample events this device saved under the old build before
    // anything reads them, then write the cleaned list straight back so the
    // next launch does not have to do it again.
    const cleaned = stripSampleEvents(stored);
    events = cleaned;
    if (cleaned.length !== stored.length) void persist();
    notify();
  } catch {}
}
hydrate();

/**
 * When an event is over, as a number, or null when nobody can say.
 *
 * `ends_at` is the only real instant an event carries — `date` and `time` are
 * whatever the organiser typed. Events made before that column existed have
 * none, and null here is the honest answer for them.
 */
export function getEvents() { return [...events]; }
export function getUpcomingEvents() {
  return events.filter(e => e.status !== 'past' && e.status !== 'draft' && !hasEnded(e));
}
/**
 * The signed-in account's own events, newest first.
 *
 * This used to return every event the device held. Sync pulls in everybody's
 * published events — that is what the Events tab is — so My Events showed the
 * public directory as though the person had created all of it, and offered
 * Cancel and Delete on each. The server refused the damage (cancel checks the
 * organiser and returns 403, and RLS refuses the delete), but the delete was
 * fire-and-forget, so it looked to the person like an event that would not
 * delete.
 *
 * An event with no organizerId was made on this device and not yet pushed, so
 * it is theirs by construction.
 */
export function getUserEvents() {
  const me = api.currentUserId();
  return [...events]
    .filter(e => !e.organizerId || (!!me && e.organizerId === me))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function addEvent(event: Omit<AppEvent, 'id' | 'createdAt' | 'bannerColor' | 'platformFee' | 'creatorPayout' | 'ticketsSold' | 'attending' | 'lifecycle'> & { capacity?: number; currency?: Currency }) {
  const idx = events.length % GRADIENTS.length;
  // Both from ticketPricing.ts, so the number quoted to the organiser here is
  // the number charged at checkout and the number the server bills. The fee is
  // added on top for the buyer rather than taken out of the price, so the
  // payout is simply the price: an organiser who says $10 is paid $10.
  const platformFee = event.isPaid ? platformFeePerTicket(event.ticketPrice) : 0;
  const creatorPayout = event.isPaid ? organizerPayoutPerTicket(event.ticketPrice) : 0;
  const newEvent: AppEvent = {
    ...event,
    id: 'user_' + Date.now().toString(),
    createdAt: Date.now(),
    // Every event is happening when it is made. Only cancelling, postponing
    // or rescheduling moves this, and none of those is something you do while
    // filling in the form.
    lifecycle: 'scheduled',
    bannerColor: GRADIENTS[idx],
    platformFee,
    creatorPayout,
    ticketsSold: 0,
    attending: 0,
    capacity: event.capacity ?? 0,
    currency: event.currency ?? 'USD',
  };
  events = [newEvent, ...events];
  persist();
  notify();
  // Not awaited: the organiser sees the event immediately, and a network
  // failure should not throw away everything they just filled in.
  void api.createEvent(newEvent);
  return newEvent;
}

export function updateEvent(id: string, updates: Partial<AppEvent>) {
  events = events.map(e => e.id === id ? { ...e, ...updates } : e);
  persist();
  notify();
  const updated = events.find(e => e.id === id);
  if (updated) void api.updateEventRemote(updated);
}

/**
 * Record a completed ticket purchase against the event.
 *
 * ticketsSold was set to 0 at creation and never touched again, so every
 * earnings figure — gross, fees, net, pending payout — was derived from zero
 * and stayed at $0.00 no matter how many tickets were bought. Attendance was
 * tracked, the ticket itself was stored, but the event never learned it had
 * sold anything.
 *
 * Called from checkout once payment completes. When a real payment processor
 * exists this becomes the webhook handler's job, so the count reflects money
 * that actually settled rather than a checkout screen being dismissed.
 */
export function recordTicketSale(eventId: string, quantity: number): boolean {
  if (!eventId || quantity <= 0) return false;

  const event = events.find(e => e.id === eventId);
  if (!event) return false;

  // Guard here rather than only in the checkout screen. Two people can reach
  // the last seat at once, and a screen that checked before navigating has
  // already stopped looking by the time the sale lands.
  const left = seatsLeft(event);
  if (left !== null && quantity > left) return false;

  events = events.map(e =>
    e.id === eventId ? { ...e, ticketsSold: (e.ticketsSold || 0) + quantity } : e
  );
  persist();
  notify();
  return true;
}

/**
 * Seats left, or null when the event is uncapped.
 *
 * Null and zero mean opposite things here — null is "no limit set", zero is
 * "sold out" — so callers must not treat a falsy value as either.
 */
export function seatsLeft(event: Pick<AppEvent, 'capacity' | 'ticketsSold'>): number | null {
  const cap = event.capacity ?? 0;
  if (cap <= 0) return null;
  return Math.max(0, cap - (event.ticketsSold || 0));
}

export function isSoldOut(event: Pick<AppEvent, 'capacity' | 'ticketsSold'>): boolean {
  return seatsLeft(event) === 0;
}

/**
 * Delete an event, and say so if it did not happen.
 *
 * This used to drop the event locally and fire the server call into the void.
 * When the server refused — RLS allows the organiser and nobody else — the
 * event disappeared from the screen, stayed on the server, and came back on
 * the next sync. From the outside that is an event that will not delete, with
 * nothing anywhere saying why.
 *
 * So the server goes first and the local copy only follows if it agreed.
 * Returns whether it is actually gone, for the screen to report.
 */
export async function deleteEvent(id: string): Promise<boolean> {
  const local = events.find(e => e.id === id);
  // An event that was never pushed has nothing to refuse it.
  const onServer = !!local?.organizerId;
  if (onServer && !(await api.deleteEventRemote(id))) return false;

  events = events.filter(e => e.id !== id);
  persist();
  notify();
  return true;
}

/**
 * Bring events in from the server.
 *
 * Server rows win where both exist — tickets_sold in particular is owned there
 * now, and a device that has been offline holds a stale count that would
 * happily resell a seat. Local-only events are kept and pushed, which is how
 * an event created before this existed reaches anyone at all.
 */
/**
 * Make sure the server has this event, before anything references it.
 *
 * Tickets point at their event by foreign key. An event that only exists on
 * this phone cannot be pointed at, and the insert fails with a constraint
 * error that reads, to whoever is buying, as the event having sold out.
 *
 * Two ways an event can be missing. One created here whose upload did not land
 * — pushed now, which is the fix. And the seeded demo events, which are
 * deliberately never uploaded because they belong to nobody; those cannot be
 * pushed, since the insert policy requires the organiser to be the person
 * asking, and saying so honestly beats a constraint error.
 */
/**
 * Why an event is not on the server, when it is not.
 *
 * This used to be one answer, 'local-only', for four different situations, and
 * the screen that received it told the person their event was a sample. Three
 * times out of four that was untrue and unhelpful: an event that failed to
 * upload is not a demo, and neither is one belonging to somebody who is not
 * signed in. A reason costs nothing to return and lets the message be right.
 */
export type EventOnServer =
  | 'ok'
  | 'unknown'         // no database, or the existence check itself failed
  | 'missing'         // no such event, here or there
  | 'sample-event'    // seeded, belongs to nobody, cannot be uploaded
  | 'not-signed-in'   // the insert policy needs an organiser to be the caller
  | 'upload-failed';  // it is ours, we tried, the write did not land

export async function ensureEventOnServer(id: string): Promise<EventOnServer> {
  const exists = await api.eventExistsRemote(id);
  if (exists === null) return 'unknown';   // no database, or the call failed
  if (exists) return 'ok';

  const local = events.find(e => e.id === id);
  if (!local) return 'missing';

  // Checked before the sign-in state because it is the more specific fact: a
  // seeded event cannot be registered for however you are signed in.
  if (!id.startsWith('user_')) return 'sample-event';
  if (!getUser().id) return 'not-signed-in';

  const created = await api.createEvent(local);
  return created ? 'ok' : 'upload-failed';
}

export async function syncEventsFromServer(): Promise<void> {
  const remote = await api.fetchEvents();
  if (!remote) return;

  const remoteIds = new Set(remote.map(e => e.id));
  const localOnly = events.filter(e => !remoteIds.has(e.id));

  // Only what this account created. The seeded demo events belong to nobody
  // and would otherwise be uploaded once per person who opens the app.
  const me = getUser().id;
  for (const e of localOnly) {
    if (me && e.id.startsWith('user_')) void api.createEvent(e);
  }

  events = [...remote, ...localOnly].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  persist();
  notify();
}

export function useEvents() {
  const [state, setState] = useState(getEvents());
  useEffect(() => {
    const fn = () => setState(getEvents());
    // Re-read on subscribe: hydration from storage can land between the
    // useState initialiser above and this effect, and that notify would be
    // missed - leaving this component on the empty pre-hydration value until
    // something else happened to change the store.
    fn();
    listeners.push(fn);
    if (!hydrated) hydrate();
    return () => { const i = listeners.indexOf(fn); if (i > -1) listeners.splice(i, 1); };
  }, []);
  return state;
}

export function useUserEvents() {
  const [state, setState] = useState(getUserEvents());
  useEffect(() => {
    const fn = () => setState(getUserEvents());
    // Re-read on subscribe: hydration from storage can land between the
    // useState initialiser above and this effect, and that notify would be
    // missed - leaving this component on the empty pre-hydration value until
    // something else happened to change the store.
    fn();
    listeners.push(fn);
    if (!hydrated) hydrate();
    return () => { const i = listeners.indexOf(fn); if (i > -1) listeners.splice(i, 1); };
  }, []);
  return state;
}

// Earnings calculations
export function getEarnings() {
  const paidEvents = events.filter(e => e.isPaid);
  const grossRevenue = paidEvents.reduce((sum, e) => sum + (e.ticketPrice * e.ticketsSold), 0);
  // What buyers paid on top, shown so an organiser can see what their
  // attendees were charged. It is not deducted from anything below: the fees
  // are added to the buyer's total, not taken out of the organiser's price,
  // so an organiser selling a $10 ticket is owed the whole $10.
  const totalFees = paidEvents.reduce((sum, e) => sum + (e.platformFee * e.ticketsSold), 0);
  const netRevenue = grossRevenue;
  const totalTickets = events.reduce((sum, e) => sum + e.ticketsSold, 0);
  // Everything earned is owed until a transfer actually happens. These used to
  // be netRevenue * 0.7 and * 0.3 — placeholder numbers from before earnings
  // were wired to real ticket sales, which survived the wiring and turned into
  // a second cut on top of the platform fee. Worse, pendingPayout is the
  // withdrawable balance on the earnings screen, so 30% of real money was
  // reported as already paid out and could not be withdrawn.
  //
  // completedPayout stays at zero until there are real transfers to count.
  // Stripe Connect owns that ledger — what moved, when, and to which account —
  // so this is where its payout total is read in, not something to model here.
  // totalAttendees used to be returned here, summing `attending` — the column
  // nothing writes. Nothing read it any more either: the earnings hero moved to
  // real ticket records. Removed rather than corrected, so the next person does
  // not find a plausible-looking attendee total sitting here and use it.
  return { grossRevenue, totalFees, netRevenue, totalTickets, pendingPayout: netRevenue, completedPayout: 0 };
}

/**
 * Return this store to a fresh-install state. Called only from
 * `deleteAccountAndData` — see src/lib/accountDeletion.ts for why clearing
 * storage alone is not enough.
 */
export function resetStore() {
  events = INITIAL_EVENTS;
  persist();
  notify();
}
