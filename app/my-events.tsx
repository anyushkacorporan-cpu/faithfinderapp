import { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useThemeColors, ThemeColors } from '../src/lib/theme';
import { useTranslation } from '../src/lib/i18n';
import { useConfirm } from '../src/components/Confirm';
import { useUserEvents, deleteEvent, updateEvent } from '../src/lib/eventsStore';
import { tabForEvent } from '../src/lib/eventTime';
import { flushEventNotices } from '../src/lib/eventNotifyApi';
import { useToast } from '../src/components/Toast';
import { cancelEvent } from '../src/lib/refundsApi';
import { CroppedImage } from '../src/components/CroppedImage';

const STATUS_TABS = ['All', 'Upcoming', 'Active', 'Past', 'Drafts'];

export default function MyEventsScreen() {
  const c = useThemeColors();
  const s = makeStyles(c);
  const { t, tx } = useTranslation();
  const { showConfirm } = useConfirm();
  const events = useUserEvents();
  const [activeTab, setActiveTab] = useState('All');
  const { showToast } = useToast();
  const [cancelling, setCancelling] = useState<string | null>(null);

  // One function decides, so an event is in exactly one tab by construction
  // rather than by five filters agreeing. See tabForEvent in eventTime.ts for
  // what each of these used to do and why none of them quite worked.
  const filtered = events.filter(
    e => activeTab === 'All' || tabForEvent(e) === activeTab,
  );

  /**
   * Calling the event off.
   *
   * Not the same as deleting it, and the difference is the whole reason this
   * exists: a delete cascades to the tickets, so deleting an event somebody
   * has bought a seat at destroys their ticket and the payment record with
   * it, leaving nobody refunded and no way left to refund them. Cancelling
   * refunds every buyer in full first.
   */
  function handleCancel(id: string, title: string, sold: number) {
    showConfirm({
      title: t('cancelEventTitle'),
      message: tx('Everyone who bought a ticket to')
        + ` "${title}" `
        + tx('is refunded in full, including fees, and told why. This cannot be undone.'),
      buttons: [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('cancelEventConfirm'),
          style: 'destructive',
          onPress: async () => {
            setCancelling(id);
            const { ok, refunded, failed, released, error } = await cancelEvent(id, '');
            setCancelling(null);
            if (!ok) {
              showToast(tx('Could not cancel it'), error || '', 'error');
              return;
            }
            updateEvent(id, { lifecycle: 'cancelled' });
            void flushEventNotices(id);
            // A free event has nothing to refund, and saying "0 refunded"
            // about twelve people who registered for free reads as a failure.
            const nothingWasPaid = !refunded && !failed && !!released;
            showToast(
              tx('Event cancelled'),
              failed
                ? `${refunded} ${tx('refunded')}, ${failed} ${tx('could not be refunded — check Stripe')}`
                : nothingWasPaid
                  ? `${released} ${tx('of')} ${sold} ${t('toldItIsOff')}`
                  : `${refunded} ${tx('of')} ${sold} ${tx('refunded in full')}`,
              failed ? 'error' : 'success',
            );
          },
        },
      ],
    });
  }

  function handleDelete(id: string, title: string) {
    showConfirm({
      title: t('deleteEventTitle'),
      message: t('deleteEventMsg').replace('{title}', title),
      buttons: [
        { text: t('cancel'), style: 'cancel' },
        { text: t('delete'), style: 'destructive', onPress: () => {
          void deleteEvent(id).then(gone => {
            if (!gone) showToast(tx('Could not delete it'), tx('Only the account that created this event can delete it.'), 'error');
          });
        } },
      ],
    });
  }

  function handlePublishDraft(id: string) {
    updateEvent(id, { status: 'upcoming' });
    Alert.alert(t('publishedTitle'), t('publishedBody'));
  }

  /**
   * Solid, not tinted.
   *
   * This was one colour per status with '33' appended -- a 20% alpha
   * background -- and the label drawn in that same colour at full strength.
   * On the flat gradient cards it was legible. On a card with a cover photo
   * behind it, a faint purple pill carrying purple text simply disappeared,
   * and UPCOMING was invisible on every event with an image.
   *
   * So each status carries a background that owes nothing to what is behind
   * it, and a text colour chosen against that background rather than against
   * the photo. Gold is the app's own #c9a96e and takes dark text; the other
   * three are dark enough to take white.
   */
  const STATUS_COLORS: Record<string, { bg: string; fg: string }> = {
    upcoming: { bg: '#4758a4', fg: '#ffffff' },
    active:   { bg: c.green,   fg: '#ffffff' },
    past:     { bg: '#5a5f6b', fg: '#ffffff' },
    draft:    { bg: c.gold,    fg: '#1a1a2e' },
  };
  const statusColor = (status: string) => STATUS_COLORS[status] ?? STATUS_COLORS.upcoming;

  /**
   * What the pill says, worked out from the clock.
   *
   * It read `event.status`, a stored column, and NOTHING has ever written
   * 'past' to it -- not the app, not the server, not a migration. So an
   * event on 21 November still announced itself as UPCOMING on 5 December,
   * while sitting in the Past tab two inches above, because the tabs are
   * decided by tabForEvent and the pill was not.
   *
   * One source now. tabForEvent names the tab; this turns that name into
   * the key the colours are stored under, so the pill and the tab can only
   * ever agree.
   */
  const TAB_TO_STATUS: Record<string, string> = {
    Upcoming: 'upcoming', Active: 'active', Past: 'past', Drafts: 'draft',
  };
  const liveStatus = (event: Parameters<typeof tabForEvent>[0]) =>
    TAB_TO_STATUS[tabForEvent(event)] ?? 'upcoming';

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <View style={s.hdr}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={c.text} />
        </TouchableOpacity>
        <Text style={s.hdrTitle}>{t('myEvents')}</Text>
        <TouchableOpacity style={s.createBtn} onPress={() => router.push('/create-event')}>
          <Ionicons name="add" size={20} color={c.onPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.tabsScroll} contentContainerStyle={s.tabsContent}>
        {STATUS_TABS.map(t => (
          <TouchableOpacity key={t} style={[s.tab, activeTab===t && s.tabActive]} onPress={() => setActiveTab(t)}>
            <Text style={[s.tabTxt, activeTab===t && s.tabTxtActive]}>{t}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>
        {filtered.length === 0 ? (
          <View style={s.empty}>
            <Ionicons name="calendar-outline" size={48} color={c.placeholder} />
            <Text style={s.emptyTxt}>{t('noEventsYet')}</Text>
            <Text style={s.emptySub}>{tx('Tap + to create your first event')}</Text>
            <TouchableOpacity style={s.createFirstBtn} onPress={() => router.push('/create-event')}>
              <Text style={s.createFirstBtnTxt}>{t('createEvent')}</Text>
            </TouchableOpacity>
          </View>
        ) : filtered.map(event => (
          <View key={event.id} style={s.card}>
            {event.bannerImage ? (
              <CroppedImage uri={event.bannerImage} crop={event.bannerCrop} style={s.cardBanner}>
                <View style={[s.statusBadge, {backgroundColor: statusColor(liveStatus(event)).bg}]}>
                  <Text style={[s.statusTxt, {color: statusColor(liveStatus(event)).fg}]}>{liveStatus(event).toUpperCase()}</Text>
                </View>
              </CroppedImage>
            ) : (
              <LinearGradient colors={event.bannerColor} style={s.cardBanner} start={{x:0,y:0}} end={{x:1,y:1}}>
                <View style={[s.statusBadge, {backgroundColor: statusColor(liveStatus(event)).bg}]}>
                  <Text style={[s.statusTxt, {color: statusColor(liveStatus(event)).fg}]}>{liveStatus(event).toUpperCase()}</Text>
                </View>
              </LinearGradient>
            )}
            <View style={s.cardBody}>
              <Text style={s.eventTitle} numberOfLines={1}>{event.title}</Text>
              {!!event.organizer && <Text style={s.eventOrganizer}>by {event.organizer}</Text>}
              <View style={s.eventMeta}>
                <View style={s.eventMetaItem}>
                  <Ionicons name="calendar-outline" size={13} color={c.textMuted} />
                  <Text style={s.eventMetaTxt}>{event.date}</Text>
                </View>
                {!!(event.city||event.location) && (
                  <View style={s.eventMetaItem}>
                    <Ionicons name="location-outline" size={13} color={c.textMuted} />
                    <Text style={s.eventMetaTxt}>{event.city||event.location}{event.state?', '+event.state:''}</Text>
                  </View>
                )}
              </View>
              <View style={s.cardInfoRow}>
                <View style={s.cardInfo}>
                  <Ionicons name="ticket-outline" size={13} color={c.textMuted} />
                  <Text style={s.cardInfoTxt}>{event.ticketsSold} {tx('tickets sold')}</Text>
                </View>
                <View style={s.cardInfo}>
                  <Ionicons name="cash-outline" size={13} color={c.textMuted} />
                  <Text style={s.cardInfoTxt}>{event.isPaid ? '$' + (event.ticketPrice * event.ticketsSold).toFixed(2) : 'Free'}</Text>
                </View>
                <View style={s.cardInfo}>
                  <Ionicons name="people-outline" size={13} color={c.textMuted} />
                  {/*
                    ticketsSold, not attending. `attending` is never written by
                    anything, so this read 0 beside a card that had just said
                    tickets were sold — and on a free event it read 0 however
                    many people had registered. Every registration inserts a
                    ticket row, free ones at a price of zero, and the
                    claim_seats trigger counts them all.
                  */}
                  <Text style={s.cardInfoTxt}>{event.ticketsSold} attending</Text>
                </View>
              </View>
              <View style={s.cardActions}>
                {event.status === 'draft' && (
                  <TouchableOpacity style={s.publishBtn} onPress={() => handlePublishDraft(event.id)}>
                    <Text style={s.publishBtnTxt}>{t('publish')}</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={s.editBtn} onPress={() => router.push({ pathname: '/edit-event', params: { id: event.id } })}>
                  <Ionicons name="create-outline" size={16} color={c.text} />
                  <Text style={s.editBtnTxt}>{t('edit')}</Text>
                </TouchableOpacity>
                {/* Only where there is somebody to check in. A door button on
                    an event nobody has registered for is a button that can
                    only disappoint. */}
                {event.ticketsSold > 0 && event.lifecycle !== 'cancelled' && (
                  <TouchableOpacity
                    style={s.editBtn}
                    onPress={() => router.push({ pathname: '/event-checkin', params: { id: event.id, title: event.title } })}
                  >
                    <Ionicons name="qr-code-outline" size={16} color={c.text} />
                    <Text style={s.editBtnTxt}>{t('checkIn')}</Text>
                  </TouchableOpacity>
                )}
                {/* One or the other, never both. A delete cascades to the
                    tickets, so once a seat is sold the safe action is the
                    only one offered. */}
                {event.lifecycle === 'cancelled' ? (
                  <View style={s.cancelledTag}>
                    <Ionicons name="close-circle" size={14} color={c.red} />
                    <Text style={s.cancelledTxt}>{t('cancelledWord')}</Text>
                  </View>
                ) : event.ticketsSold > 0 ? (
                  <TouchableOpacity
                    style={[s.cancelBtn, cancelling === event.id && { opacity: 0.5 }]}
                    disabled={cancelling === event.id}
                    onPress={() => handleCancel(event.id, event.title, event.ticketsSold)}
                  >
                    <Text style={s.cancelBtnTxt}>
                      {cancelling === event.id ? tx('Refunding…') : t('cancelEventShort')}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity style={s.deleteBtn} onPress={() => handleDelete(event.id, event.title)}>
                    <Ionicons name="trash-outline" size={16} color={c.red} />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        ))}
        <View style={{height:20}} />
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root:{flex:1,backgroundColor:c.bg},
  hdr:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingVertical:12,borderBottomWidth:1,borderBottomColor:c.border,backgroundColor:c.card},
  backBtn:{width:36,height:36,borderRadius:18,backgroundColor:c.cardAlt,alignItems:'center',justifyContent:'center'},
  hdrTitle:{fontSize:16,fontWeight:'700',color:c.text},
  createBtn:{width:36,height:36,borderRadius:18,backgroundColor:c.primary,alignItems:'center',justifyContent:'center'},
  tabsScroll:{backgroundColor:c.card,borderBottomWidth:1,borderBottomColor:c.border,maxHeight:48},
  tabsContent:{paddingHorizontal:16,paddingVertical:8,gap:8},
  tab:{borderRadius:100,paddingHorizontal:16,paddingVertical:6,backgroundColor:c.cardAlt},
  tabActive:{backgroundColor:c.primary},
  tabTxt:{fontSize:13,fontWeight:'600',color:c.textMuted},
  tabTxtActive:{color:c.onPrimary},
  scroll:{flex:1},
  empty:{paddingVertical:60,alignItems:'center',gap:10},
  emptyTxt:{fontSize:16,fontWeight:'700',color:c.textMuted},
  emptySub:{fontSize:13,color:c.placeholder},
  createFirstBtn:{marginTop:8,backgroundColor:c.primary,borderRadius:100,paddingHorizontal:24,paddingVertical:12},
  createFirstBtnTxt:{color:c.onPrimary,fontWeight:'700',fontSize:14},
  card:{backgroundColor:c.card,marginHorizontal:16,marginTop:16,borderRadius:20,overflow:'hidden',borderWidth:1,borderColor:c.border,shadowColor:'#000',shadowOffset:{width:0,height:2},shadowOpacity:0.06,shadowRadius:8},
  cardBanner:{aspectRatio:16/9,padding:14,justifyContent:'flex-start'},
  eventTitle:{fontFamily:'PlayfairDisplay_700Bold',fontSize:18,color:c.text,marginBottom:3},
  eventOrganizer:{fontSize:12,color:c.gold,fontWeight:'600',marginBottom:8},
  eventMeta:{gap:5,marginBottom:10},
  eventMetaItem:{flexDirection:'row',alignItems:'center',gap:6},
  eventMetaTxt:{fontSize:12,color:c.textMuted},
  // The shadow is what keeps the edge of the pill off a busy photo. Kept
  // small: it is there to separate, not to be noticed.
  statusBadge:{alignSelf:'flex-start',borderRadius:100,paddingHorizontal:10,paddingVertical:3,
    shadowColor:'#000',shadowOpacity:0.28,shadowRadius:3,shadowOffset:{width:0,height:1},elevation:3},
  statusTxt:{fontSize:10,fontWeight:'700'},
  cardTitle:{fontSize:16,fontWeight:'700',color:c.onPrimary,fontFamily:'PlayfairDisplay_700Bold'},
  cardBody:{padding:14},
  cardInfoRow:{flexDirection:'row',gap:12,marginBottom:12,flexWrap:'wrap'},
  cardInfo:{flexDirection:'row',alignItems:'center',gap:4},
  cardInfoTxt:{fontSize:12,color:c.textMuted},
  cardActions:{flexDirection:'row',gap:8,alignItems:'center'},
  publishBtn:{backgroundColor:c.green,borderRadius:100,paddingHorizontal:16,paddingVertical:7},
  publishBtnTxt:{color:c.onPrimary,fontSize:12,fontWeight:'700'},
  editBtn:{flexDirection:'row',alignItems:'center',gap:4,borderWidth:1.5,borderColor:c.border,borderRadius:100,paddingHorizontal:14,paddingVertical:7},
  editBtnTxt:{fontSize:12,fontWeight:'700',color:c.text},
  cancelBtn:{marginLeft:'auto',borderWidth:1.5,borderColor:'#fee2e2',backgroundColor:'#fff5f5',borderRadius:17,paddingHorizontal:13,paddingVertical:7},
  cancelBtnTxt:{fontSize:13,fontWeight:'700',color:c.red},
  cancelledTag:{marginLeft:'auto',flexDirection:'row',alignItems:'center',gap:5},
  cancelledTxt:{fontSize:12.5,fontWeight:'700',color:c.red},
  deleteBtn:{width:34,height:34,borderRadius:17,borderWidth:1.5,borderColor:'#fee2e2',backgroundColor:'#fff5f5',alignItems:'center',justifyContent:'center',marginLeft:'auto'},
});
