import { useState, useEffect } from 'react';
import { load, save } from './persist';
import { newId, newShortCode } from './ids';
import * as api from './eventsApi';
import { addAttending, removeAttending } from './eventActionsStore';
import { holdsASeat } from './ticketLimit';

export type Ticket = {
  id: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventLocation: string;
  eventType: string;
  /**
   * Where the buyer wants their ticket sent. Collected and validated at
   * checkout today but nothing delivers it yet — storing it now means tickets
   * sold before the email service exists still have a reachable address.
   */
  email?: string;
  quantity: number;
  pricePerTicket: number;
  totalPaid: number;
  platformFee: number;
  purchasedAt: number;
  ticketIds: string[];
  /** Stripe's processing fee, recovered from the buyer at checkout. */
  processingFee?: number;
  /** 'pending' | 'paid' | 'failed' | 'refunded'. */
  status?: string;
  /** The policy that applied when this was bought, not the event's today. */
  refundPolicy?: string;
  refundedAmount?: number;
};

let tickets: Ticket[] = [];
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

const STORAGE_KEY = 'fourcircle_tickets_v1';
function persist() { save(STORAGE_KEY, tickets); }
load<typeof tickets>(STORAGE_KEY, v => { tickets = v; notify(); });

export function getTickets() { return [...tickets]; }
export function getTicketForEvent(eventId: string) { return tickets.find(t => t.eventId === eventId); }

export function addTicket(ticket: Omit<Ticket, 'id' | 'purchasedAt' | 'ticketIds'>) {
  // Codes get read aloud at a door, so they avoid I/O/0/1. substr is also
  // deprecated; newShortCode replaces both concerns.
  const ticketIds = Array.from({length: ticket.quantity}, () => newShortCode('TKT'));
  const newTicket: Ticket = {
    ...ticket,
    id: newId(),
    purchasedAt: Date.now(),
    ticketIds,
  };
  tickets = [newTicket, ...tickets];
  persist(); notify();
  return newTicket;
}

/**
 * Buy, with the server deciding whether the seats were available.
 *
 * The old path issued the ticket and then told the event about it, checking
 * capacity against a count the app kept itself — so two people reaching the
 * last seat at the same moment both got one. The insert here runs the capacity
 * check inside the same transaction as the sale, which is the only place the
 * answer can be true, and nothing is stored locally unless it succeeded.
 */
export async function purchaseTicket(
  ticket: Omit<Ticket, 'id' | 'purchasedAt' | 'ticketIds'>,
): Promise<{ ticket: Ticket | null; error: string | null }> {
  const ticketIds = Array.from({ length: ticket.quantity }, () => newShortCode('TKT'));
  const newTicket: Ticket = { ...ticket, id: newId(), purchasedAt: Date.now(), ticketIds };

  const error = await api.createTicket(newTicket);
  if (error) return { ticket: null, error };

  tickets = [newTicket, ...tickets];
  persist(); notify();
  return { ticket: newTicket, error: null };
}

/**
 * Bring tickets in from the server.
 *
 * A ticket that lives only on the phone that bought it is lost with the phone,
 * and cannot be shown on a second device at the door.
 */
export async function syncTicketsFromServer(): Promise<void> {
  const remote = await api.fetchTickets();
  if (!remote) return;

  const remoteIds = new Set(remote.map(t => t.id));
  const localOnly = tickets.filter(t => !remoteIds.has(t.id));

  tickets = [...remote, ...localOnly].sort((a, b) => b.purchasedAt - a.purchasedAt);
  persist();
  notify();

  // Holding a ticket is what being registered means, so say so.
  //
  // addAttending was only ever called at the end of checkout, which is the one
  // moment it is already known. On a new phone the tickets came back from the
  // server and that flag did not, so an event someone holds a ticket to offered
  // them Register — and, since the calendar button now asks the same flag,
  // refused to add it to their calendar too.
  //
  // A REFUNDED TICKET IS NOT A TICKET
  //
  // This loop used to run over every ticket and only ever add. A refund does
  // not delete the row -- it sets status to 'refunded', which is the whole
  // point, since the refund has to stay on the record -- so the row came back
  // on the next sync and re-registered the person for an event they had just
  // got their money back for. The event offered 'You're registered' with no
  // way to undo it, and no amount of refunding ever cleared it.
  //
  // So the question is asked per event rather than per ticket, and answered
  // by whether ANY ticket for it still holds a seat. Two orders where one was
  // refunded still means they are going.
  //
  // Still additive where it has to be. The original reasoning holds and is
  // worth restating: a ticket MISSING from the server's list is not evidence
  // that someone is not going -- a partial sync or a purchase on another
  // device both look exactly like that, and unregistering somebody over an
  // absence is the worse mistake. That is why the decision is made over
  // `remote` alone, and why `localOnly` can only ever add.
  //
  // What changed is that a row that IS present and says 'refunded' is not an
  // absence. It is the server stating the opposite, and it can be acted on.
  const seatByEvent = new Map<string, boolean>();
  for (const t of remote) {
    if (!t.eventId) continue;
    seatByEvent.set(t.eventId, (seatByEvent.get(t.eventId) ?? false) || holdsASeat(t.status));
  }
  for (const [eventId, holdsOne] of seatByEvent) {
    if (holdsOne) addAttending(eventId);
    else removeAttending(eventId);
  }
  for (const t of localOnly) {
    if (t.eventId) addAttending(t.eventId);
  }
}

export function useTickets() {
  const [state, setState] = useState(getTickets());
  useEffect(() => {
    const fn = () => setState(getTickets());
    // Re-read on subscribe: hydration from storage can land between the
    // useState initialiser above and this effect, and that notify would be
    // missed - leaving this component on the empty pre-hydration value until
    // something else happened to change the store.
    fn();
    listeners.push(fn);
    return () => { const i = listeners.indexOf(fn); if (i > -1) listeners.splice(i, 1); };
  }, []);
  return state;
}

/**
 * Return this store to a fresh-install state. Called only from
 * `deleteAccountAndData` — see src/lib/accountDeletion.ts for why clearing
 * storage alone is not enough.
 */
export function resetStore() {
  tickets = [];
  persist();
  notify();
}
