import { useState, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput, Modal, ActivityIndicator,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { useThemeColors, ThemeColors } from '../src/lib/theme';
import { useTranslation } from '../src/lib/i18n';
import { useToast } from '../src/components/Toast';
import { useConfirm } from '../src/components/Confirm';
import { getEvents } from '../src/lib/eventsStore';
import { hasEnded, startsAtFromText } from '../src/lib/eventTime';
import { useTickets, syncTicketsFromServer, Ticket } from '../src/lib/ticketStore';
import {
  fetchMyRefundRequests, requestRefund, escalateRefund, cancelRegistration, RefundRequest,
} from '../src/lib/refundsApi';
import { flushEventNotices } from '../src/lib/eventNotifyApi';
import { KeyboardScreen, KEYBOARD_SCROLL_PROPS } from '../src/components/KeyboardScreen';

/**
 * The tickets somebody holds.
 *
 * There was nowhere to see one. A ticket's codes appeared on the screen after
 * checkout, passed as route parameters, and were gone the moment that screen
 * was — so a person who bought a ticket, closed the app and walked to the
 * church had no way to show what they had bought, although the codes were in
 * the database the whole time.
 *
 * This is also where a refund is asked for, which is what the ticketing terms
 * say: "from their ticket in the app, or by emailing support".
 *
 * One card per purchase, and everything that was true of it: what was bought,
 * what it cost, what the codes are, what the organiser promised about
 * refunds, and where a refund request has got to. No tabs and no filters —
 * most people will hold two or three of these.
 */

const POLICY_TEXT: Record<string, string> = {
  flexible: 'Full ticket refund up to 7 days before the event',
  standard: 'Full ticket refund up to 48 hours before the event',
  none: 'No refunds, except if the event is cancelled or changed',
};

export default function MyTicketsScreen() {
  const c = useThemeColors();
  const s = makeStyles(c);
  const { t, tx } = useTranslation();
  const { showToast } = useToast();
  const { showConfirm } = useConfirm();
  const tickets = useTickets();

  const [requests, setRequests] = useState<RefundRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [asking, setAsking] = useState<Ticket | null>(null);
  /** Which ticket is open in full. Held by id, not by object, so the
   *  open ticket redraws when a refund request lands rather than
   *  showing the copy it was opened with. */
  const [openId, setOpenId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    await syncTicketsFromServer();
    const rows = await fetchMyRefundRequests();
    if (rows) setRequests(rows);
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const requestFor = (ticketId: string) => requests.find(r => r.ticketId === ticketId);

  async function send() {
    if (!asking) return;
    setSending(true);
    const { ok, policyRequires, error } = await requestRefund(asking.id, reason.trim());
    setSending(false);
    if (!ok) {
      showToast(tx('Could not send that'), error || '', 'error');
      return;
    }

    // Push the organiser's notice out now rather than leaving it queued.
    //
    // A trigger has already written the row into ticket_mail_queue, but
    // nothing on this project runs on a timer: the queue is drained only when
    // somebody saves an event, cancels one, or buys a ticket. A refund
    // request touches none of those, so without this line the organiser's
    // notice waits for an unrelated stranger to buy a ticket before it goes
    // out. One did exactly that in testing and sat for thirty minutes.
    //
    // Not awaited and its failure is not shown, for the same reason the
    // event-edit flush is not: the row is already recorded, so a flush that
    // never lands makes the mail late, never lost. Telling someone their
    // refund request failed because Resend was down would be worse.
    void flushEventNotices(asking.eventId);

    setAsking(null);
    setReason('');
    showToast(
      tx('Refund requested'),
      policyRequires
        ? tx('This event’s policy covers your request. The organiser has 5 business days to respond.')
        : tx('The organiser has 5 business days to respond.'),
      'success',
    );
    void refresh();
  }

  async function giveUpSeat(ticket: Ticket) {
    const { ok, error } = await cancelRegistration(ticket.id);
    if (!ok) {
      showToast(tx('Could not cancel it'), error || '', 'error');
      return;
    }
    showToast(t('registrationCancelled'), t('seatGivenBack'), 'success');
    // Free events only reach here, and they queue no mail today — but a
    // cancellation is a flush point like any other, and anything already
    // waiting rides out with it. See send() above for why this is here.
    void flushEventNotices(ticket.eventId);
    // The seat count and the ticket's own status both live on the server.
    void refresh();
  }

  async function escalate(request: RefundRequest) {
    const { ok, error } = await escalateRefund(request.id);
    if (!ok) {
      showToast(tx('Could not escalate'), error || '', 'error');
      return;
    }
    showToast(tx('Sent to FourCircle'), tx('We will look at this and decide.'), 'success');
    void refresh();
  }

  /**
   * Where this ticket stands, in one word or three.
   *
   * The list used to say nothing at all: every card looked identical
   * whether the ticket was good, waiting on an organiser or already
   * refunded, and the only way to find out was to read the whole card.
   *
   * Solid colours, not tinted ones -- a see-through label on a card was
   * the complaint that got the event-card badges filled in too.
   */
  const statusFor = (ticket: Ticket) => {
    const request = requestFor(ticket.id);
    if (ticket.status === 'refunded' || request?.status === 'refunded') {
      return { label: t('refundedWord'), bg: c.textMuted, fg: '#ffffff' };
    }
    if (request?.status === 'declined') {
      return { label: t('refundDeclined'), bg: c.red, fg: '#ffffff' };
    }
    if (request?.status === 'approved') {
      return { label: t('refundApproved'), bg: c.gold, fg: '#1b1b1b' };
    }
    if (request?.status === 'requested') {
      return { label: t('refundRequested'), bg: c.gold, fg: '#1b1b1b' };
    }
    return { label: t('ticketActive'), bg: c.green, fg: '#ffffff' };
  };

  /**
   * A row in the list: the event, when, where, and how the ticket stands.
   *
   * The whole ticket -- codes, price, policy, refund button -- used to be
   * inline here, so eight tickets was eight screens of QR codes and no way
   * to see what you held without scrolling through all of it. Tapping opens
   * the full ticket instead.
   */
  const ticketRow = (ticket: Ticket) => {
    const liveEvent = getEvents().find(e => e.id === ticket.eventId);
    const st = statusFor(ticket);
    // Date and time as the event has them NOW, falling back to the copy
    // taken at checkout -- same reason as the card below.
    const when = [liveEvent?.date || ticket.eventDate, liveEvent?.time]
      .filter(Boolean).join(' \u00b7 ');
    return (
      <TouchableOpacity
        key={ticket.id}
        style={[s.row, ticket.status === 'refunded' && s.cardSpent]}
        activeOpacity={0.7}
        onPress={() => setOpenId(ticket.id)}
      >
        <View style={s.rowBody}>
          <Text style={s.title} numberOfLines={2}>{ticket.eventTitle}</Text>
          <View style={s.metaRow}>
            <Ionicons name="calendar-outline" size={14} color={c.textMuted} />
            <Text style={s.meta} numberOfLines={1}>{when}</Text>
          </View>
          {!!ticket.eventLocation && (
            <View style={s.metaRow}>
              <Ionicons name="location-outline" size={14} color={c.textMuted} />
              <Text style={s.meta} numberOfLines={1}>{ticket.eventLocation}</Text>
            </View>
          )}
          <View style={[s.pill, { backgroundColor: st.bg }]}>
            <Text style={[s.pillTxt, { color: st.fg }]}>{st.label}</Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={20} color={c.textMuted} />
      </TouchableOpacity>
    );
  };

  /**
   * One ticket in full, drawn inside the sheet that a row opens.
   */
  const ticketCard = (ticket: Ticket) => {
    const request = requestFor(ticket.id);
    const refunded = ticket.status === 'refunded';
    const paid = ticket.totalPaid > 0;
    // Whether the event is over. Read from the event rather than from
    // the ticket, because a ticket keeps the date it was bought with
    // and an organiser may have moved the event since.
    //
    // The server refuses a cancellation after the end either way. This
    // is so the button is simply absent rather than present and then
    // failing, which reads as the app being broken instead of the
    // request being meaningless.
    const liveEvent = getEvents().find(e => e.id === ticket.eventId);
    const over = !!liveEvent && hasEnded(liveEvent);
    const policy = ticket.refundPolicy || 'standard';
    // Declined, or five business days gone with no answer.
    const canEscalate = !!request && !request.escalatedAt &&
      (request.status === 'declined' ||
       (request.status === 'requested' && Date.parse(request.respondBy) < Date.now()));

    return (
      <View key={ticket.id} style={[s.card, refunded && s.cardSpent]}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.push({ pathname: '/event-detail', params: { id: ticket.eventId, title: ticket.eventTitle } })}
        >
          <Text style={s.title} numberOfLines={2}>{ticket.eventTitle}</Text>
        </TouchableOpacity>

        <View style={s.metaRow}>
          <Ionicons name="calendar-outline" size={14} color={c.textMuted} />
          {/*
            The event's date as it is NOW, not as it was when the ticket
            was bought.

            ticket.eventDate is a copy taken at checkout and never
            touched again, so an organiser who moves their event leaves
            every existing ticket holder looking at the old day. This
            screen showed Dec 8 while My Events, the event page and the
            confirmation email all said Dec 7 -- and the ticket is the
            one somebody reads on their way out of the door.

            Every other screen already reads the live event and falls
            back to its copy; this was the only one that did not. The
            copy is still the fallback, for a ticket whose event has
            not synced to this device or has since been deleted:
            something is better than a blank line.
          */}
          <Text style={s.meta} numberOfLines={1}>{liveEvent?.date || ticket.eventDate}</Text>
        </View>
        {!!ticket.eventLocation && (
          <View style={s.metaRow}>
            <Ionicons name="location-outline" size={14} color={c.textMuted} />
            <Text style={s.meta} numberOfLines={1}>{ticket.eventLocation}</Text>
          </View>
        )}

        {/* The codes. One per seat, so a party of four can be let in
            separately, and large enough to read off a phone at a door. */}
        <Text style={s.sectionLbl}>
          {ticket.ticketIds.length > 1
            ? `${ticket.ticketIds.length} ${t('ticketsWord')}`
            : t('ticketWord')}
        </Text>
        {/* One QR per seat, with the code under it.
            The code stays visible on purpose: a scanner that will not
            focus, a cracked screen, a door with no phone — somebody has
            to be able to read it out and have it typed in, which is why
            the alphabet has no I, O, 0 or 1 in it. */}
        <View style={s.codes}>
          {ticket.ticketIds.map(code => (
            <View key={code} style={s.codeCard}>
              <View style={s.qrBox}>
                <QRCode
                  value={code}
                  size={116}
                  backgroundColor="#ffffff"
                  color="#000000"
                />
              </View>
              <Text style={s.codeTxt}>{code}</Text>
            </View>
          ))}
        </View>
        <Text style={s.qrHint}>{t('yourTicketQr')}</Text>

        {paid && (
          <>
            <View style={s.rule} />
            <View style={s.line}>
              <Text style={s.lineLbl}>{t('youPaid')}</Text>
              <Text style={s.lineVal}>${ticket.totalPaid.toFixed(2)}</Text>
            </View>
            {refunded && (
              <View style={s.line}>
                <Text style={s.lineLbl}>{t('refundedWord')}</Text>
                <Text style={[s.lineVal, { color: c.green }]}>
                  ${(ticket.refundedAmount ?? 0).toFixed(2)}
                </Text>
              </View>
            )}
            <Text style={s.policy}>
              <Text style={s.policyLbl}>{t('refundPolicyWord')}: </Text>
              {tx(POLICY_TEXT[policy] || POLICY_TEXT.standard)}
            </Text>
          </>
        )}

        {/* Where the request has got to, in the plainest words
            available. A status nobody can read is not a status. */}
        {!!request && !refunded && (
          <View style={s.status}>
            <Ionicons
              name={request.status === 'declined' ? 'close-circle' : 'time-outline'}
              size={16}
              color={request.status === 'declined' ? c.red : c.gold}
            />
            <View style={{ flex: 1 }}>
              <Text style={s.statusTxt}>
                {request.status === 'requested' && t('refundRequested')}
                {request.status === 'approved' && t('refundApproved')}
                {request.status === 'declined' && t('refundDeclined')}
                {request.status === 'refunded' && t('refundPaid')}
              </Text>
              {!!request.declineReason && (
                <Text style={s.statusSub}>{request.declineReason}</Text>
              )}
              {!!request.escalatedAt && (
                <Text style={s.statusSub}>{t('refundEscalated')}</Text>
              )}
            </View>
          </View>
        )}

        {paid && !refunded && !request && (
          <TouchableOpacity style={s.askBtn} onPress={() => { setOpenId(null); setAsking(ticket); setReason(''); }}>
            <Text style={s.askTxt}>{t('requestRefund')}</Text>
          </TouchableOpacity>
        )}

        {/* A free seat had no way out at all: the refund flow is built
            around a payment, so somebody who could no longer come kept
            the seat and the event stayed full with a person in it who
            was not coming. Nothing is owed, so nobody is asked — it
            just goes back on sale. */}
        {!paid && !refunded && !over && (
          <TouchableOpacity
            style={s.askBtn}
            onPress={() => { setOpenId(null); showConfirm({
              title: t('cancelRegistration'),
              message: t('cancelRegistrationMsg'),
              buttons: [
                { text: t('cancel'), style: 'cancel' },
                {
                  text: t('cancelRegistration'),
                  style: 'destructive',
                  onPress: () => { void giveUpSeat(ticket); },
                },
              ],
            }); }}
          >
            <Text style={s.askTxt}>{t('cancelRegistration')}</Text>
          </TouchableOpacity>
        )}

        {canEscalate && (
          <TouchableOpacity style={s.escalateBtn} onPress={() => { setOpenId(null); escalate(request!); }}>
            <Text style={s.escalateTxt}>{t('escalateToFourCircle')}</Text>
          </TouchableOpacity>
        )}

        {refunded && (
          <View style={s.refundedBadge}>
            <Ionicons name="checkmark-circle" size={15} color={c.green} />
            <Text style={s.refundedTxt}>{t('refundedWord')}</Text>
          </View>
        )}
      </View>
    );
  };

  /**
   * Upcoming above, past below.
   *
   * Asked for after a Nov 21 event sat in the middle of the list in
   * December with no indication it had happened. The split is read from the
   * event rather than from the ticket, for the same reason the date is: a
   * ticket keeps what it was bought with, and the organiser may have moved
   * the event since.
   *
   * Nothing is dropped. A past ticket is the receipt and the proof somebody
   * was there, and it is the one list in the app that has to keep both.
   */
  const ticketIsPast = (ticket: Ticket) => {
    const ev = getEvents().find(e => e.id === ticket.eventId);
    return !!ev && hasEnded(ev);
  };
  /**
   * When the event starts, for ordering. Read from the live event, with
   * the organiser's typed date and time as the fallback for an event made
   * before startsAt was recorded. A ticket whose event this device has
   * never seen sorts last rather than first.
   */
  const startOf = (ticket: Ticket) => {
    const ev = getEvents().find(e => e.id === ticket.eventId);
    if (!ev) return Number.MAX_SAFE_INTEGER;
    const iso = ev.startsAt || startsAtFromText(ev.date, ev.time);
    const at = iso ? Date.parse(iso) : NaN;
    return Number.isFinite(at) ? at : Number.MAX_SAFE_INTEGER;
  };
  // Soonest first above, most recent first below. The store sorts by when
  // the ticket was bought, which is the one order nobody standing outside a
  // church cares about.
  const upcomingTickets = tickets.filter(t => !ticketIsPast(t))
    .sort((a, b) => startOf(a) - startOf(b));
  const pastTickets = tickets.filter(ticketIsPast)
    .sort((a, b) => startOf(b) - startOf(a));
  const openTicket = openId ? tickets.find(x => x.id === openId) ?? null : null;

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <View style={s.hdr}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={c.text} />
        </TouchableOpacity>
        <Text style={s.hdrTitle}>{t('myTickets')}</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} {...KEYBOARD_SCROLL_PROPS}>
        {loading && tickets.length === 0 ? (
          <ActivityIndicator style={{ marginTop: 48 }} color={c.gold} />
        ) : tickets.length === 0 ? (
          <View style={s.empty}>
            <Ionicons name="ticket-outline" size={44} color={c.placeholder} />
            <Text style={s.emptyTitle}>{t('noTicketsTitle')}</Text>
            <Text style={s.emptyBody}>{t('noTicketsBody')}</Text>
            <TouchableOpacity style={s.browseBtn} onPress={() => router.push('/(tabs)/events')}>
              <Text style={s.browseTxt}>{t('browseEvents')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {upcomingTickets.map(ticketRow)}
            {pastTickets.length > 0 && (
              <>
                <Text style={s.pastHdr}>{tx('Past')}</Text>
                {pastTickets.map(ticketRow)}
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* The full ticket */}
      <Modal
        visible={!!openTicket}
        animationType="slide"
        onRequestClose={() => setOpenId(null)}
      >
        <SafeAreaView style={s.root} edges={['top']}>
          <View style={s.hdr}>
            <TouchableOpacity style={s.backBtn} onPress={() => setOpenId(null)}>
              <Ionicons name="close" size={20} color={c.text} />
            </TouchableOpacity>
            <Text style={s.hdrTitle}>{t('ticketWord')}</Text>
            <View style={{ width: 36 }} />
          </View>
          <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
            {!!openTicket && ticketCard(openTicket)}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Asking */}
      <Modal visible={!!asking} transparent animationType="fade" onRequestClose={() => setAsking(null)}>
        {/* The sheet lifts with the keyboard and a tap off the field puts
            it away. Without this the reason box was the last thing you could
            reach: the keyboard covered Send request, the sheet could not be
            scrolled, and there was no way back out. */}
        <KeyboardScreen style={s.overlay}>
          <View style={s.sheet}>
            <Text style={s.sheetTitle}>{t('requestRefund')}</Text>
            <Text style={s.sheetBody} numberOfLines={2}>{asking?.eventTitle}</Text>
            <TextInput
              style={s.input}
              placeholder={tx('Reason for refund (optional)')}
              placeholderTextColor={c.placeholder}
              value={reason}
              onChangeText={setReason}
              multiline
            />
            <Text style={s.sheetNote}>{t('refundGoesToOrganizer')}</Text>
            <TouchableOpacity
              style={[s.sendBtn, sending && { opacity: 0.6 }]}
              disabled={sending}
              onPress={send}
            >
              <Text style={s.sendTxt}>{sending ? tx('Sending…') : t('sendRequest')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.cancelBtn} onPress={() => setAsking(null)}>
              <Text style={s.cancelTxt}>{t('cancel')}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardScreen>
      </Modal>
    </SafeAreaView>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg },
    hdr: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: 16, paddingVertical: 12,
      borderBottomWidth: 1, borderBottomColor: c.border,
    },
    backBtn: {
      width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.card, borderWidth: 1, borderColor: c.border,
    },
    hdrTitle: { fontSize: 17, fontWeight: '700', color: c.text },
    scroll: { padding: 16, paddingBottom: 48, gap: 14 },

    card: {
      backgroundColor: c.card, borderRadius: 16, borderWidth: 1, borderColor: c.border,
      padding: 16, gap: 6,
    },
    cardSpent: { opacity: 0.72 },
    row: {
      backgroundColor: c.card, borderRadius: 16, borderWidth: 1, borderColor: c.border,
      padding: 16, flexDirection: 'row', alignItems: 'center', gap: 10,
    },
    rowBody: { flex: 1, gap: 6 },
    pill: {
      alignSelf: 'flex-start', borderRadius: 999,
      paddingHorizontal: 10, paddingVertical: 4, marginTop: 4,
    },
    pillTxt: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
    title: { fontSize: 17, fontWeight: '700', color: c.text, marginBottom: 4 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    meta: { fontSize: 13.5, color: c.textMuted, flex: 1 },

    sectionLbl: {
      fontSize: 11, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase',
      color: c.textMuted, marginTop: 10,
    },
    codes: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
    codeCard: {
      alignItems: 'center', gap: 7,
      backgroundColor: c.bg, borderWidth: 1, borderColor: c.gold, borderRadius: 12,
      paddingHorizontal: 12, paddingVertical: 12,
    },
    // White behind the code whatever the theme: a QR inverted by dark mode is
    // one a scanner will not read.
    qrBox: { backgroundColor: '#ffffff', padding: 7, borderRadius: 7 },
    codeTxt: { fontSize: 14, fontWeight: '700', color: c.gold, letterSpacing: 1 },
    qrHint: { fontSize: 12, color: c.textMuted, marginTop: 8 },

    rule: { height: 1, backgroundColor: c.border, marginVertical: 10 },
    line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    lineLbl: { fontSize: 14, color: c.textSecondary },
    lineVal: { fontSize: 14, fontWeight: '700', color: c.text },
    policy: { fontSize: 12.5, color: c.textMuted, marginTop: 8, lineHeight: 18 },
    policyLbl: { fontWeight: '700', color: c.textSecondary },

    status: {
      flexDirection: 'row', gap: 9, alignItems: 'flex-start', marginTop: 12,
      backgroundColor: c.bg, borderRadius: 10, padding: 11,
    },
    statusTxt: { fontSize: 13.5, fontWeight: '600', color: c.text },
    statusSub: { fontSize: 12.5, color: c.textMuted, marginTop: 3, lineHeight: 17 },

    askBtn: {
      marginTop: 12, borderWidth: 1, borderColor: c.border, borderRadius: 12,
      paddingVertical: 11, alignItems: 'center',
    },
    askTxt: { fontSize: 14, fontWeight: '600', color: c.text },
    escalateBtn: { marginTop: 9, paddingVertical: 9, alignItems: 'center' },
    escalateTxt: { fontSize: 13.5, fontWeight: '600', color: c.gold },

    refundedBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
    refundedTxt: { fontSize: 13, fontWeight: '700', color: c.green },

    empty: { alignItems: 'center', paddingTop: 70, gap: 10 },
    emptyTitle: { fontSize: 17, fontWeight: '700', color: c.text },
    // Separates the history from what is still to come. Quiet on purpose:
    // it is a divider, not a heading anybody came here to read.
    pastHdr: { fontSize: 13, fontWeight: '700', color: c.textMuted,
      letterSpacing: 0.6, marginTop: 10, marginBottom: 2 },
    emptyBody: { fontSize: 14, color: c.textMuted, textAlign: 'center', paddingHorizontal: 40 },
    browseBtn: {
      marginTop: 8, backgroundColor: c.gold, borderRadius: 12,
      paddingHorizontal: 22, paddingVertical: 11,
    },
    browseTxt: { fontSize: 14.5, fontWeight: '700', color: c.onPrimary },

    overlay: { flex: 1, backgroundColor: c.overlay, justifyContent: 'flex-end' },
    sheet: {
      backgroundColor: c.card, borderTopLeftRadius: 22, borderTopRightRadius: 22,
      padding: 20, paddingBottom: 34, gap: 10,
    },
    sheetTitle: { fontSize: 17, fontWeight: '700', color: c.text },
    sheetBody: { fontSize: 14, color: c.textMuted },
    input: {
      borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: 12,
      fontSize: 15, color: c.text, minHeight: 86, textAlignVertical: 'top',
      backgroundColor: c.bg,
    },
    sheetNote: { fontSize: 12.5, color: c.textMuted, lineHeight: 18 },
    sendBtn: {
      backgroundColor: c.gold, borderRadius: 12, paddingVertical: 13, alignItems: 'center',
      marginTop: 4,
    },
    sendTxt: { fontSize: 15, fontWeight: '700', color: c.onPrimary },
    cancelBtn: { paddingVertical: 11, alignItems: 'center' },
    cancelTxt: { fontSize: 14.5, fontWeight: '600', color: c.textMuted },
  });
}
