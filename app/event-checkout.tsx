import { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, TextInput, Alert
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeColors, ThemeColors } from '../src/lib/theme';
import { useTranslation } from '../src/lib/i18n';
import { addAttending } from '../src/lib/eventActionsStore';
import { useStripe } from '../src/lib/payments';
import { purchaseTicket, syncTicketsFromServer, useTickets } from '../src/lib/ticketStore';
import { recordTicketSale, syncEventsFromServer, ensureEventOnServer, getEvents, seatsLeft } from '../src/lib/eventsStore';
import { startPayment, confirmPayment } from '../src/lib/paymentsApi';
import { hasStripe } from '../src/lib/stripeConfig';
import { priceBreakdown } from '../src/lib/ticketPricing';
import { RefundPolicyNote } from '../src/components/RefundPolicyNote';
import { registrationClosed } from '../src/lib/eventTime';
import { flushEventNotices } from '../src/lib/eventNotifyApi';
import { KeyboardScreen } from '../src/components/KeyboardScreen';
import { useConfirm } from '../src/components/Confirm';
import { heldForEvent, maxAddable, limitReason, MAX_TICKETS_PER_EVENT } from '../src/lib/ticketLimit';

export default function EventCheckoutScreen() {
  const { t, tx } = useTranslation();
  const { showConfirm } = useConfirm();
  const c = useThemeColors();
  const s = makeStyles(c);
  const params = useLocalSearchParams<{
    id: string; title: string; date: string; location: string;
    price: string; type: string; organizer?: string;
  }>();

  const [quantity, setQuantity] = useState(1);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [processing, setProcessing] = useState(false);
  const { initPaymentSheet, presentPaymentSheet } = useStripe();

  // The policy this event actually carries, for the summary below. Read from
  // the store rather than passed in a route parameter: the parameter would be
  // whatever the previous screen believed when it pushed this one.
  const fullEvent = getEvents().find(e => e.id === params.id);

  const priceStr = params.price || '0';
  const isFree = priceStr === 'Free' || priceStr === '0' || priceStr === '';
  const ticketPrice = isFree ? 0 : parseFloat(priceStr.replace('$','') || '0');
  // One calculation, shared with the organiser's preview and with the server
  // that charges the card. These three used to be worked out here and only
  // here, and the server charged the base price without the fee — the summary
  // below said one number and the card was debited another.
  const { subtotal, platformFee, processingFee, total } = priceBreakdown(ticketPrice, quantity);

  // What this person may add, which is the lower of two ceilings: what is
  // left of their six for this event, and what is left of the event. The
  // trigger in 46_tickets_per_user.sql is what enforces the first and
  // claim_seats the second — this only stops the picker offering a number
  // that would be refused at the end, after the card details are in.
  const myTickets = useTickets();
  const alreadyHeld = heldForEvent(myTickets, params.id || '');
  const left = fullEvent ? seatsLeft(fullEvent) : null;
  const ceiling = maxAddable(alreadyHeld, left);
  const reason = limitReason(alreadyHeld, left);
  // Never below 1: at a ceiling of 0 the picker is pinned at 1 and the notice
  // below says why nothing can be bought, rather than showing a quantity of
  // zero and a Pay button for nothing.
  const pickerMax = Math.max(1, ceiling);

  // Someone who had six, opened this screen, and refunded one on another
  // device would otherwise sit above their own ceiling with no way down.
  useEffect(() => {
    setQuantity(q => Math.min(q, pickerMax));
  }, [pickerMax]);


  async function handlePay() {
    if (!email.trim() || !email.includes('@')) {
      setEmailError('Please enter a valid email address');
      return;
    }
    setEmailError('');
    if (!agreed) return;

    setProcessing(true);

    // A ticket references its event by foreign key, and both paths below —
    // free and paid — fail on the insert if the server has never seen it. Ask
    // first, so the reason given is the real one.
    const onServer = await ensureEventOnServer(params.id || '');
    if (onServer !== 'ok' && onServer !== 'unknown') {
      setProcessing(false);
      // One message per reason. This was a single sentence for all four, and
      // the sentence it chose was "this is a sample event" — true of one of
      // them. Somebody whose own event had failed to upload was being told it
      // was a demo, which sends them looking for a problem that is not there.
      //
      // 'unknown' is not handled here on purpose: it means the existence check
      // itself could not run, and the insert below fails with its own error
      // rather than this screen guessing at one.
      const why = onServer === 'sample-event'  ? tx('This is a sample event and cannot be registered for.')
                : onServer === 'missing'       ? tx('This event could not be found. It may have been deleted.')
                : onServer === 'not-signed-in' ? tx('You need to be signed in to register for an event.')
                : tx('This event has not finished uploading. Check your connection and try again.');
      showConfirm({
        title: tx('Could not register'),
        message: why,
        buttons: [{ text: tx('OK'), onPress: () => router.back() }],
      });
      return;
    }

    // Free events never touch Stripe. There is nothing to charge, and routing
    // a zero through a payment processor only adds a way to fail.
    if (isFree) {
      const { ticket, error } = await purchaseTicket({
        eventId: params.id || '',
        eventTitle: params.title || '',
        eventDate: params.date || '',
        eventLocation: params.location || '',
        eventType: params.type || '',
        email: email.trim(),
        quantity,
        pricePerTicket: 0,
        totalPaid: 0,
        platformFee: 0,
      });
      setProcessing(false);
      if (!ticket) {
        // Only the capacity trigger says anything about seats. Everything else
        // reaching here — a constraint, a policy, a dropped connection — was
        // being announced as "this event filled up", which sends someone off
        // to find another event over a problem that has nothing to do with
        // how full this one is.
        const soldOut = !!error && /left|full|capacity/i.test(error);
        Alert.alert(
          soldOut ? tx('Not enough seats') : tx('Could not register'),
          error || tx('This event filled up while you were registering.'),
          [{ text: tx('OK'), onPress: () => router.back() }]);
        return;
      }
      recordTicketSale(params.id || '', quantity);
      addAttending(params.id || '');
      goToTicket(ticket.ticketIds);
      return;
    }

    // A build with no Stripe key cannot take money, and should say so rather
    // than opening a sheet that fails for reasons nobody can act on.
    if (!hasStripe()) {
      setProcessing(false);
      Alert.alert(tx('Payments are not set up yet'),
        tx('This build has no payment key configured. See PAYMENTS.md.'),
        [{ text: tx('OK') }]);
      return;
    }

    // Paid: the server holds the seats and prices the sale, then Stripe
    // collects. The app never says what anything costs.
    const { payment, error: startError } = await startPayment(
      params.id || '', quantity, email.trim());

    if (!payment) {
      setProcessing(false);
      Alert.alert(tx('Could not start checkout'),
        startError || tx('Please try again.'),
        [{ text: tx('OK') }]);
      return;
    }

    // The summary above was priced from the route params this screen was
    // opened with. The server prices from the event row, and the two disagree
    // if the organiser changed the price while this screen sat open. The
    // server's number is the one the card will be charged, so if it differs,
    // say so and let them decide rather than debiting a figure they never saw.
    if (Math.abs(payment.amount - total) >= 0.01) {
      const agreedToNewPrice = await new Promise<boolean>(resolve => {
        Alert.alert(
          tx('The price has changed'),
          `${tx('This event now costs')} $${payment.amount.toFixed(2)} ${tx('in total')}.`,
          [
            { text: tx('Cancel'), style: 'cancel', onPress: () => resolve(false) },
            { text: tx('Continue'), onPress: () => resolve(true) },
          ],
        );
      });
      if (!agreedToNewPrice) {
        setProcessing(false);
        // Same as cancelling the sheet: hand the held seats back rather than
        // leaving them off sale for a purchase that is not happening.
        await confirmPayment(payment.ticketId);
        return;
      }
    }

    const init = await initPaymentSheet({
      merchantDisplayName: 'FourCircle',
      paymentIntentClientSecret: payment.clientSecret,
      defaultBillingDetails: { email: email.trim() },
      // Apple Pay and cards both come from Stripe's own sheet, which handles
      // 3D Secure and never lets card numbers reach this code.
      applePay: { merchantCountryCode: payment.currency === 'CAD' ? 'CA' : 'US' },
      allowsDelayedPaymentMethods: false,
    });

    if (init.error) {
      setProcessing(false);
      Alert.alert(tx('Payment unavailable'), init.error.message, [{ text: tx('OK') }]);
      return;
    }

    const { error: sheetError } = await presentPaymentSheet();

    if (sheetError) {
      setProcessing(false);
      // Cancelling is not a failure worth alarming anyone about. The held
      // seats are released by the server when the payment does not complete.
      if (sheetError.code !== 'Canceled') {
        Alert.alert(tx('Payment not completed'), sheetError.message, [{ text: tx('OK') }]);
      }
      await confirmPayment(payment.ticketId);
      return;
    }

    // Stripe's sheet said yes; ask the server to check with Stripe before the
    // ticket counts as real.
    const confirmError = await confirmPayment(payment.ticketId);
    setProcessing(false);

    if (confirmError) {
      Alert.alert(tx('Payment could not be verified'), confirmError, [{ text: tx('OK') }]);
      return;
    }

    // The ticket was created server-side, so pull it down rather than
    // inventing a local copy that might disagree with it.
    await syncTicketsFromServer();
    await syncEventsFromServer();
    addAttending(params.id || '');
    goToTicket(payment.ticketCodes, payment.amount);
  }

  /**
   * `charged` is what the card was actually debited, which is the server's
   * figure and not necessarily the one this screen quoted. A receipt that
   * disagrees with the bank statement is worse than no receipt.
   */
  function goToTicket(ticketIds: string[], charged?: number) {
    // Nudge the server to send the confirmation. A trigger on the tickets
    // table already queued it (48_ticket_mail_queue.sql), so this is only
    // about it going out now rather than whenever somebody next edits an
    // event — which, before this line, is the only thing that flushed.
    //
    // Not awaited and its failure never shown, for the same reason the edit
    // screen does not await it: the row is recorded, so the worst case is a
    // late email, and nobody should be held on a confirmation screen while
    // Resend is asked a question.
    void flushEventNotices(params.id || '');

    router.replace({
      pathname: '/ticket-success',
      params: {
        id: params.id, title: params.title, date: params.date,
        location: params.location,
        price: isFree ? 'Free' : '$' + (charged ?? total).toFixed(2),
        type: params.type, organizer: params.organizer || '',
        quantity: String(quantity), ticketIds: ticketIds.join(','),
      }
    });
  }

  // A free event stays open until it ends; a paid one shut at its start and
  // never reached this screen. Checked here too because somebody can sit on
  // checkout while the window closes behind them.
  const closedForRegistration = !!fullEvent && registrationClosed(fullEvent);
  const canPay = agreed && !closedForRegistration;

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <View style={s.hdr}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={c.text} />
        </TouchableOpacity>
        <View style={s.hdrCenter}>
          <Text style={s.hdrTitle}>{isFree ? 'Registration' : 'Checkout'}</Text>
          <Text style={s.hdrSub}>{params.title}</Text>
        </View>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="close" size={22} color={c.text} />
        </TouchableOpacity>
      </View>

      <KeyboardScreen>
        <ScrollView style={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

          {/* Ticket Quantity */}
          <View style={s.section}>
            <View style={s.quantityRow}>
              <View>
                <Text style={s.quantityEventTitle} numberOfLines={1}>{params.title}</Text>
                <Text style={s.quantityPrice}>{isFree ? 'Free' : `$${ticketPrice.toFixed(2)} per ticket`}</Text>
              </View>
              <View style={s.quantityControls}>
                <TouchableOpacity style={[s.qBtn, quantity<=1&&s.qBtnOff]} onPress={()=>setQuantity(q=>Math.max(1,q-1))} disabled={quantity<=1}>
                  <Text style={[s.qBtnTxt, quantity<=1&&s.qBtnTxtOff]}>−</Text>
                </TouchableOpacity>
                <Text style={s.qNum}>{quantity}</Text>
                <TouchableOpacity style={[s.qBtn, quantity>=pickerMax&&s.qBtnOff]} onPress={()=>setQuantity(q=>Math.min(pickerMax,q+1))} disabled={quantity>=pickerMax}>
                  <Text style={[s.qBtnTxt, quantity>=pickerMax&&s.qBtnTxtOff]}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
            {/* One sentence, and only when a ceiling is actually reached.
                limitReason decides which of the two stopped them, because
                "only 2 left" when their own six is what stopped them is a
                lie about the reason. */}
            {reason === 'soldOut' && (
              <Text style={s.limitNote}>{t('soldOut')}</Text>
            )}
            {reason === 'atPersonalLimit' && (
              <Text style={s.limitNote}>
                {t('ticketLimitReached').replace('{max}', String(MAX_TICKETS_PER_EVENT))}
              </Text>
            )}
            {reason === 'fewSeatsLeft' && left !== null && (
              <Text style={s.limitNote}>
                {(left === 1 ? t('oneTicketLeft') : t('ticketsLeft')).replace('{n}', String(left))}
              </Text>
            )}
            {reason === null && alreadyHeld > 0 && (
              <Text style={s.limitNote}>
                {t('ticketsYouHold')
                  .replace('{held}', String(alreadyHeld))
                  .replace('{max}', String(MAX_TICKETS_PER_EVENT))}
              </Text>
            )}
          </View>

          <View style={s.divider} />

          {/* Contact Email */}
          <View style={s.section}>
            <Text style={s.sectionTitle}>{t('contactEmail')}</Text>
            <TextInput
              style={[s.input, emailError ? {borderColor:c.red} : {}]}
              placeholder={tx('Enter your email address')}
              placeholderTextColor={c.placeholder}
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={t => { setEmail(t); setEmailError(''); }}
            />
            {!!emailError && <Text style={{color:c.red,fontSize:12,marginTop:4}}>{emailError}</Text>}
          </View>

          <View style={s.divider} />

          {/* Order Summary */}
          <View style={s.section}>
            <View style={s.orderRow}>
              <Text style={s.orderLbl}>{quantity}× {isFree ? 'Registration' : `Ticket${quantity>1?'s':''}`}</Text>
              <Text style={s.orderVal}>{isFree ? 'Free' : `$${subtotal.toFixed(2)}`}</Text>
            </View>
            {/* Both fees, named and separate. A total that is bigger than the
                ticket price with no explanation for the difference is the
                single most common reason a buyer disputes a charge. */}
            {!isFree && (
              <>
                <View style={s.orderRow}>
                  <Text style={s.orderLbl}>{t('serviceFee')}</Text>
                  <Text style={s.orderVal}>${platformFee.toFixed(2)}</Text>
                </View>
                <View style={s.orderRow}>
                  <Text style={s.orderLbl}>{t('processingFee')}</Text>
                  <Text style={s.orderVal}>${processingFee.toFixed(2)}</Text>
                </View>
              </>
            )}
            <View style={[s.orderRow, {marginTop:8}]}>
              <Text style={s.orderTotalLbl}>{t('total')}</Text>
              <Text style={s.orderTotalVal}>{isFree ? 'Free' : `$${total.toFixed(2)}`}</Text>
            </View>
          </View>

          <View style={s.divider} />

          {/* Payment — paid events only.
              There is no card form here on purpose. Card numbers are collected
              by Stripe's own sheet, which opens when Pay is tapped: it handles
              Apple Pay, 3D Secure and bank redirects, and no card detail ever
              passes through this app. The form that used to sit here collected
              numbers it did nothing with. */}
          {!isFree && (
            <View style={s.section}>
              <Text style={s.payWithTitle}>{t('payWith')}</Text>
              <View style={s.payNote}>
                <Ionicons name="lock-closed-outline" size={16} color={c.textSecondary} />
                <Text style={s.payNoteTxt}>
                  {tx('Apple Pay and cards are handled securely by Stripe. Your card details are never stored by FourCircle.')}
                </Text>
              </View>
            </View>
          )}

          {/* Refund policy and terms, last.
              They used to sit above the payment section, which put the thing
              somebody is agreeing to several screens above the button they
              agree with. Last means read last. */}
          <View style={s.section}>
            <Text style={s.termsTitle}>{t('termsConditions')}</Text>
            {/* This used to say "All sales are final. Tickets are
                non-refundable unless the event is cancelled or rescheduled"
                to every buyer of every event. It was not the policy, it was
                not any event's policy, and it sat directly above a tick box
                agreeing to terms that said otherwise. */}
            {isFree ? (
              <View style={s.termsBox}>
                <Text style={s.termsTxt}>
                  {tx("By registering you agree to FourCircle's Terms of Service and Privacy Policy. Registration is free and may be cancelled by the organizer.")}
                </Text>
                <Text style={[s.termsTxt,{marginTop:6}]}>{t('cancelMeansFullRefund')}</Text>
              </View>
            ) : (
              <RefundPolicyNote policy={fullEvent?.refundPolicy} />
            )}

            <View style={s.agreeRow}>
              <TouchableOpacity style={[s.checkbox, agreed && s.checkboxChecked]} onPress={() => setAgreed(a => !a)}>
                {agreed && <Ionicons name="checkmark" size={13} color={c.onPrimary}/>}
              </TouchableOpacity>
              <Text style={s.agreeTxt}>{t('agreeTerms')}</Text>
            </View>

            {/* Below the checkbox, not above it. "the above terms and
                conditions" pointed at the refund policy box with the link to
                them sitting in between, so the sentence named one thing and
                the line directly over it was another. */}
            <TouchableOpacity
              style={s.termsLinkRow}
              onPress={() => router.push('/ticketing-terms')}
              accessibilityRole="link"
            >
              <Text style={s.termsLinkTxt}>{t('byRegisteringAgreeTerms')}</Text>
              <Ionicons name="chevron-forward" size={14} color={c.gold} />
            </TouchableOpacity>
          </View>

          <View style={{height:120}} />
        </ScrollView>
      </KeyboardScreen>

      {/* Bottom bar */}
      <View style={s.footer}>
        <View style={s.footerInfo}>
          <Text style={s.footerDate}>{params.date}</Text>
          <Text style={s.footerTotal}>{isFree ? 'Free' : `$${total.toFixed(2)}`}</Text>
        </View>
        {/* One button. Which payment methods are offered is Stripe's sheet
            to decide — it shows Apple Pay when the device and card support it,
            which the old three-way picker could only pretend to know. */}
        <TouchableOpacity
          style={[s.payNowBtn, (!canPay || processing) && s.payBtnDisabled]}
          onPress={handlePay}
          disabled={!canPay || processing}
        >
          <Text style={s.payNowBtnTxt}>
            {processing
              ? tx('Processing…')
              : closedForRegistration
                ? t('registrationClosedShort')
                : isFree
                  ? tx('Complete Registration')
                  : `${tx('Pay')} $${total.toFixed(2)}`}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root:{flex:1,backgroundColor:c.bg},
  hdr:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingVertical:12,backgroundColor:c.card,borderBottomWidth:1,borderBottomColor:c.placeholder},
  hdrCenter:{alignItems:'center'},
  hdrTitle:{fontSize:16,fontWeight:'700',color:c.text},
  hdrSub:{fontSize:12,color:c.textMuted,marginTop:1},
  scroll:{flex:1},
  section:{backgroundColor:c.card,padding:16,marginBottom:1},
  sectionTitle:{fontSize:15,fontWeight:'700',color:c.text,marginBottom:10},
  divider:{height:8,backgroundColor:c.cardAlt},
  input:{borderWidth:1.5,borderColor:c.border,borderRadius:10,paddingHorizontal:14,paddingVertical:12,fontSize:14,color:c.text,backgroundColor:c.card},
  limitNote:{fontSize:13,color:c.textMuted,marginTop:10},
  quantityRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  quantityEventTitle:{fontSize:15,fontWeight:'700',color:c.text,maxWidth:200},
  quantityPrice:{fontSize:13,color:c.textMuted,marginTop:3},
  quantityControls:{flexDirection:'row',alignItems:'center',gap:0},
  qBtn:{width:36,height:36,borderRadius:18,borderWidth:1.5,borderColor:c.placeholder,alignItems:'center',justifyContent:'center',backgroundColor:c.card},
  qBtnOff:{borderColor:c.border,backgroundColor:c.cardAlt},
  qBtnTxt:{fontSize:20,fontWeight:'300',color:c.text,lineHeight:24},
  qBtnTxtOff:{color:c.placeholder},
  qNum:{fontSize:18,fontWeight:'600',color:c.text,width:36,textAlign:'center'},
  orderRow:{flexDirection:'row',justifyContent:'space-between',marginBottom:6},
  orderLbl:{fontSize:14,color:c.textSecondary},
  orderVal:{fontSize:14,color:c.text,fontWeight:'500'},
  orderTotalLbl:{fontSize:16,fontWeight:'700',color:c.text},
  orderTotalVal:{fontSize:16,fontWeight:'700',color:c.text},
  termsTitle:{fontSize:15,fontWeight:'700',color:c.text,marginBottom:10},
  termsBox:{borderWidth:1,borderColor:c.placeholder,borderRadius:8,padding:12,marginBottom:12,maxHeight:100,overflow:'hidden'},
  termsTxt:{fontSize:13,color:c.textSecondary,lineHeight:19},
  termsLinkRow:{flexDirection:'row',alignItems:'center',gap:4,marginTop:10,paddingVertical:2},
  termsLinkTxt:{flex:1,fontSize:12.5,color:c.gold,fontWeight:'600',lineHeight:18},
  // marginTop was on the terms link while it sat here. The two swapped
  // places, so the spacing follows: without it the checkbox butts up
  // against the refund policy box above.
  agreeRow:{flexDirection:'row',alignItems:'center',gap:10,marginTop:12},
  checkbox:{width:20,height:20,borderRadius:4,borderWidth:1.5,borderColor:c.placeholder,alignItems:'center',justifyContent:'center'},
  checkboxChecked:{backgroundColor:c.primary,borderColor:c.primary},
  agreeTxt:{fontSize:14,color:c.text,flex:1},
  payWithTitle:{fontSize:16,fontWeight:'700',color:c.text,marginBottom:12},
  payOption:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderWidth:1,borderColor:c.placeholder,borderRadius:8,padding:14,backgroundColor:c.card},
  payOptionActive:{borderColor:c.primary,borderWidth:1.5},
  payOptionLeft:{flexDirection:'row',alignItems:'center',gap:12},
  applePayLogo:{flexDirection:'row',alignItems:'center',gap:1},
  applePayLogoTxt:{fontSize:14,fontWeight:"700",color:"#fff"},
  payOptionName:{fontSize:15,color:c.text,fontWeight:'500'},
  cardIcon:{width:32,height:24,borderRadius:4,backgroundColor:c.cardAlt,alignItems:'center',justifyContent:'center'},
  radio:{width:20,height:20,borderRadius:10,borderWidth:1.5,borderColor:c.placeholder,alignItems:'center',justifyContent:'center'},
  radioActive:{borderColor:c.primary},
  radioDot:{width:10,height:10,borderRadius:5,backgroundColor:c.primary},
  paypalTxt:{fontSize:18,fontWeight:'700'},
  paypalNote:{backgroundColor:c.cardAlt,borderWidth:1,borderColor:c.placeholder,borderRadius:8,padding:12,marginTop:8},
  paypalNoteTxt:{fontSize:13,color:c.textSecondary},
  cardFields:{marginTop:12,gap:12},
  cardFieldRow:{gap:6},
  cardFieldTwoCol:{flexDirection:'row'},
  cardFieldLabel:{fontSize:13,fontWeight:'600',color:c.text},
  cardFieldWrap:{flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:c.placeholder,borderRadius:8,paddingHorizontal:12,backgroundColor:c.card},
  cardInput:{flex:1,paddingVertical:12,fontSize:15,color:c.text},
  cardInputSingle:{borderWidth:1,borderColor:c.placeholder,borderRadius:8,paddingHorizontal:12,paddingVertical:12,fontSize:15,color:c.text,backgroundColor:c.card},
  saveCardRow:{flexDirection:'row',alignItems:'flex-start',gap:10,marginTop:4},
  saveCardTxt:{fontSize:13,color:c.textSecondary,flex:1,lineHeight:18},
  testCardBox:{backgroundColor:c.cardAlt,borderRadius:8,padding:12,borderWidth:1,borderColor:c.border},
  testCardTitle:{fontSize:12,fontWeight:'700',color:'#b8860b',marginBottom:3},
  testCardNum:{fontSize:15,fontWeight:'700',color:c.text,letterSpacing:1.5,marginBottom:2},
  testCardSub:{fontSize:12,color:c.textMuted},
  footer:{backgroundColor:c.card,borderTopWidth:1,borderTopColor:c.placeholder,padding:16,paddingBottom:32},
  footerInfo:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:12},
  footerDate:{fontSize:13,color:c.textMuted},
  footerTotal:{fontSize:16,fontWeight:'700',color:c.text},
  applePayBtn:{backgroundColor:'#000',borderRadius:10,paddingVertical:14,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6},
  applePayBtnTxt:{color:c.onPrimary,fontSize:17,fontWeight:'600'},
  payNowBtn:{backgroundColor:c.primary,borderRadius:10,paddingVertical:14,alignItems:'center'},
  payNowBtnTxt:{color:c.onPrimary,fontSize:16,fontWeight:'700'},
  paypalBtns:{flexDirection:'row',gap:10},
  paypalBtn:{flex:1,backgroundColor:'#003087',borderRadius:10,paddingVertical:14,alignItems:'center'},
  paypalBtnTxt:{color:c.onPrimary,fontSize:15,fontWeight:'700'},
  payLaterBtn:{flex:1,backgroundColor:'#009cde',borderRadius:10,paddingVertical:14,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6},
  payLaterBtnTxt:{color:c.onPrimary,fontSize:15,fontWeight:'700'},
  payNote:{flexDirection:'row',alignItems:'flex-start',gap:10,backgroundColor:c.cardAlt,borderRadius:12,padding:14},
  payNoteTxt:{flex:1,fontSize:13,color:c.textSecondary,lineHeight:19},
  payBtnDisabled:{opacity:0.4},
});
