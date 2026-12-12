import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Linking, Share, Alert, Modal, TextInput, Image } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeColors, ThemeColors } from '../src/lib/theme';
import { buildEventShareText } from '../src/lib/shareLinks';
import { addPost } from '../src/lib/postsStore';
import { getUser } from '../src/lib/userStore';
import { toggleSaveEvent, addAttending, removeAttending, useEventActions } from '../src/lib/eventActionsStore';
import { seatsLeft, useEvents } from '../src/lib/eventsStore';
import { registrationClosed } from '../src/lib/eventTime';
import { useConnections } from '../src/lib/connectionsStore';
import { searchPeople, getProfile, PersonResult } from '../src/lib/profilesStore';
import { sendEventInvites } from '../src/lib/invitesApi';
import { useSettings } from '../src/lib/settingsStore';
import { useTranslation } from '../src/lib/i18n';



import { KeyboardScreen, KEYBOARD_SCROLL_PROPS } from '../src/components/KeyboardScreen';
import { useConfirm } from '../src/components/Confirm';
import { RefundPolicyNote } from '../src/components/RefundPolicyNote';
import { useToast } from '../src/components/Toast';
import { hideEvent } from '../src/lib/hiddenStore';
import { submitReport } from '../src/lib/moderationApi';
import { CroppedImage } from '../src/components/CroppedImage';
import { GoneNotice } from '../src/components/GoneNotice';
export default function EventDetailScreen() {
  const c = useThemeColors();
  const s = makeStyles(c);
  const params = useLocalSearchParams<{ id:string; title:string; description:string; date:string; location:string; type:string; price:string; organizer:string; }>();
  // useEvents, not getEvents. The plain read never subscribed, so this
  // screen was stuck with whatever happened to be in memory when it
  // mounted -- and, more to the point here, an event that had simply not
  // loaded yet was indistinguishable from one that had been deleted.
  const allEvents = useEvents();
  const fullEvent = allEvents.find(e => e.id === params.id);
  /*
   * Deleted, as opposed to not loaded yet.
   *
   * The store holding other events is what separates the two: an empty
   * store means nothing has arrived, so nothing is claimed. A card tap
   * always carries a title and the rest on the route and can render from
   * those; a notification tap carries only an id, so with no event and no
   * title there is genuinely nothing to show.
   */
  const eventGone = !fullEvent && allEvents.length > 0 && !params.title;
  const remaining = fullEvent ? seatsLeft(fullEvent) : null;
  const soldOut = remaining === 0;
  const user = getUser();
  const appSettings = useSettings();
  const { t, tx } = useTranslation();
  const { showConfirm } = useConfirm();
  const { showToast } = useToast();
  // Same store, same reason as `attending` below: a snapshot taken at mount
  // disagrees with the events tab the moment the event is saved or unsaved
  // anywhere else while this screen sits under it.
  const { saved: savedEventIds } = useEventActions();
  const saved = savedEventIds.includes(params.id || '');
  const [showFullPhoto, setShowFullPhoto] = useState(false);
  const [showReport, setShowReport] = useState(false);

  // Read through the store rather than snapshotted at mount. Registering
  // happens on the checkout screen, which is pushed over this one — this screen
  // never unmounts, so a useState initialiser runs once and then says "not
  // registered" forever. The button above already showed that stale answer;
  // gating the calendar on it would have turned a cosmetic bug into a blocked
  // action for exactly the people entitled to it.
  const { attending: attendingEventIds } = useEventActions();
  const closedForRegistration = !!fullEvent && registrationClosed(fullEvent);
  // Read from the store, not from a route parameter: the parameter is
  // whatever the screen that pushed this one believed at the time, and a
  // cancellation is exactly the kind of news it would not have.
  const isCancelled = fullEvent?.lifecycle === 'cancelled';
  const attending = attendingEventIds.includes(params.id || '');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showShareComposer, setShowShareComposer] = useState(false);
  const [shareMessage, setShareMessage] = useState('');
  const [sharedToast, setSharedToast] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [inviteSent, setInviteSent] = useState(false);
  const [inviteSearch, setInviteSearch] = useState('');

  // What the organiser actually typed.
  //
  // This was a hardcoded object. Every event in the app showed the same
  // four-line What to Expect -- Worship, Teaching, Fellowship, Prayer --
  // and the same "All are welcome", whatever had been filled in, and the
  // schedule, parking, venue instructions and notes an organiser typed
  // were never drawn anywhere at all.
  //
  // The fields were saving correctly the whole time: the columns are in
  // 10_events.sql, eventsApi maps them both ways, and updateEvent merges
  // so an edit does not drop them. They were simply never read back out.
  //
  // A section with nothing in it is now hidden rather than filled in with
  // something plausible. Inventing an agenda for somebody else's event is
  // worse than leaving the question unanswered.
  const details: Record<string, any> = {
    bannerColor: ['#667eea', '#764ba2'],
    summary: fullEvent?.description || params.description || tx('Join us for this special faith event.'),
    experience: fullEvent?.experience ?? [],
    speakers: fullEvent?.speakers ?? [],
    audience: fullEvent?.audience || '',
    agenda: fullEvent?.agenda ?? [],
    parking: fullEvent?.parking || '',
    venueInstructions: fullEvent?.venueInstructions || '',
    notes: fullEvent?.notes || '',
  };

  function handleShare() { setShowShareComposer(true); }

  async function handleExternalShare() {
    Share.share({
      title: (fullEvent?.title || params.title),
      message: 'Check out ' + (fullEvent?.title || params.title) + ' on FourCircle! ' + (fullEvent?.date || params.date) + ' at ' + (fullEvent?.location || params.location),
    });
  }

  async function handlePostToFeed() {
    const { getUser } = require('../src/lib/userStore');
    const { addPost } = require('../src/lib/postsStore');
    const { getCurrentCityState } = require('../src/lib/userLocation');
    const u = getUser();
    let city: string | undefined;
    let state: string | undefined;
    if (appSettings.location.locationEnabled) {
      const loc = await getCurrentCityState();
      if (loc) { city = loc.city; state = loc.state; }
    }
    const displayName = u.accountType === 'church'
      ? (u.churchName || 'Church')
      : ((u.firstName || 'User') + ' ' + (u.lastName || '')).trim();
    const initials = (u.accountType === 'church'
      ? (u.churchName?.[0] || 'C')
      : ((u.firstName?.[0] || 'U') + (u.lastName?.[0] || ''))).toUpperCase();
    addPost({
      authorName: displayName,
      authorInitials: initials,
      authorType: u.accountType === 'church' ? 'church' : 'personal',
      authorColor: '#667eea',
      authorPhoto: u.profilePhoto,
      city,
      state,
      content: shareMessage.trim(),
      time: 'now',
      eventShareData: {
        id: params.id,
        title: fullEvent?.title || params.title,
        date: fullEvent?.date || params.date,
        time: fullEvent?.time,
        location: fullEvent?.location || params.location,
        type: fullEvent?.type || params.type,
        price: fullEvent?.price || params.price,
        organizer: fullEvent?.organizer,
        bannerImage: fullEvent?.bannerImage,
        bannerColor: fullEvent?.bannerColor,
      },
    });
    setShowShareComposer(false);
    setShareMessage('');
    setSharedToast(true);
    setTimeout(() => setSharedToast(false), 3000);
  }

  function handleInvite() { setShowInviteModal(true); }

  function toggleUserSelect(userId: string) {
    setSelectedUsers(p => p.includes(userId) ? p.filter(id => id !== userId) : [...p, userId]);
  }

  // Two ways in, as the feature needs: browse the people you are already
  // connected to, or search for someone by name.
  const myConnections = useConnections();
  const me = getUser();

  const connectionPeople: PersonResult[] = myConnections
    .filter(c => c.type === 'user')
    .map(c => {
      // Prefer the directory's copy, which carries a photo and city.
      const p = getProfile(c.id, c.name);
      return {
        id: c.id, name: c.name,
        photo: p?.photo, city: p?.city, state: p?.state,
        color: p?.color || c.color, initials: p?.initials || c.initials,
      };
    });

  const searchResultsPeople: PersonResult[] = inviteSearch.trim()
    ? searchPeople(inviteSearch, { excludeId: me.id })
        .filter(p => p.accountType !== 'church')
    : [];

  const connectionIds = new Set(connectionPeople.map(p => p.id));
  const connectionNames = new Set(connectionPeople.map(p => p.name));
  // Someone already in your connections should not appear twice; the list above
  // already offers them, and the search half is for finding new people.
  const newPeople = searchResultsPeople.filter(
    p => !connectionIds.has(p.id) && !connectionNames.has(p.name)
  );

  const shownPeople = inviteSearch.trim()
    ? [...connectionPeople.filter(p => p.name.toLowerCase().split(/\s+/)
         .some(w => w.startsWith(inviteSearch.trim().toLowerCase()))), ...newPeople]
    : connectionPeople;

  function handleSendInvites() {
    if (selectedUsers.length === 0) { Alert.alert(tx('Select someone'), tx('Please choose at least one person to invite.')); return; }
    const chosen = shownPeople.filter(p => selectedUsers.includes(p.id));
    const names = chosen.map(p => p.name);
    const title = fullEvent?.title || params.title || 'an event';

    // Two channels, because the list mixes two kinds of person. Anyone with an
    // account gets the invitation in their notifications, where it can be
    // tapped through to the event. The share sheet still opens afterwards: it
    // is the only thing that reaches someone who is not on FourCircle yet,
    // and it is how you invite the people who were never in this list at all.
    void sendEventInvites(params.id || '', title, chosen.map(p => p.id));

    setShowInviteModal(false);
    setSelectedUsers([]);
    setInviteSearch('');
    setTimeout(() => {
      Share.share({
        message: `I'd love for you to join me at ${title} on FourCircle.`
          + (names.length ? `\n\nFor: ${names.join(', ')}` : ''),
      }).catch(() => {});
    }, 350);
  }

  async function handleAddToCalendar() {
    // A calendar entry for an event you have no ticket to is a reminder to turn
    // up somewhere you cannot get in. The way out is offered rather than
    // described, since the register flow is one tap from here.
    if (!attending) {
      showConfirm({
        title: tx('Register first'),
        message: tx('Get a ticket for this event and it can go in your calendar.'),
        buttons: [
          { text: t('cancel'), style: 'cancel' },
          { text: t('register'), onPress: handleGetTicket },
        ],
      });
      return;
    }

    try {
      // The legacy entry point, explicitly. expo-calendar 57 kept these four
      // functions working from the package root but warns on every call,
      // because the root now points at a new object-oriented API. Naming
      // /legacy says which one this wants, and stops a future release —
      // where the root stops being the old API rather than merely warning —
      // from taking Add to Calendar with it.
      const Cal = await import('expo-calendar/legacy');
      const { status } = await Cal.requestCalendarPermissionsAsync();
      if (status !== 'granted') { Alert.alert(tx('Permission needed')); return; }
      const calendars = await Cal.getCalendarsAsync(Cal.EntityTypes.EVENT);
      const cal = calendars.find((c: any) => c.allowsModifications) || calendars[0];
      if (!cal) { Alert.alert(tx('No calendar found')); return; }
      await Cal.createEventAsync(cal.id, {
        title: (fullEvent?.title || params.title) || 'FourCircle Event',
        notes: params.description || '',
        location: (fullEvent?.location || params.location) || '',
        startDate: new Date(),
        endDate: new Date(Date.now() + 2 * 60 * 60 * 1000),
        timeZone: 'GMT',
      });
      // The app's own confirmation rather than Alert.alert, which is a white
      // system box in the middle of a screen that is not white. showConfirm is
      // what every other confirmation here uses, and it closes before running
      // onPress — so the Calendar app opens onto a dismissed sheet rather than
      // over one.
      showConfirm({
        title: tx('Added!'),
        message: tx('Event added to your calendar.'),
        buttons: [{
          text: tx('Open Calendar'),
          // calshow:// is the Calendar app. iOS only, which this app is.
          // Swallowed rather than surfaced: the event is already saved, and an
          // error about opening Calendar after being told it worked reads as
          // though the saving failed.
          onPress: () => { Linking.openURL('calshow://').catch(() => {}); },
        }],
      });
    } catch { Alert.alert(tx('Could not add to calendar.')); }
  }

  function handleGetTicket() {
    if (attending) { Alert.alert(tx('Already Attending'), "You already have a ticket for this event!"); return; }
    // Said here as well as on the server, which is where it is enforced. A
    // button that opens checkout and fails at the end is worse than one that
    // says why before you tap it.
    if (fullEvent && registrationClosed(fullEvent)) {
      Alert.alert(tx('Registration closed'), t('registrationClosedBody'));
      return;
    }
    router.push({ pathname: '/event-checkout', params: { id: params.id, title: (fullEvent?.title || params.title), date: (fullEvent?.date || params.date), location: (fullEvent?.location || params.location), price: (fullEvent?.price || params.price), type: (fullEvent?.type || params.type), organizer: params.organizer || '' } });
  }

  function handleDirections() {
    const q = encodeURIComponent((fullEvent?.location || params.location) || '');
    Linking.openURL('maps://?q=' + q).catch(() => Linking.openURL('https://maps.google.com/?q=' + q));
  }
  /**
   * The venue photo's own proportions.
   *
   * It was drawn in a fixed 220pt box with resizeMode="contain", which is
   * exactly what put the grey bars down either side: a wide photo in a tall
   * box leaves the box showing. Measuring the image and giving its container
   * the same shape means it fills the width with nothing cropped and nothing
   * left over.
   *
   * 16/9 until the measurement arrives, and for good if it never does -- the
   * layout settles once instead of jumping, and an unmeasurable photo still
   * gets a sensible box.
   */
  const venuePhotoUri = fullEvent?.venueLayoutImage;
  const [venueRatio, setVenueRatio] = useState(16 / 9);
  useEffect(() => {
    if (!venuePhotoUri) return;
    Image.getSize(venuePhotoUri, (w, h) => { if (w > 0 && h > 0) setVenueRatio(w / h); }, () => {});
  }, [venuePhotoUri]);

  // After the hooks, so the hook order never changes between renders.
  if (eventGone) {
    return <GoneNotice message={t('eventGone')} icon="calendar-outline" />;
  }

  return (
    <>
    <SafeAreaView style={s.root} edges={['top']}>
      {/* Above the photo, not on it.
          These three sat inside the banner as white icons over whatever the
          organiser had uploaded -- unreadable on a pale photo, and covering
          the part of the image people most want to see. A bar of its own
          costs 46pt and owes nothing to what is behind it. */}
      <View style={s.topBar}>
        <TouchableOpacity style={s.topBarBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={c.text} />
        </TouchableOpacity>
        <View style={s.topBarRight}>
          <TouchableOpacity style={s.topBarBtn} onPress={() => toggleSaveEvent(params.id || '')}>
            <Ionicons name={saved ? 'heart' : 'heart-outline'} size={21} color={saved ? c.red : c.text} />
          </TouchableOpacity>
          <TouchableOpacity style={s.topBarBtn} onPress={handleShare}>
            <Ionicons name="share-social-outline" size={21} color={c.text} />
          </TouchableOpacity>
          <TouchableOpacity
            style={s.topBarBtn}
            onPress={() => setShowReport(true)}
            accessibilityRole="button"
            accessibilityLabel={t('reportEvent')}
          >
            <Ionicons name="ellipsis-horizontal" size={21} color={c.text} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
            {...KEYBOARD_SCROLL_PROPS} showsVerticalScrollIndicator={false}>

        {/* Banner */}
        {fullEvent?.bannerImage ? (
          <TouchableOpacity activeOpacity={0.95} onPress={() => setShowFullPhoto(true)} style={s.banner}>
          <CroppedImage uri={fullEvent.bannerImage} crop={fullEvent.bannerCrop} style={{flex:1}}>
          </CroppedImage>
          </TouchableOpacity>
        ) : (
          <LinearGradient colors={fullEvent?.bannerColor || details.bannerColor} style={s.banner} start={{x:0,y:0}} end={{x:1,y:1}}>
          </LinearGradient>
        )}

        <View style={s.body}>

          <View style={{flexDirection:'row', gap:8, marginBottom:12}}>
            <View style={s.typePill}><Text style={s.typePillTxt}>{(fullEvent?.type || params.type)}</Text></View>
            {(fullEvent?.price || params.price) === 'Free'
              ? <View style={s.freePill}><Text style={s.freePillTxt}>{t('freeAdmission')}</Text></View>
              : (
                /* The ticket price, and nothing else.
                   This read "$2.00 · $3.24 total with fees", on the reasoning
                   that somebody deciding whether to come should see the
                   number their card will be charged. The owner's call is
                   that a price tag is a price, which is what every other
                   ticketing site shows; the fees and the total are itemised
                   at checkout, before anybody pays. */
                <View style={s.pricePill}>
                  <Text style={s.pricePillTxt}>{(fullEvent?.price || params.price)}</Text>
                </View>
              )
            }
          </View>
          <Text style={{fontFamily:'PlayfairDisplay_700Bold', fontSize:24, color: c.text, lineHeight:30, marginBottom:4}}>{(fullEvent?.title || params.title)}</Text>
          {!!fullEvent?.organizer && (
            <Text style={{fontSize:14, color: c.gold, fontWeight:'600', marginBottom:16}}>by {fullEvent.organizer}</Text>
          )}

          {/* What refunds look like here, before anybody taps through to pay.
              The terms ask for it on the event page as well as at checkout,
              and this is the screen where somebody decides. */}
          {!!fullEvent?.isPaid && (
            <View style={{marginBottom:16}}>
              <RefundPolicyNote policy={fullEvent.refundPolicy} />
            </View>
          )}

          {/* Date & Location */}
          <View style={s.infoCard}>
            <View style={s.infoRow}>
              <View style={s.infoIconWrap}><Ionicons name="calendar-outline" size={18} color={c.text} /></View>
              <View style={s.infoContent}>
                <Text style={s.infoLabel}>{t('dateAndTime')}</Text>
                <Text style={s.infoValue}>{(fullEvent?.date || params.date)}</Text>
              </View>
            </View>
            <View style={s.infoDivider} />
            <View style={s.infoRow}>
              <View style={s.infoIconWrap}><Ionicons name="location-outline" size={18} color={c.text} /></View>
              <View style={s.infoContent}>
                <Text style={s.infoLabel}>{t('location')}</Text>
                <Text style={s.infoValue}>{(fullEvent?.location || params.location)}</Text>

              </View>
              <TouchableOpacity style={s.dirBtn} onPress={handleDirections}>
                <Ionicons name="navigate" size={13} color="#fff" />
                <Text style={s.dirBtnTxt}>{t('directions')}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Venue.
              A heading and nothing else, because the Location row above
              already carries the name and the address: location is built as
              venueName + venueAddress + city + state, so printing them again
              here said the same thing twice, forty pixels apart, on a page
              that is meant to be short.
              What the photo lacked was a label. Without one nobody could
              tell whether they were looking at the building, a seating chart
              or stock art. That is all this is. */}
          {!!venuePhotoUri && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>{tx('Venue')}</Text>
              <View style={s.venueMapWrap}>
                <Image
                  source={{uri: venuePhotoUri}}
                  style={[s.venueMapImg, {aspectRatio: venueRatio}]}
                  resizeMode="cover"
                  accessibilityLabel={tx('Venue photo')}
                />
              </View>
            </View>
          )}

          {/* Summary */}
          <View style={s.section}>
            <Text style={s.sectionTitle}>{t('aboutEvent')}</Text>
            <Text style={s.summaryTxt}>{details.summary}</Text>
          </View>

          {/* Speakers */}
          {details.speakers.length > 0 && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>{t('speakersAndGuests')}</Text>
              <View style={s.speakersWrap}>
                {details.speakers.map((sp: any, i: number) => (
                  <View key={i} style={s.speakerCard}>
                    <View style={[s.speakerAvatar, {backgroundColor: sp.color}]}>
                      <Text style={s.speakerInitials}>{sp.initials}</Text>
                    </View>
                    <Text style={s.speakerName}>{sp.name}</Text>
                    <Text style={s.speakerRole}>{sp.role}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Experience */}
          {details.experience.length > 0 && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>{t('whatToExpect')}</Text>
            <View style={s.experienceCard}>
              {details.experience.map((item: string, i: number) => (
                <View key={i} style={[s.experienceRow, i < details.experience.length-1 && s.experienceBorder]}>
                  <View style={s.experienceDot} />
                  <Text style={s.experienceTxt}>{item}</Text>
                </View>
              ))}
            </View>
          </View>
          )}

          {/* The running order, which the organiser builds a row at a time
              in create-event and which had nowhere to appear. Times stay
              exactly as they were typed -- they are labels on a list, not
              instants, and nothing computes with them. */}
          {details.agenda.length > 0 && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>{tx('Event Schedule')}</Text>
              <View style={s.agendaCard}>
                {details.agenda.map((item: any, i: number) => (
                  <View key={i} style={[s.agendaRow, i < details.agenda.length-1 && s.noteBorder]}>
                    <Text style={s.agendaTime}>{item.time}</Text>
                    <Text style={s.agendaActivity}>{item.activity}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Audience */}
          {!!details.audience && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>{t('whoShouldAttend')}</Text>
              <View style={s.audienceCard}>
                <Ionicons name="people-outline" size={22} color={c.gold} />
                <Text style={s.audienceTxt}>{details.audience}</Text>
              </View>
            </View>
          )}

          {/* How to get there and how to get in. Both are questions asked
              on the way to a building, so they sit together and above the
              general notes. */}
          {(!!details.parking || !!details.venueInstructions) && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>{t('gettingThere')}</Text>
              <View style={s.notesCard}>
                {!!details.parking && (
                  <View style={[s.noteRow, !!details.venueInstructions && s.noteBorder]}>
                    <View style={s.noteIconWrap}>
                      <Ionicons name="car-outline" size={18} color={c.text} />
                    </View>
                    <View style={s.noteContent}>
                      <Text style={s.noteLabel}>{tx('Parking')}</Text>
                      <Text style={s.noteValue}>{details.parking}</Text>
                    </View>
                  </View>
                )}
                {!!details.venueInstructions && (
                  <View style={s.noteRow}>
                    <View style={s.noteIconWrap}>
                      <Ionicons name="enter-outline" size={18} color={c.text} />
                    </View>
                    <View style={s.noteContent}>
                      <Text style={s.noteLabel}>{tx('Venue Instructions')}</Text>
                      <Text style={s.noteValue}>{details.venueInstructions}</Text>
                    </View>
                  </View>
                )}
              </View>
            </View>
          )}

          {/* Notes. The loop here expected {icon,label,value} rows; the
              store has only ever held the one block of text somebody typed
              into "Any other information", so the loop could never have
              drawn it even once it was being read. */}
          {!!details.notes && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>{t('additionalInfo')}</Text>
              <Text style={s.summaryTxt}>{details.notes}</Text>
            </View>
          )}

          {/* Action buttons */}
          <View style={s.actionRow}>
            {/* Dimmed rather than disabled: it still takes the tap, and the
                tap is what explains why it is dimmed. A truly disabled button
                would say nothing at all. */}
            <TouchableOpacity style={[s.actionBtn, !attending && s.actionBtnMuted]} onPress={handleAddToCalendar}>
              <View style={s.actionBtnIcon}>
                <Ionicons name="calendar" size={20} color={attending ? c.text : c.textMuted} />
              </View>
              <Text style={[s.actionBtnTxt, !attending && { color: c.textMuted }]}>{t('calendar')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.actionBtn} onPress={handleInvite}>
              <View style={s.actionBtnIcon}><Ionicons name="person-add-outline" size={20} color={c.text} /></View>
              <Text style={s.actionBtnTxt}>{t('invite')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.actionBtn} onPress={handleShare}>
              <View style={s.actionBtnIcon}><Ionicons name="share-outline" size={20} color={c.text} /></View>
              <Text style={s.actionBtnTxt}>{t('share')}</Text>
            </TouchableOpacity>
          </View>

          {/* Get Ticket. Sold out is shown before the tap rather than after:
              letting someone fill in a card and then refusing them is a worse
              way to learn the room is full. Someone already holding a ticket
              still sees their own registered state. */}
          {/* An old link, a share, a notification tapped late. The event is
              gone from every list but the link still resolves, so it says so
              here rather than looking like an event anyone can still join. */}
          {isCancelled && (
            <View style={s.cancelledNote}>
              <Ionicons name="close-circle" size={16} color={c.red} />
              <Text style={s.cancelledNoteTxt}>{t('eventCancelledNote')}</Text>
            </View>
          )}
          {!isCancelled && !!remaining && remaining <= 10 && !attending && (
            <Text style={s.seatsLeft}>
              {remaining === 1 ? tx('1 seat left') : `${remaining} ${tx('seats left')}`}
            </Text>
          )}
          <TouchableOpacity
            style={[s.ticketBtn, attending && s.ticketBtnActive, (soldOut || isCancelled) && !attending && s.ticketBtnDisabled]}
            onPress={handleGetTicket}
            disabled={isCancelled || ((soldOut || closedForRegistration) && !attending)}
            activeOpacity={0.88}
          >
            <Ionicons
              name={isCancelled ? 'close-circle-outline'
                : attending ? 'checkmark-circle'
                : soldOut ? 'close-circle-outline' : 'ticket-outline'}
              size={22}
              color={c.onPrimary}
            />
            <Text style={s.ticketBtnTxt}>
              {isCancelled ? t('eventCancelled')
                : attending ? t('youreRegistered')
                : closedForRegistration ? t('registrationClosedShort')
                : soldOut ? t('soldOut') : t('register')}
            </Text>
          </TouchableOpacity>

        </View>
      </ScrollView>

      {/* Invite Modal */}
      {showInviteModal && (
        <View style={s.modalOverlay}>
          <TouchableOpacity style={s.modalBg} onPress={() => setShowInviteModal(false)} />
          <View style={s.inviteSheet}>
            <View style={s.inviteHdr}>
              <Text style={s.inviteTitle}>{t('inviteFriends')}</Text>
              <TouchableOpacity style={s.closeBtn} onPress={() => setShowInviteModal(false)}>
                <Ionicons name="close" size={20} color={c.text} />
              </TouchableOpacity>
            </View>
            <Text style={s.inviteSubtitle}>{(fullEvent?.title || params.title)}</Text>

            <View style={s.inviteSearchRow}>
              <Ionicons name="search" size={16} color={c.placeholder} />
              <TextInput
                style={s.inviteSearchInput}
                value={inviteSearch}
                onChangeText={setInviteSearch}
                placeholder={tx('Search by name')}
                placeholderTextColor={c.placeholder}
                autoCorrect={false}
                autoCapitalize="words"
              />
              {!!inviteSearch && (
                <TouchableOpacity onPress={() => setInviteSearch('')}>
                  <Ionicons name="close-circle" size={16} color={c.placeholder} />
                </TouchableOpacity>
              )}
            </View>

            <ScrollView style={s.inviteList} keyboardShouldPersistTaps="handled">
              {shownPeople.length === 0 ? (
                <View style={s.inviteEmpty}>
                  <Ionicons
                    name={inviteSearch.trim() ? 'search-outline' : 'people-outline'}
                    size={26}
                    color={c.textMuted}
                  />
                  <Text style={s.inviteEmptyTxt}>
                    {inviteSearch.trim()
                      ? tx('No one found by that name.')
                      : tx('You have no connections yet. Connect with people, or search for someone by name.')}
                  </Text>
                </View>
              ) : shownPeople.map(u => {
                const selected = selectedUsers.includes(u.id);
                const isConnection = connectionIds.has(u.id) || connectionNames.has(u.name);
                return (
                  <TouchableOpacity key={u.id} style={[s.inviteUserRow, selected && s.inviteUserRowSelected]} onPress={() => toggleUserSelect(u.id)}>
                    {u.photo ? (
                      <Image source={{uri: u.photo}} style={s.inviteAvatar} resizeMode="cover" />
                    ) : (
                      <View style={[s.inviteAvatar, {backgroundColor: u.color || c.navy, alignItems:'center', justifyContent:'center'}]}>
                        <Text style={s.inviteAvatarTxt}>{u.initials || u.name.slice(0,2).toUpperCase()}</Text>
                      </View>
                    )}
                    <View style={{flex:1, minWidth:0}}>
                      <Text style={s.inviteUserName} numberOfLines={1}>{u.name}</Text>
                      {/* City and state only: enough to tell two people with the
                          same name apart, and nothing a stranger should not see. */}
                      {!!(u.city && u.state) && (
                        <Text style={s.inviteUserMeta} numberOfLines={1}>{u.city}, {u.state}</Text>
                      )}
                    </View>
                    {isConnection && <Text style={s.inviteConnectedTag}>{tx('Connected')}</Text>}
                    <View style={[s.inviteCheck, selected && s.inviteCheckSelected]}>
                      {selected && <Ionicons name="checkmark" size={14} color={c.onPrimary} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity style={[s.sendInviteBtn, inviteSent && s.sendInviteBtnSent]} onPress={handleSendInvites}>
              <Ionicons name="send-outline" size={18} color={c.onPrimary} />
              <Text style={s.sendInviteTxt}>{tx('Send Invite') + (selectedUsers.length > 0 ? ' (' + selectedUsers.length + ')' : '')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      {/* Share Composer Modal */}
      <Modal visible={showShareComposer} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{flex:1,backgroundColor:c.card}} edges={['top']}>
          <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingVertical:14,borderBottomWidth:1,borderBottomColor:c.border}}>
            <TouchableOpacity onPress={() => { setShowShareComposer(false); setShareMessage(''); }}>
              <Text style={{fontSize:15,color:c.textMuted,fontWeight:'500'}}>{t('cancel')}</Text>
            </TouchableOpacity>
            <Text style={{fontSize:16,fontWeight:'700',color:c.text}}>{t('newPost')}</Text>
            <TouchableOpacity
              style={{backgroundColor:c.primary,borderRadius:100,paddingHorizontal:20,paddingVertical:9}}
              onPress={handlePostToFeed}
            >
              <Text style={{color:'#fff',fontSize:14,fontWeight:'700'}}>{t('share')}</Text>
            </TouchableOpacity>
          </View>
          <KeyboardScreen>
            <ScrollView contentContainerStyle={{paddingBottom:40}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={{flexDirection:'row',paddingHorizontal:16,paddingTop:16,paddingBottom:8}}>
                <View style={{alignItems:'center',marginRight:12}}>
                  <View style={{width:42,height:42,borderRadius:21,backgroundColor:c.primary,alignItems:'center',justifyContent:'center'}}>
                    <Ionicons name="person" size={18} color={c.onPrimary}/>
                  </View>
                  <View style={{width:2,flex:1,backgroundColor:c.border,marginTop:8,borderRadius:1}}/>
                </View>
                <View style={{flex:1}}>
                  <TextInput
                    style={{fontSize:16,color:c.text,minHeight:50,textAlignVertical:'top',marginBottom:10,lineHeight:24,paddingTop:4}}
                    placeholder={tx('Add your thoughts...')}
                    placeholderTextColor={c.placeholder}
                    value={shareMessage}
                    onChangeText={setShareMessage}
                    multiline
                    autoFocus
                  />
                  <View style={{borderWidth:1.5,borderColor:c.border,borderRadius:14,padding:12,marginBottom:10,backgroundColor:c.cardAlt}}>
                    <View style={{flexDirection:'row',alignItems:'center',gap:8,marginBottom:8}}>
                      <View style={{width:26,height:26,borderRadius:8,backgroundColor:c.primary,alignItems:'center',justifyContent:'center'}}>
                        <Ionicons name="calendar" size={14} color={c.gold}/>
                      </View>
                      <Text style={{flex:1,fontSize:14,fontWeight:'700',color:c.text}} numberOfLines={1}>{(fullEvent?.title || params.title)}</Text>
                    </View>
                    <View style={{flexDirection:'row',alignItems:'center',gap:6,marginBottom:4}}>
                      <Ionicons name="calendar-outline" size={11} color={c.textMuted}/>
                      <Text style={{fontSize:12,color:c.textMuted}}>{(fullEvent?.date || params.date)}</Text>
                    </View>
                    <View style={{flexDirection:'row',alignItems:'center',gap:6,marginBottom:8}}>
                      <Ionicons name="location-outline" size={11} color={c.textMuted}/>
                      <Text style={{fontSize:12,color:c.textMuted,flex:1}} numberOfLines={1}>{(fullEvent?.location || params.location)}</Text>
                    </View>
                    <View style={{borderTopWidth:1,borderTopColor:c.border,paddingTop:8}}>
                      <Text style={{fontSize:12,color:c.gold,fontWeight:'700'}}>{t('viewEventOnFourCircle')}</Text>
                    </View>
                  </View>
                </View>
              </View>

              <View style={{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:16,marginVertical:16}}>
                <View style={{flex:1,height:1,backgroundColor:c.border}}/>
                <Text style={{fontSize:12,color:c.textMuted}}>{tx('or share outside FourCircle')}</Text>
                <View style={{flex:1,height:1,backgroundColor:c.border}}/>
              </View>

              <View style={{flexDirection:'row',justifyContent:'space-around',paddingHorizontal:20,paddingBottom:20}}>
                <TouchableOpacity style={{alignItems:'center',gap:8}} onPress={() => {
                  const msg = buildEventShareText({ title: (fullEvent?.title || params.title) || '', date: (fullEvent?.date || params.date), location: (fullEvent?.location || params.location), eventId: params.id || (fullEvent?.title || params.title) || '' });
                  Linking.openURL('sms:&body=' + encodeURIComponent(msg)).catch(() => {});
                }}>
                  <View style={{width:54,height:54,borderRadius:16,backgroundColor:'#e8f8f0',alignItems:'center',justifyContent:'center'}}>
                    <Ionicons name="chatbubble-outline" size={22} color="#2ecc71"/>
                  </View>
                  <Text style={{fontSize:12,color:c.text,fontWeight:'600'}}>{t('messages')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={{alignItems:'center',gap:8}} onPress={() => {
                  const msg = buildEventShareText({ title: (fullEvent?.title || params.title) || '', date: (fullEvent?.date || params.date), location: (fullEvent?.location || params.location), eventId: params.id || (fullEvent?.title || params.title) || '' });
                  Linking.openURL('mailto:?subject=' + encodeURIComponent(String((fullEvent?.title || params.title) || '')) + '&body=' + encodeURIComponent(msg)).catch(() => {});
                }}>
                  <View style={{width:54,height:54,borderRadius:16,backgroundColor:'#eaf4fb',alignItems:'center',justifyContent:'center'}}>
                    <Ionicons name="mail-outline" size={22} color="#3498db"/>
                  </View>
                  <Text style={{fontSize:12,color:c.text,fontWeight:'600'}}>{t('email')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={{alignItems:'center',gap:8}} onPress={() => {
                  const t = (fullEvent?.title || params.title) || '';
                  const d = (fullEvent?.date || params.date) || '';
                  const l = (fullEvent?.location || params.location) || '';
                  const fullMsg = buildEventShareText({ title: t, date: d, location: l, eventId: params.id || t });
                  setShowShareComposer(false);
                  setTimeout(() => {
                    Share.share({ title: t, message: fullMsg }).catch(() => {});
                  }, 600);
                }}>
                  <View style={{width:54,height:54,borderRadius:16,backgroundColor:'#f5eefb',alignItems:'center',justifyContent:'center'}}>
                    <Ionicons name="share-social-outline" size={22} color="#9b59b6"/>
                  </View>
                  <Text style={{fontSize:12,color:c.text,fontWeight:'600'}}>{t('moreOptions')}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </KeyboardScreen>
        </SafeAreaView>
      </Modal>

      {/* Shared Toast */}
      {sharedToast && (
        <View style={{position:'absolute',bottom:40,left:16,right:16,backgroundColor:c.card,borderRadius:16,padding:16,flexDirection:'row',alignItems:'center',gap:12,shadowColor:'#000',shadowOffset:{width:0,height:8},shadowOpacity:0.15,shadowRadius:16,borderWidth:1,borderColor:c.border}}>
          <View style={{width:44,height:44,borderRadius:22,backgroundColor:'#e8f5e9',alignItems:'center',justifyContent:'center'}}>
            <Ionicons name="checkmark-circle" size={28} color={c.green} />
          </View>
          <Text style={{flex:1,fontSize:15,fontWeight:'700',color:c.text}}>{t('sharedToCommunity')}</Text>
          <TouchableOpacity onPress={() => setSharedToast(false)}>
            <Ionicons name="close" size={18} color={c.textMuted} />
          </TouchableOpacity>
        </View>
      )}
      {/* Share Composer Modal */}
      <Modal visible={showShareComposer} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{flex:1,backgroundColor:c.card}} edges={['top']}>
          <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingVertical:14,borderBottomWidth:1,borderBottomColor:c.border}}>
            <TouchableOpacity onPress={() => { setShowShareComposer(false); setShareMessage(''); }}>
              <Text style={{fontSize:15,color:c.textMuted,fontWeight:'500'}}>{t('cancel')}</Text>
            </TouchableOpacity>
            <Text style={{fontSize:16,fontWeight:'700',color:c.text}}>{t('newPost')}</Text>
            <TouchableOpacity
              style={{backgroundColor:c.primary,borderRadius:100,paddingHorizontal:20,paddingVertical:9}}
              onPress={handlePostToFeed}
            >
              <Text style={{color:'#fff',fontSize:14,fontWeight:'700'}}>{t('share')}</Text>
            </TouchableOpacity>
          </View>
          <KeyboardScreen>
            <ScrollView contentContainerStyle={{paddingBottom:40}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={{flexDirection:'row',paddingHorizontal:16,paddingTop:16,paddingBottom:8}}>
                <View style={{alignItems:'center',marginRight:12}}>
                  <View style={{width:42,height:42,borderRadius:21,backgroundColor:c.primary,alignItems:'center',justifyContent:'center'}}>
                    <Ionicons name="person" size={18} color={c.onPrimary}/>
                  </View>
                  <View style={{width:2,flex:1,backgroundColor:c.border,marginTop:8,borderRadius:1}}/>
                </View>
                <View style={{flex:1}}>
                  <TextInput
                    style={{fontSize:16,color:c.text,minHeight:50,textAlignVertical:'top',marginBottom:10,lineHeight:24,paddingTop:4}}
                    placeholder={tx('Add your thoughts...')}
                    placeholderTextColor={c.placeholder}
                    value={shareMessage}
                    onChangeText={setShareMessage}
                    multiline
                    autoFocus
                  />
                  <View style={{borderWidth:1.5,borderColor:c.border,borderRadius:14,padding:12,marginBottom:10,backgroundColor:c.cardAlt}}>
                    <View style={{flexDirection:'row',alignItems:'center',gap:8,marginBottom:8}}>
                      <View style={{width:26,height:26,borderRadius:8,backgroundColor:c.primary,alignItems:'center',justifyContent:'center'}}>
                        <Ionicons name="calendar" size={14} color={c.gold}/>
                      </View>
                      <Text style={{flex:1,fontSize:14,fontWeight:'700',color:c.text}} numberOfLines={1}>{(fullEvent?.title || params.title)}</Text>
                    </View>
                    <View style={{flexDirection:'row',alignItems:'center',gap:6,marginBottom:4}}>
                      <Ionicons name="calendar-outline" size={11} color={c.textMuted}/>
                      <Text style={{fontSize:12,color:c.textMuted}}>{(fullEvent?.date || params.date)}</Text>
                    </View>
                    <View style={{flexDirection:'row',alignItems:'center',gap:6,marginBottom:8}}>
                      <Ionicons name="location-outline" size={11} color={c.textMuted}/>
                      <Text style={{fontSize:12,color:c.textMuted,flex:1}} numberOfLines={1}>{(fullEvent?.location || params.location)}</Text>
                    </View>
                    <View style={{borderTopWidth:1,borderTopColor:c.border,paddingTop:8}}>
                      <Text style={{fontSize:12,color:c.gold,fontWeight:'700'}}>{t('viewEventOnFourCircle')}</Text>
                    </View>
                  </View>
                </View>
              </View>

              <View style={{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:16,marginVertical:16}}>
                <View style={{flex:1,height:1,backgroundColor:c.border}}/>
                <Text style={{fontSize:12,color:c.textMuted}}>{tx('or share outside FourCircle')}</Text>
                <View style={{flex:1,height:1,backgroundColor:c.border}}/>
              </View>

              <View style={{flexDirection:'row',justifyContent:'space-around',paddingHorizontal:20,paddingBottom:20}}>
                <TouchableOpacity style={{alignItems:'center',gap:8}} onPress={() => {
                  const msg = buildEventShareText({ title: (fullEvent?.title || params.title) || '', date: (fullEvent?.date || params.date), location: (fullEvent?.location || params.location), eventId: params.id || (fullEvent?.title || params.title) || '' });
                  Linking.openURL('sms:&body=' + encodeURIComponent(msg)).catch(() => {});
                }}>
                  <View style={{width:54,height:54,borderRadius:16,backgroundColor:'#e8f8f0',alignItems:'center',justifyContent:'center'}}>
                    <Ionicons name="chatbubble-outline" size={22} color="#2ecc71"/>
                  </View>
                  <Text style={{fontSize:12,color:c.text,fontWeight:'600'}}>{t('messages')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={{alignItems:'center',gap:8}} onPress={() => {
                  const msg = buildEventShareText({ title: (fullEvent?.title || params.title) || '', date: (fullEvent?.date || params.date), location: (fullEvent?.location || params.location), eventId: params.id || (fullEvent?.title || params.title) || '' });
                  Linking.openURL('mailto:?subject=' + encodeURIComponent(String((fullEvent?.title || params.title) || '')) + '&body=' + encodeURIComponent(msg)).catch(() => {});
                }}>
                  <View style={{width:54,height:54,borderRadius:16,backgroundColor:'#eaf4fb',alignItems:'center',justifyContent:'center'}}>
                    <Ionicons name="mail-outline" size={22} color="#3498db"/>
                  </View>
                  <Text style={{fontSize:12,color:c.text,fontWeight:'600'}}>{t('email')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={{alignItems:'center',gap:8}} onPress={() => {
                  const t = (fullEvent?.title || params.title) || '';
                  const d = (fullEvent?.date || params.date) || '';
                  const l = (fullEvent?.location || params.location) || '';
                  const fullMsg = buildEventShareText({ title: t, date: d, location: l, eventId: params.id || t });
                  setShowShareComposer(false);
                  setTimeout(() => {
                    Share.share({ title: t, message: fullMsg }).catch(() => {});
                  }, 600);
                }}>
                  <View style={{width:54,height:54,borderRadius:16,backgroundColor:'#f5eefb',alignItems:'center',justifyContent:'center'}}>
                    <Ionicons name="share-social-outline" size={22} color="#9b59b6"/>
                  </View>
                  <Text style={{fontSize:12,color:c.text,fontWeight:'600'}}>{t('moreOptions')}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </KeyboardScreen>
        </SafeAreaView>
      </Modal>

      {/* Shared Toast */}
      {sharedToast && (
        <View style={{position:'absolute',bottom:40,left:16,right:16,backgroundColor:c.card,borderRadius:16,padding:16,flexDirection:'row',alignItems:'center',gap:12,shadowColor:'#000',shadowOffset:{width:0,height:8},shadowOpacity:0.15,shadowRadius:16,borderWidth:1,borderColor:c.border}}>
          <View style={{width:44,height:44,borderRadius:22,backgroundColor:'#e8f5e9',alignItems:'center',justifyContent:'center'}}>
            <Ionicons name="checkmark-circle" size={28} color={c.green} />
          </View>
          <Text style={{flex:1,fontSize:15,fontWeight:'700',color:c.text}}>{t('sharedToCommunity')}</Text>
          <TouchableOpacity onPress={() => setSharedToast(false)}>
            <Ionicons name="close" size={18} color={c.textMuted} />
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>

      {/*
        Reporting an event.

        Events are created by anyone with an account, which makes them user
        content in the sense App Store guideline 1.2 means: there has to be a
        way to object to one, and objecting has to take it out of the
        objector's own app rather than only filing a note. Posts have had this
        since the start; events had the table column and the api and no button.

        The reasons and their translations are the post sheet's, reused
        deliberately — two lists of reasons drift apart and then a report means
        a different thing depending on where it was filed.
      */}
      <Modal visible={showReport} transparent animationType="fade" onRequestClose={() => setShowReport(false)}>
        <TouchableOpacity style={{flex:1,backgroundColor:c.overlay,justifyContent:'flex-end'}} activeOpacity={1} onPress={() => setShowReport(false)}>
          <View style={{backgroundColor:c.card,borderTopLeftRadius:24,borderTopRightRadius:24,paddingTop:8,paddingBottom:32}}>
            <View style={{width:36,height:4,borderRadius:2,backgroundColor:c.border,alignSelf:'center',marginVertical:10}}/>
            <Text style={{fontSize:17,fontWeight:'700',color:c.text,textAlign:'center',marginBottom:4}}>{t('reportEvent')}</Text>
            <Text style={{fontSize:13,color:c.textMuted,textAlign:'center',marginBottom:14,paddingHorizontal:24}}>{t('whyReportingEvent')}</Text>
            {[
              {id:'spam', label:'Spam'},
              {id:'harassment', label:'Harassment or bullying'},
              {id:'inappropriate', label:'Inappropriate content'},
              {id:'misleading', label:'False or misleading information'},
              {id:'hate_speech', label:'Hate speech'},
              {id:'other', label:'Other'},
            ].map(reason => (
              <TouchableOpacity key={reason.id} style={{paddingHorizontal:20,paddingVertical:14,borderTopWidth:1,borderTopColor:c.rowBorder}} onPress={() => {
                const id = params.id || '';
                setShowReport(false);
                void submitReport({
                  targetType: 'event',
                  targetId: id,
                  reason: reason.label,
                  targetAuthor: fullEvent?.organizer || params.organizer,
                  // What was reported, in the words it was reported for. An
                  // organiser who edits or deletes the event afterwards would
                  // otherwise take the evidence with them.
                  snapshot: [
                    fullEvent?.title || params.title,
                    fullEvent?.organizer || params.organizer,
                    fullEvent?.date || params.date,
                    fullEvent?.location || params.location,
                    fullEvent?.description || params.description,
                  ].filter(Boolean).join('\n'),
                });
                hideEvent(id);
                showToast(tx('Reported'), tx("Thanks for telling us. You won't see this event again."), 'info');
                router.back();
              }}>
                <Text style={{fontSize:15,color:c.text}}>{tx(reason.label)}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={{flexDirection:'row',alignItems:'center',justifyContent:'center',paddingVertical:16,marginTop:4}} onPress={() => setShowReport(false)}>
              <Text style={{fontSize:15,fontWeight:'600',color:c.textMuted}}>{t('cancel')}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal visible={showFullPhoto} transparent animationType="fade" onRequestClose={() => setShowFullPhoto(false)}>
        <View style={{flex:1, backgroundColor:'rgba(0,0,0,0.95)', justifyContent:'center', alignItems:'center'}}>
          <TouchableOpacity
            style={{position:'absolute', top:60, right:20, zIndex:1, width:40, height:40, borderRadius:20, backgroundColor:'rgba(255,255,255,0.2)', alignItems:'center', justifyContent:'center'}}
            onPress={() => setShowFullPhoto(false)}
          >
            <Ionicons name="close" size={24} color={c.onPrimary} />
          </TouchableOpacity>
          {!!fullEvent?.bannerImage && (
            <Image source={{uri: fullEvent.bannerImage}} style={{width:'100%', height:'80%'}} resizeMode="contain" />
          )}
        </View>
      </Modal>
    </>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root:{flex:1,backgroundColor:c.card},
  // See the note on cardBanner in events.tsx: the whole flyer, with the
  // background filling whatever contain leaves over.
  // Same as the cards: the background existed only to be seen through the
  // gaps "contain" left. The gradient shown when an event has no photo
  // paints over this anyway, so nothing about that case changes.
  banner:{aspectRatio:16/9,justifyContent:'flex-start',padding:16},
  // marginHorizontal:16 used to sit on top of body's own 16pt padding, so
  // the photo was inset twice and came out narrower than everything around
  // it. The section provides the inset now.
  venueMapWrap:{borderRadius:14,overflow:'hidden',
    borderWidth:1,borderColor:c.border,backgroundColor:c.cardAlt},
  // No height: the aspect ratio is measured from the photo and passed in.
  venueMapImg:{width:'100%'},
  topBar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',
    paddingHorizontal:10,paddingVertical:4,backgroundColor:c.bg},
  topBarRight:{flexDirection:'row',alignItems:'center',gap:2},
  topBarBtn:{width:40,height:40,borderRadius:20,alignItems:'center',justifyContent:'center'},
  bannerBottom:{gap:8},
  typePill:{alignSelf:'flex-start',backgroundColor:c.primary,borderRadius:100,paddingHorizontal:12,paddingVertical:5},
  typePillTxt:{color:c.onPrimary,fontSize:12,fontWeight:'700'},
  bannerTitle:{fontFamily:'PlayfairDisplay_700Bold',fontSize:26,color:c.onPrimary,lineHeight:32},
  freePill:{alignSelf:'flex-start',backgroundColor:c.green,borderRadius:100,paddingHorizontal:12,paddingVertical:5},
  freePillTxt:{color:c.onPrimary,fontSize:13,fontWeight:'600'},
  pricePill:{alignSelf:'flex-start',backgroundColor:'#e67e22',borderRadius:100,paddingHorizontal:12,paddingVertical:5},
  pricePillTxt:{color:c.onPrimary,fontSize:13,fontWeight:'600'},
  body:{padding:16},
  infoCard:{borderWidth:1,borderColor:c.border,borderRadius:16,overflow:'hidden',marginBottom:20},
  infoRow:{flexDirection:'row',alignItems:'center',paddingHorizontal:16,paddingVertical:14,gap:12},
  infoDivider:{height:1,backgroundColor:c.cardAlt,marginLeft:62},
  infoIconWrap:{width:36,height:36,borderRadius:10,backgroundColor:c.cardAlt,alignItems:'center',justifyContent:'center'},
  infoContent:{flex:1},
  infoLabel:{fontSize:11,color:c.textMuted,fontWeight:'600',textTransform:'uppercase',letterSpacing:0.4,marginBottom:2},
  infoValue:{fontSize:14,color:c.text,fontWeight:'500'},
  dirBtn:{flexDirection:'row',alignItems:'center',gap:5,backgroundColor:c.primary,borderRadius:100,paddingHorizontal:14,paddingVertical:8},
  dirBtnTxt:{color:'#fff',fontSize:12,fontWeight:'700'},
  section:{marginBottom:20},
  sectionTitle:{fontSize:17,fontWeight:'700',color:c.text,marginBottom:12},
  summaryTxt:{fontSize:15,color:c.textSecondary,lineHeight:24},
  speakersWrap:{flexDirection:'row',flexWrap:'wrap',gap:12},
  speakerCard:{alignItems:'center',gap:8,width:100},
  speakerAvatar:{width:64,height:64,borderRadius:32,alignItems:'center',justifyContent:'center'},
  speakerInitials:{color:c.onPrimary,fontWeight:'700',fontSize:20},
  speakerName:{fontSize:13,fontWeight:'700',color:c.text,textAlign:'center'},
  speakerRole:{fontSize:11,color:c.textMuted,textAlign:'center'},
  experienceCard:{borderWidth:1,borderColor:c.border,borderRadius:16,overflow:'hidden'},
  experienceRow:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:16,paddingVertical:13},
  experienceBorder:{borderBottomWidth:1,borderBottomColor:c.cardAlt},
  experienceDot:{width:8,height:8,borderRadius:4,backgroundColor:c.gold},
  experienceTxt:{fontSize:14,color:c.text,flex:1},
  audienceCard:{flexDirection:'row',alignItems:'center',gap:12,borderWidth:1,borderColor:c.border,borderRadius:16,padding:16,backgroundColor:c.cardAlt},
  audienceTxt:{fontSize:15,color:c.text,fontWeight:'600',flex:1},
  notesCard:{borderWidth:1,borderColor:c.border,borderRadius:16,overflow:'hidden'},
  agendaCard:{borderWidth:1,borderColor:c.border,borderRadius:16,overflow:'hidden'},
  agendaRow:{flexDirection:'row',alignItems:'flex-start',gap:12,paddingHorizontal:16,paddingVertical:13},
  agendaTime:{fontSize:13,fontWeight:'700',color:c.gold,width:78},
  agendaActivity:{fontSize:14,color:c.text,flex:1},
  noteRow:{flexDirection:'row',alignItems:'center',paddingHorizontal:16,paddingVertical:14,gap:12},
  noteBorder:{borderBottomWidth:1,borderBottomColor:c.cardAlt},
  noteIconWrap:{width:36,height:36,borderRadius:10,backgroundColor:c.cardAlt,alignItems:'center',justifyContent:'center'},
  noteContent:{flex:1},
  noteLabel:{fontSize:11,color:c.textMuted,fontWeight:'600',textTransform:'uppercase',letterSpacing:0.4,marginBottom:2},
  noteValue:{fontSize:14,color:c.text,fontWeight:'500'},
  actionRow:{flexDirection:'row',gap:10,marginBottom:16},
  actionBtn:{flex:1,alignItems:'center',gap:6,borderWidth:1.5,borderColor:c.border,borderRadius:14,paddingVertical:14},
  actionBtnIcon:{width:40,height:40,borderRadius:12,backgroundColor:c.cardAlt,alignItems:'center',justifyContent:'center'},
  actionBtnTxt:{fontSize:12,fontWeight:'700',color:c.text},
  actionBtnMuted:{opacity:0.55},
  ticketBtn:{backgroundColor:c.primary,borderRadius:16,paddingVertical:16,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10,shadowColor:c.navy,shadowOffset:{width:0,height:4},shadowOpacity:0.3,shadowRadius:8},
  ticketBtnActive:{backgroundColor:c.green},
  ticketBtnDisabled:{opacity:0.45},
  seatsLeft:{fontSize:13,fontWeight:'700',color:c.red,textAlign:'center',marginBottom:8},
  cancelledNote:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,marginBottom:10},
  cancelledNoteTxt:{fontSize:14,fontWeight:'700',color:c.red},
  ticketBtnTxt:{color:c.onPrimary,fontSize:16,fontWeight:'700'},
  modalOverlay:{position:'absolute',top:0,left:0,right:0,bottom:0,justifyContent:'flex-end'},
  modalBg:{position:'absolute',top:0,left:0,right:0,bottom:0,backgroundColor:'rgba(0,0,0,0.5)'},
  inviteSheet:{backgroundColor:c.card,borderTopLeftRadius:28,borderTopRightRadius:28,padding:20,maxHeight:'80%'},
  inviteHdr:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:4},
  inviteTitle:{fontSize:20,fontWeight:'700',color:c.text},
  closeBtn:{width:32,height:32,borderRadius:16,backgroundColor:c.cardAlt,alignItems:'center',justifyContent:'center'},
  inviteSubtitle:{fontSize:13,color:c.gold,fontWeight:'600',marginBottom:16},
  inviteSearchRow:{flexDirection:'row',alignItems:'center',gap:8,backgroundColor:c.inputBg,borderRadius:12,paddingHorizontal:12,paddingVertical:10,marginTop:12,marginBottom:4},
  inviteSearchInput:{flex:1,fontSize:15,color:c.text,padding:0},
  inviteList:{maxHeight:320},
  inviteEmpty:{alignItems:'center',gap:10,paddingVertical:30,paddingHorizontal:20},
  inviteEmptyTxt:{fontSize:13,color:c.textMuted,textAlign:'center',lineHeight:19},
  inviteUserMeta:{fontSize:12,color:c.textMuted,marginTop:1},
  inviteConnectedTag:{fontSize:10,fontWeight:'700',color:c.gold,letterSpacing:0.4,textTransform:'uppercase'},
  inviteUserRow:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:12,borderBottomWidth:1,borderBottomColor:c.border},
  inviteUserRowSelected:{backgroundColor:'rgba(201,169,110,0.05)'},
  inviteAvatar:{width:42,height:42,borderRadius:21,alignItems:'center',justifyContent:'center'},
  inviteAvatarTxt:{color:c.onPrimary,fontWeight:'700',fontSize:14},
  inviteUserName:{fontSize:15,color:c.text,fontWeight:'500'},
  inviteCheck:{width:24,height:24,borderRadius:12,borderWidth:1.5,borderColor:c.placeholder,alignItems:'center',justifyContent:'center'},
  inviteCheckSelected:{backgroundColor:c.primary,borderColor:c.primary},
  sendInviteBtn:{backgroundColor:c.primary,borderRadius:16,paddingVertical:15,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,marginTop:16},
  sendInviteBtnSent:{backgroundColor:c.green},
  sendInviteTxt:{color:c.onPrimary,fontSize:15,fontWeight:'700'},
});
