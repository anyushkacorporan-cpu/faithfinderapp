import { useState, useCallback, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet,
  Switch, Alert, Image, Platform, Modal
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useThemeColors, ThemeColors } from '../src/lib/theme';
import { addEvent, formatPrice, Currency, RefundPolicy } from '../src/lib/eventsStore';
import { getUser } from '../src/lib/userStore';
import { useTranslation } from '../src/lib/i18n';
import { suggestAddresses, resolveAddress, newSessionToken, AddressSuggestion } from '../src/lib/addressAutocomplete';

import { KeyboardScreen, KEYBOARD_SCROLL_PROPS } from '../src/components/KeyboardScreen';
import { priceBreakdown, platformFeePerTicket, organizerPayoutPerTicket } from '../src/lib/ticketPricing';
import { fetchPayoutStatus } from '../src/lib/connectApi';
import { useConfirm } from '../src/components/Confirm';
const EVENT_TYPES = ['Conference','Festival','Workshop','Revival','Service','Concert','Retreat','Other'];
const SPEAKER_COLORS = ['#667eea','#f093fb','#4facfe','#43e97b','#fa709a','#c9a96e'];
const RECURRENCE_OPTIONS = [
  { id:'once', label:'One-Time' },
  { id:'weekly', label:'Weekly' },
  { id:'biweekly', label:'Bi-Weekly' },
  { id:'monthly', label:'Monthly' },
  { id:'yearly', label:'Yearly' },
];
const VENUE_TYPES = [
  { id:'in-person', label:'In-Person', icon:'location-outline' },
  { id:'online', label:'Online', icon:'wifi-outline' },
  { id:'hybrid', label:'Hybrid', icon:'git-merge-outline' },
];
const PLATFORMS = ['Zoom','YouTube Live','Facebook Live','Church Streaming','Vimeo','Other'];
const STEPS = ['Basics','Details','Venue','Agenda','Tickets'];
const GRADIENT_COLORS: Record<string,[string,string]> = {
  Conference:['#667eea','#764ba2'],
  Festival:['#f093fb','#f5576c'],
  Workshop:['#4facfe','#00f2fe'],
  Revival:['#43e97b','#38f9d7'],
  Service:['#fa709a','#fee140'],
  Concert:['#c9a96e','#1a1a2e'],
  Retreat:['#0f3460','#1a1a2e'],
  Other:['#1a1a2e','#2d2240'],
};

function formatDate(d: Date) {
  return d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'});
}
function formatTime(d: Date) {
  return d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',hour12:true});
}

export default function CreateEventScreen() {
  const c = useThemeColors();
  const s = makeStyles(c);
  const { t, tx } = useTranslation();
  const { showConfirm } = useConfirm();
  const user = getUser();
  const [step, setStep] = useState(0);

  // Basic
  const [title, setTitle] = useState('');
  const [organizer, setOrganizer] = useState(
    user.accountType==='church'?(user.churchName||''):((user.firstName||'')+' '+(user.lastName||'')).trim()
  );
  const [eventType, setEventType] = useState('');
  const [showTypes, setShowTypes] = useState(false);
  const [recurrence, setRecurrence] = useState('once');
  const [bannerImage, setBannerImage] = useState('');

  // Date/Time pickers
  const [startDate, setStartDate] = useState<Date|null>(null);
  const [startTime, setStartTime] = useState<Date|null>(null);
  const [endDate, setEndDate] = useState<Date|null>(null);
  const [endTime, setEndTime] = useState<Date|null>(null);
  const [pickerMode, setPickerMode] = useState<'date'|'time'>('date');
  const [pickerTarget, setPickerTarget] = useState<'startDate'|'startTime'|'endDate'|'endTime'|'closeDate'|'closeTime'>('startDate');
  const [showPicker, setShowPicker] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());

  // Details
  const [summary, setSummary] = useState('');
  const [experience, setExperience] = useState('');
  const [audience, setAudience] = useState('');
  const [speakers, setSpeakers] = useState<{name:string;role:string}[]>([]);
  const [speakerName, setSpeakerName] = useState('');
  const [speakerRole, setSpeakerRole] = useState('');
  const [notes, setNotes] = useState('');

  // Venue
  const [venueType, setVenueType] = useState('in-person');
  const [venueName, setVenueName] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [zip, setZip] = useState('');

  // Address autocomplete. The session token is created on the first keystroke
  // and cleared when a suggestion is taken, so Google bills the whole exchange
  // - every keystroke plus the details lookup - as one session rather than as
  // a request per character.
  const [addrSuggestions, setAddrSuggestions] = useState<AddressSuggestion[]>([]);
  const [addrLoading, setAddrLoading] = useState(false);
  const addrSession = useRef<string | null>(null);
  const addrTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Rising number, so a slow response for an earlier query cannot overwrite the
  // suggestions for a later one.
  const addrSeq = useRef(0);

  function onAddressChange(text: string) {
    setVenueAddress(text);
    setErrors(e => ({ ...e, venueAddress: '' }));
    if (addrTimer.current) clearTimeout(addrTimer.current);
    if (text.trim().length < 3) { setAddrSuggestions([]); setAddrLoading(false); return; }
    if (!addrSession.current) addrSession.current = newSessionToken();
    setAddrLoading(true);
    // Wait for a pause in typing: a request per character would be both slow
    // and, without this, a lot of requests.
    addrTimer.current = setTimeout(async () => {
      const seq = ++addrSeq.current;
      const results = await suggestAddresses(text, addrSession.current!);
      if (seq !== addrSeq.current) return; // a newer query has since been sent
      setAddrSuggestions(results);
      setAddrLoading(false);
    }, 350);
  }

  async function onPickAddress(sug: AddressSuggestion) {
    setAddrSuggestions([]);
    setAddrLoading(false);
    if (addrTimer.current) clearTimeout(addrTimer.current);
    setVenueAddress(sug.main);
    const token = addrSession.current || newSessionToken();
    const resolved = await resolveAddress(sug.placeId, token);
    // Selecting closes the session either way; the next edit starts a new one.
    addrSession.current = null;
    if (!resolved) return;
    // Only fill what came back. A blank from Google should not wipe something
    // the person already typed.
    if (resolved.street) setVenueAddress(resolved.street);
    if (resolved.city) setCity(resolved.city);
    if (resolved.state) setStateName(resolved.state);
    if (resolved.zip) setZip(resolved.zip);
  }
  const [parking, setParking] = useState('');
  const [venueInstructions, setVenueInstructions] = useState('');
  const [liveStreamUrl, setLiveStreamUrl] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [platform, setPlatform] = useState('');
  const [showPlatforms, setShowPlatforms] = useState(false);
  const [venueLayoutImage, setVenueLayoutImage] = useState('');
  // The organiser's own earlier cutoff. Off by default: paid events already
  // close at the start and free ones at the end, which is right for most.
  const [closeEarly, setCloseEarly] = useState(false);
  const [closeAt, setCloseAt] = useState<Date|null>(null);

  // Agenda
  const [agendaItems, setAgendaItems] = useState<{time:string;activity:string}[]>([]);
  const [agendaTime, setAgendaTime] = useState('');
  const [agendaActivity, setAgendaActivity] = useState('');

  // Tickets
  const [isPaid, setIsPaid] = useState(false);
  // Whether this organiser can actually be paid. Checked when they choose a
  // paid event rather than when they publish, because the answer takes them
  // off to Stripe for a few minutes and that is better learned before the
  // rest of the form is filled in than after.
  const [payoutsReady, setPayoutsReady] = useState<boolean | null>(null);
  // Standard by default: the middle of the three, and the one a buyer is
  // least surprised by. A default of 'none' would make every organiser who
  // never looked at this field the strictest kind.
  const [refundPolicy, setRefundPolicy] = useState<RefundPolicy>('standard');
  // Required before a paid event can be published. Not remembered between
  // events: agreeing once to terms that govern other people's money is not
  // the same as agreeing each time it applies.
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [ticketPrice, setTicketPrice] = useState('');
  const [capacity, setCapacity] = useState('');
  // USD only, per the ticketing terms. This used to default to the organiser's
  // own currency and offer a CAD option beside it; the terms say one currency,
  // and an organiser in Canada pricing in CAD would be selling under terms
  // written for dollars.
  const currency: Currency = 'USD';
  const [showPreview, setShowPreview] = useState(false);

  const [errors, setErrors] = useState<Record<string,string>>({});
  const [submitting, setSubmitting] = useState(false);

  const price = parseFloat(ticketPrice)||0;
  // The organiser's side of the same calculation the buyer sees at checkout.
  // Their payout is the price itself — the fees are added on top for the
  // buyer, not taken out of what the organiser asked for.
  const buyerPays = isPaid ? priceBreakdown(price, 1).total : 0;
  const platformFee = isPaid ? platformFeePerTicket(price) : 0;
  const creatorPayout = isPaid ? organizerPayoutPerTicket(price) : 0;

  const displayDate = startDate
    ? (endDate && endDate.toDateString()!==startDate.toDateString()
        ? startDate.toLocaleDateString('en-US',{month:'short',day:'numeric'})+' – '+formatDate(endDate)
        : formatDate(startDate))
    : '';
  const displayTime = startTime
    ? formatTime(startTime) + (endTime ? ' – '+formatTime(endTime) : '')
    : '';
  const displayLocation = [venueName, venueAddress, city, stateName].filter(Boolean).join(', ') ||
    (venueType==='online' ? (platform||'Online Event') : '');
  const gradient = GRADIENT_COLORS[eventType] || GRADIENT_COLORS['Other'];

  function openPicker(target: typeof pickerTarget) {
    const mode = target.includes('Time') ? 'time' : 'date';
    setPickerTarget(target);
    setPickerMode(mode);
    const current = target==='startDate'?startDate:target==='startTime'?startTime:target==='endDate'?endDate:target==='endTime'?endTime:closeAt ?? startDate;
    setTempDate(current||new Date());
    setShowPicker(true);
  }

  function handlePickerChange(_: any, selected?: Date) {
    if (Platform.OS==='android') setShowPicker(false);
    if (!selected) return;
    setTempDate(selected);
  }

  function confirmPicker() {
    if (pickerTarget==='startDate') setStartDate(tempDate);
    else if (pickerTarget==='startTime') setStartTime(tempDate);
    else if (pickerTarget==='endDate') setEndDate(tempDate);
    else if (pickerTarget==='endTime') setEndTime(tempDate);
    else if (pickerTarget==='closeDate') {
      // Keep whatever time was already chosen when only the day moves.
      const next = new Date(tempDate);
      if (closeAt) next.setHours(closeAt.getHours(), closeAt.getMinutes(), 0, 0);
      setCloseAt(next);
    }
    else if (pickerTarget==='closeTime') {
      const next = new Date(closeAt ?? startDate ?? tempDate);
      next.setHours(tempDate.getHours(), tempDate.getMinutes(), 0, 0);
      setCloseAt(next);
    }
    setShowPicker(false);
  }

  async function handlePickBanner() {
    const {status} = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status!=='granted') { Alert.alert(tx('Permission needed')); return; }
    const result = await ImagePicker.launchImageLibraryAsync({quality:0.8,aspect:[16,9],allowsEditing:true});
    if (!result.canceled) setBannerImage(result.assets[0].uri);
  }

  async function handlePickVenueLayout() {
    const {status} = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status!=='granted') { Alert.alert(tx('Permission needed')); return; }
    // allowsEditing is off here, unlike the banner. On iOS it opens a square
    // crop box with no way out of it, so a seating chart or a floor plan was
    // being trimmed to a square before it ever reached the preview — which is
    // most of why it looked wrong. A map has to arrive whole.
    const result = await ImagePicker.launchImageLibraryAsync({quality:0.8});
    if (!result.canceled) setVenueLayoutImage(result.assets[0].uri);
  }

  function addSpeaker() {
    if (!speakerName.trim()) return;
    setSpeakers(p=>[...p,{name:speakerName.trim(),role:speakerRole.trim()||'Speaker'}]);
    setSpeakerName(''); setSpeakerRole('');
  }

  function addAgendaItem() {
    if (!agendaTime.trim()||!agendaActivity.trim()) return;
    setAgendaItems(p=>[...p,{time:agendaTime.trim(),activity:agendaActivity.trim()}]);
    setAgendaTime(''); setAgendaActivity('');
  }

  function validate(s: number) {
    const e: Record<string,string> = {};
    if (s===0) {
      if (!title.trim()) e.title='Required';
      if (!eventType) e.eventType='Required';
      if (!startDate) e.startDate='Required';
    }
    if (s===2 && venueType!=='online' && !venueAddress.trim()) e.venueAddress='Required';
    if (s===4 && isPaid && price<=0) e.ticketPrice='Enter valid price';
    if (s===4 && isPaid && !agreedTerms) e.agreedTerms='Required';
    setErrors(e);
    return Object.keys(e).length===0;
  }

  function nextStep() { if (validate(step)) setStep(s=>Math.min(s+1,STEPS.length-1)); }
  function prevStep() { setStep(s=>Math.max(s-1,0)); }

  async function handlePublish(draft=false) {
    if (!validate(step)) return;
    setSubmitting(true);
    await new Promise(r=>setTimeout(r,600));
    const location = displayLocation;
    addEvent({
      status: draft?'draft':'upcoming',
      capacity: Math.max(0, parseInt(capacity, 10) || 0),
      currency,
      title:title.trim(),
      description:summary.trim(),
      summary:summary.trim(),
      organizer:organizer.trim(),
      date:displayDate,
      time:displayTime,
      endTime:endTime?formatTime(endTime):'',
      location,
      city:city.trim(),
      state:stateName.trim(),
      zip:zip.trim(),
      type:eventType,
      price:isPaid?formatPrice(price, currency):'Free',
      refundPolicy: isPaid ? refundPolicy : 'none',
      // A real instant, beside the text. The end time if one was given, the
      // start otherwise — an event with no end is over when it began as far
      // as a payout is concerned, which is late rather than early.
      endsAt: (() => {
        const day = endDate ?? startDate;
        if (!day) return undefined;
        const clock = endTime ?? startTime;
        const at = new Date(day);
        if (clock) at.setHours(clock.getHours(), clock.getMinutes(), 0, 0);
        else at.setHours(23, 59, 0, 0);
        return at.toISOString();
      })(),
      // Which clock the times above were read off. ends_at is a real instant
      // and this is the only record of what it meant: an organiser in Los
      // Angeles setting up an event in New York produces one three hours out,
      // and without this there is no way to tell afterwards, let alone fix it.
      // Taken from the device rather than asked for — an organiser creates an
      // event where they are, and an online event has no venue zone at all.
      // The start as a real instant. The event has never had one — ends_at was
      // added for the payout hold and the start lived only in `time`, free
      // text — so "registration closes when it starts" had nothing to compare
      // against.
      startsAt: (() => {
        if (!startDate) return undefined;
        const at = new Date(startDate);
        if (startTime) at.setHours(startTime.getHours(), startTime.getMinutes(), 0, 0);
        else at.setHours(0, 0, 0, 0);
        return at.toISOString();
      })(),
      registrationClosesAt: closeEarly && closeAt ? closeAt.toISOString() : undefined,
      timezone: (() => {
        try { return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined; }
        catch { return undefined; }
      })(),
      isPaid,
      ticketPrice:price,
      bannerImage:bannerImage||undefined,
      venueLayoutImage:venueLayoutImage||undefined,
      speakers:speakers.map((sp,i)=>({
        ...sp,
        initials:sp.name.split(' ').map((w:string)=>w[0]).join('').toUpperCase().slice(0,2),
        color:SPEAKER_COLORS[i%SPEAKER_COLORS.length],
      })),
      agenda:agendaItems,
      experience:experience.split('\n').filter((l:string)=>l.trim()),
      audience:audience.trim()||'All are welcome',
      venueType:venueType as any,
      venueName:venueName.trim(),
      venueAddress:venueAddress.trim(),
      venueInstructions:venueInstructions.trim(),
      parking:parking.trim(),
      liveStreamUrl:liveStreamUrl.trim(),
      meetingUrl:meetingUrl.trim(),
      platform:platform.trim(),
      hasLiveStream:venueType==='online'||venueType==='hybrid',
      recurrence:recurrence as any,
      notes:notes.trim(),
    });
    setSubmitting(false);
    if (draft) {
      Alert.alert(tx('Saved as Draft'), tx('Find it in Settings → My Events'),[{text:'OK',onPress:()=>router.back()}]);
    } else {
      // The app's own confirmation rather than the system one. A native alert
      // is the operating system speaking; the moment an event goes live is the
      // app's to mark. "is now live" was also the last English left in this
      // sentence — the title and the button were already translated around it.
      showConfirm({
        title: tx('Event Published! 🎉'),
        message: `"${title}" ${tx('is now live.')}`,
        buttons: [
          { text: tx('View Events'), onPress: () => router.replace('/(tabs)/events') },
        ],
      });
    }
  }

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      {/* Header */}
      <View style={s.hdr}>
        <TouchableOpacity style={s.backBtn} onPress={()=>step===0?router.back():prevStep()}>
          <Ionicons name="arrow-back" size={20} color={c.text} />
        </TouchableOpacity>
        <Text style={s.hdrTitle}>{t('createEventTitle')}</Text>
        <View style={s.hdrRight}>
          <TouchableOpacity style={s.previewIconBtn} onPress={()=>setShowPreview(true)}>
            <Ionicons name="eye-outline" size={20} color={c.gold} />
          </TouchableOpacity>
          <TouchableOpacity onPress={()=>handlePublish(true)}>
            <Text style={s.draftTxt}>{t('draft')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Step indicator */}
      <View style={s.stepsRow}>
        {STEPS.map((label,i)=>(
          <TouchableOpacity key={i} style={s.stepWrap} onPress={()=>i<step&&setStep(i)}>
            <View style={[s.stepDot, i===step&&s.stepDotActive, i<step&&s.stepDotDone]}>
              {i<step
                ?<Ionicons name="checkmark" size={11} color={c.onPrimary}/>
                :<Text style={[s.stepNum,i===step&&s.stepNumActive]}>{i+1}</Text>}
            </View>
            <Text style={[s.stepLbl,i===step&&s.stepLblActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={s.progressBar}>
        <View style={[s.progressFill,{width:`${(step+1)/STEPS.length*100}%`}]}/>
      </View>

      {/* dismissOnTap off: this screen's content is a scroll view, so the
          wrapper catches no tap the scroll view has not already taken — but it
          claims the responder on touch-down and swallows horizontal drags,
          which stops the row of chips below from being swiped. The scroll view
          now dismisses on drag instead. */}
      <KeyboardScreen dismissOnTap={false}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} {...KEYBOARD_SCROLL_PROPS}>

          {/* ── STEP 0: Basics ── */}
          {step===0&&(
            <>
              <TouchableOpacity style={s.bannerPicker} onPress={handlePickBanner}>
                {bannerImage
                  ?<Image source={{uri:bannerImage}} style={s.bannerImg} resizeMode="cover"/>
                  :<LinearGradient colors={gradient} style={s.bannerGradient} start={{x:0,y:0}} end={{x:1,y:1}}>
                    <Ionicons name="camera-outline" size={28} color="rgba(255,255,255,0.7)"/>
                    <Text style={s.bannerTxt}>{t('addEventBanner')}</Text>
                    <Text style={s.bannerSub}>{tx('Tap to upload · 16:9')}</Text>
                  </LinearGradient>}
              </TouchableOpacity>

              <LField label="Event Title *" error={errors.title}>
                <TextInput style={[s.input,!!errors.title&&s.inputErr]} placeholder={tx('Women of Purpose Conference')} placeholderTextColor={c.placeholder} value={title} onChangeText={v=>{setTitle(v);setErrors(e=>({...e,title:''}));}}/>
              </LField>

              <LField label="Organizer">
                <TextInput style={s.input} placeholder={tx('Grace Community Church')} placeholderTextColor={c.placeholder} value={organizer} onChangeText={setOrganizer}/>
              </LField>

              <LField label="Event Type *" error={errors.eventType}>
                <TouchableOpacity style={[s.picker,!!errors.eventType&&s.inputErr]} onPress={()=>setShowTypes(!showTypes)}>
                  <Text style={[s.pickerTxt,!eventType&&s.pickerPH]}>{eventType||'Select type'}</Text>
                  <Ionicons name={showTypes?'chevron-up':'chevron-down'} size={17} color={c.textMuted}/>
                </TouchableOpacity>
                {showTypes&&(
                  <View style={s.dropList}>
                    {EVENT_TYPES.map(t=>(
                      <TouchableOpacity key={t} style={[s.dropItem,eventType===t&&s.dropItemActive]} onPress={()=>{setEventType(t);setShowTypes(false);setErrors(e=>({...e,eventType:''}));}}>
                        <Text style={[s.dropTxt,eventType===t&&{color:c.text,fontWeight:'700'}]}>{t}</Text>
                        {eventType===t&&<Ionicons name="checkmark" size={15} color={c.gold}/>}
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </LField>

              {/* Date/Time pickers */}
              <Text style={s.fieldLbl}>{tx('Event Schedule')} *</Text>
              <View style={s.scheduleCard}>
                <View style={s.scheduleRow}>
                  <Text style={s.scheduleSectionLbl}>{t('startLabel')}</Text>
                  <View style={s.scheduleBtnsRow}>
                    <TouchableOpacity style={[s.schedulePicker, startDate && s.schedulePickerFilled, !!errors.startDate && s.schedulePickerErr]} onPress={()=>openPicker('startDate')}>
                      <View style={[s.scheduleIconWrap, startDate && s.scheduleIconWrapFilled]}>
                        <Ionicons name="calendar" size={16} color={startDate ? c.white : c.textMuted}/>
                      </View>
                      <View style={s.schedulePickerInfo}>
                        <Text style={s.schedulePickerLabel}>{t('dateLabel')}</Text>
                        <Text style={[s.schedulePickerValue, !startDate && s.schedulePickerPH]}>
                          {startDate ? startDate.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : 'Tap to select'}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={startDate ? c.navy : c.placeholder}/>
                    </TouchableOpacity>
                    <TouchableOpacity style={[s.schedulePicker, startTime && s.schedulePickerFilled]} onPress={()=>openPicker('startTime')}>
                      <View style={[s.scheduleIconWrap, startTime && s.scheduleIconWrapFilledTime]}>
                        <Ionicons name="time" size={16} color={startTime ? c.white : c.textMuted}/>
                      </View>
                      <View style={s.schedulePickerInfo}>
                        <Text style={s.schedulePickerLabel}>{t('timeLabel')}</Text>
                        <Text style={[s.schedulePickerValue, !startTime && s.schedulePickerPH]}>
                          {startTime ? formatTime(startTime) : 'Tap to select'}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={startTime ? c.navy : c.placeholder}/>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={s.scheduleDivider}/>

                <View style={s.scheduleRow}>
                  <Text style={s.scheduleSectionLbl}>{t('endLabel')}</Text>
                  <View style={s.scheduleBtnsRow}>
                    <TouchableOpacity style={[s.schedulePicker, endDate && s.schedulePickerFilled]} onPress={()=>openPicker('endDate')}>
                      <View style={[s.scheduleIconWrap, endDate && s.scheduleIconWrapFilled]}>
                        <Ionicons name="calendar" size={16} color={endDate ? c.white : c.textMuted}/>
                      </View>
                      <View style={s.schedulePickerInfo}>
                        <Text style={s.schedulePickerLabel}>{t('dateLabel')}</Text>
                        <Text style={[s.schedulePickerValue, !endDate && s.schedulePickerPH]}>
                          {endDate ? endDate.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : 'Tap to select'}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={endDate ? c.navy : c.placeholder}/>
                    </TouchableOpacity>
                    <TouchableOpacity style={[s.schedulePicker, endTime && s.schedulePickerFilled]} onPress={()=>openPicker('endTime')}>
                      <View style={[s.scheduleIconWrap, endTime && s.scheduleIconWrapFilledTime]}>
                        <Ionicons name="time" size={16} color={endTime ? c.white : c.textMuted}/>
                      </View>
                      <View style={s.schedulePickerInfo}>
                        <Text style={s.schedulePickerLabel}>{t('timeLabel')}</Text>
                        <Text style={[s.schedulePickerValue, !endTime && s.schedulePickerPH]}>
                          {endTime ? formatTime(endTime) : 'Tap to select'}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={endTime ? c.navy : c.placeholder}/>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
              {!!errors.startDate&&<Text style={s.errTxt}>{t('startDateRequired')}</Text>}

              {/* Schedule preview */}
              {startDate&&(
                <View style={s.schedulePreview}>
                  <Ionicons name="calendar" size={16} color={c.gold}/>
                  <Text style={s.schedulePreviewTxt}>{displayDate}{displayTime?' · '+displayTime:''}</Text>
                </View>
              )}

              {/* Recurrence */}
              <Text style={s.fieldLbl}>{t('repeatLabel')}</Text>
              <ScrollView
            {...KEYBOARD_SCROLL_PROPS} horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:20}}>
                {RECURRENCE_OPTIONS.map(r=>(
                  <TouchableOpacity key={r.id} style={[s.recBtn,recurrence===r.id&&s.recBtnActive]} onPress={()=>setRecurrence(r.id)}>
                    <Text style={[s.recTxt,recurrence===r.id&&s.recTxtActive]}>{r.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>
          )}

          {/* ── STEP 1: Details ── */}
          {step===1&&(
            <>
              <LField label="Event Summary">
                <TextInput style={[s.input,s.multiline]} placeholder={tx('What is this event about?')} placeholderTextColor={c.placeholder} value={summary} onChangeText={setSummary} multiline/>
              </LField>
              <LField label="What Will Happen" hint="(one per line)">
                <TextInput style={[s.input,s.multilineLg]} placeholder={'Worship\nMessage\nPrayer\nFellowship'} placeholderTextColor={c.placeholder} value={experience} onChangeText={setExperience} multiline/>
              </LField>
              <LField label="Target Audience">
                <TextInput style={s.input} placeholder={tx('All ages, families welcome')} placeholderTextColor={c.placeholder} value={audience} onChangeText={setAudience}/>
              </LField>

              <Text style={s.fieldLbl}>{t('speakersGuests')}</Text>
              {speakers.map((sp,i)=>(
                <View key={i} style={s.speakerTag}>
                  <View style={[s.speakerAvt,{backgroundColor:SPEAKER_COLORS[i%SPEAKER_COLORS.length]}]}>
                    <Text style={s.speakerAvtTxt}>{sp.name.split(' ').map((w:string)=>w[0]).join('').slice(0,2).toUpperCase()}</Text>
                  </View>
                  <View style={{flex:1}}>
                    <Text style={s.speakerName}>{sp.name}</Text>
                    <Text style={s.speakerRole}>{sp.role}</Text>
                  </View>
                  <TouchableOpacity onPress={()=>setSpeakers(p=>p.filter((_,idx)=>idx!==i))}>
                    <Ionicons name="close-circle" size={20} color={c.placeholder}/>
                  </TouchableOpacity>
                </View>
              ))}
              <View style={s.addRow}>
                <TextInput style={[s.input,{flex:2,marginRight:8}]} placeholder={tx('Name')} placeholderTextColor={c.placeholder} value={speakerName} onChangeText={setSpeakerName}/>
                <TextInput style={[s.input,{flex:1,marginRight:8}]} placeholder={tx('Role')} placeholderTextColor={c.placeholder} value={speakerRole} onChangeText={setSpeakerRole}/>
                <TouchableOpacity style={s.addBtn} onPress={addSpeaker}>
                  <Ionicons name="add" size={22} color={c.onPrimary}/>
                </TouchableOpacity>
              </View>
              <LField label="Additional Notes">
                <TextInput style={[s.input,s.multiline]} placeholder={tx('Any other information...')} placeholderTextColor={c.placeholder} value={notes} onChangeText={setNotes} multiline/>
              </LField>
            </>
          )}

          {/* ── STEP 2: Venue ── */}
          {step===2&&(
            <>
              <Text style={s.fieldLbl}>{t('venueType')}</Text>
              <View style={s.venueRow}>
                {VENUE_TYPES.map(v=>(
                  <TouchableOpacity key={v.id} style={[s.venueBtn,venueType===v.id&&s.venueBtnActive]} onPress={()=>setVenueType(v.id)}>
                    <Ionicons name={v.icon as any} size={20} color={venueType===v.id?c.white:c.textMuted}/>
                    <Text style={[s.venueTxt,venueType===v.id&&{color:c.onPrimary}]}>{v.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {(venueType==='in-person'||venueType==='hybrid')&&(
                <>
                  <LField label="Venue Name">
                    <TextInput style={s.input} placeholder={tx('Grace Community Church')} placeholderTextColor={c.placeholder} value={venueName} onChangeText={setVenueName}/>
                  </LField>
                  <LField label="Street Address *" error={errors.venueAddress}>
                    <TextInput
                      style={[s.input,!!errors.venueAddress&&s.inputErr]}
                      placeholder={tx('Start typing an address...')}
                      placeholderTextColor={c.placeholder}
                      value={venueAddress}
                      onChangeText={onAddressChange}
                      autoCorrect={false}
                    />
                    {/* Suggestions are additive: the field above stays a plain
                        text input, so nothing here can stop someone entering an
                        address Google does not know. */}
                    {addrLoading && addrSuggestions.length === 0 && (
                      <Text style={s.addrHint}>{tx('Looking up addresses...')}</Text>
                    )}
                    {addrSuggestions.length > 0 && (
                      <View style={s.addrList}>
                        {addrSuggestions.map(sug => (
                          <TouchableOpacity key={sug.placeId} style={s.addrRow} onPress={() => onPickAddress(sug)}>
                            <Ionicons name="location-outline" size={15} color={c.textMuted} />
                            <View style={{flex:1,minWidth:0}}>
                              <Text style={s.addrMain} numberOfLines={1}>{sug.main}</Text>
                              {!!sug.secondary && <Text style={s.addrSecondary} numberOfLines={1}>{sug.secondary}</Text>}
                            </View>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </LField>
                  <View style={{flexDirection:'row',gap:8}}>
                    <View style={{flex:2}}>
                      <LField label="City">
                        <TextInput style={s.input} placeholder="New York" placeholderTextColor={c.placeholder} value={city} onChangeText={setCity}/>
                      </LField>
                    </View>
                    <View style={{flex:1}}>
                      <LField label="State / Prov">
                        <TextInput style={s.input} placeholder="NY" placeholderTextColor={c.placeholder} value={stateName} onChangeText={setStateName} autoCapitalize="characters"/>
                      </LField>
                    </View>
                    <View style={{flex:1}}>
                      <LField label="Postal">
                        <TextInput style={s.input} placeholder="10001" placeholderTextColor={c.placeholder} value={zip} onChangeText={setZip} autoCapitalize="characters"/>
                      </LField>
                    </View>
                  </View>
                  <LField label="Parking">
                    <TextInput style={s.input} placeholder={tx('Free parking on site')} placeholderTextColor={c.placeholder} value={parking} onChangeText={setParking}/>
                  </LField>
                  <LField label="Venue Instructions">
                    <TextInput style={[s.input,s.multiline]} placeholder={tx('Enter through main doors...')} placeholderTextColor={c.placeholder} value={venueInstructions} onChangeText={setVenueInstructions} multiline/>
                  </LField>
                </>
              )}

              {(venueType==='online'||venueType==='hybrid')&&(
                <>
                  <LField label="Platform">
                    <TouchableOpacity style={s.picker} onPress={()=>setShowPlatforms(!showPlatforms)}>
                      <Text style={[s.pickerTxt,!platform&&s.pickerPH]}>{platform||'Select platform'}</Text>
                      <Ionicons name={showPlatforms?'chevron-up':'chevron-down'} size={17} color={c.textMuted}/>
                    </TouchableOpacity>
                    {showPlatforms&&(
                      <View style={s.dropList}>
                        {PLATFORMS.map(p=>(
                          <TouchableOpacity key={p} style={[s.dropItem,platform===p&&s.dropItemActive]} onPress={()=>{setPlatform(p);setShowPlatforms(false);}}>
                            <Text style={[s.dropTxt,platform===p&&{color:c.text,fontWeight:'700'}]}>{p}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </LField>
                  <LField label="Livestream URL">
                    <TextInput style={s.input} placeholder="https://youtube.com/live/..." placeholderTextColor={c.placeholder} value={liveStreamUrl} onChangeText={setLiveStreamUrl} autoCapitalize="none"/>
                  </LField>
                  <LField label="Meeting URL">
                    <TextInput style={s.input} placeholder="https://zoom.us/j/..." placeholderTextColor={c.placeholder} value={meetingUrl} onChangeText={setMeetingUrl} autoCapitalize="none"/>
                  </LField>
                </>
              )}

              <Text style={s.fieldLbl}>{tx('Venue Map / Layout')} <Text style={{fontWeight:'400',color:c.textMuted,fontSize:11}}>{tx('(Optional)')}</Text></Text>
              <TouchableOpacity
                style={[s.uploadBox, !!venueLayoutImage && s.uploadBoxFilled]}
                onPress={handlePickVenueLayout}
              >
                {venueLayoutImage
                  ?<Image source={{uri:venueLayoutImage}} style={s.venueLayoutImg} resizeMode="contain"/>
                  :<View style={s.uploadBoxInner}>
                    <Ionicons name="map-outline" size={28} color={c.textMuted}/>
                    <Text style={s.uploadBoxTxt}>{t('uploadSeatingChart')}</Text>
                  </View>}
              </TouchableOpacity>
            </>
          )}

          {/* ── STEP 3: Agenda ── */}
          {step===3&&(
            <>
              <Text style={s.agendaDesc}>{t('buildTimeline')}</Text>
              {agendaItems.length>0&&(
                <View style={s.agendaList}>
                  {agendaItems.map((item,i)=>(
                    <View key={i} style={s.agendaItem}>
                      <View style={s.agendaTimeWrap}>
                        <Text style={s.agendaTimeTxt}>{item.time}</Text>
                      </View>
                      <View style={s.agendaLine}/>
                      <View style={s.agendaDot}/>
                      <Text style={s.agendaActTxt}>{item.activity}</Text>
                      <TouchableOpacity onPress={()=>setAgendaItems(p=>p.filter((_,idx)=>idx!==i))}>
                        <Ionicons name="close-circle" size={18} color={c.placeholder}/>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
              <View style={s.addRow}>
                <TextInput style={[s.input,{width:90,marginRight:8}]} placeholder="6:00 PM" placeholderTextColor={c.placeholder} value={agendaTime} onChangeText={setAgendaTime}/>
                <TextInput style={[s.input,{flex:1,marginRight:8}]} placeholder={tx('Worship')} placeholderTextColor={c.placeholder} value={agendaActivity} onChangeText={setAgendaActivity}/>
                <TouchableOpacity style={s.addBtn} onPress={addAgendaItem}>
                  <Ionicons name="add" size={22} color={c.onPrimary}/>
                </TouchableOpacity>
              </View>
              {agendaItems.length===0&&(
                <View style={s.emptyAgenda}>
                  <Ionicons name="time-outline" size={40} color={c.placeholder}/>
                  <Text style={s.emptyAgendaTxt}>{t('noAgendaYet')}</Text>
                  <Text style={s.emptyAgendaSub}>{tx('Add a time + activity above')}</Text>
                </View>
              )}
            </>
          )}

          {/* ── STEP 4: Tickets ── */}
          {step===4&&(
            <>
              <View style={s.ticketRow}>
                <TouchableOpacity style={[s.ticketBtn,!isPaid&&s.ticketBtnFree]} onPress={()=>setIsPaid(false)}>
                  <Ionicons name="checkmark-circle" size={20} color={!isPaid?c.green:c.placeholder}/>
                  <Text style={[s.ticketBtnTxt,!isPaid&&{color:c.green}]}>{t('freeEvent')}</Text>
                  <Text style={s.ticketBtnSub}>{t('noPayment')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.ticketBtn,isPaid&&s.ticketBtnPaid]} onPress={()=>{
                  setIsPaid(true);
                  if (payoutsReady === null) {
                    // Only a definitive answer is recorded. fetchPayoutStatus
                    // reports NO_PAYOUT_ACCOUNT when it could not reach Stripe
                    // at all, and flags a cached answer as stale — taking
                    // either at face value tells an organiser who IS set up
                    // that they are not, over a dropped connection. Left null
                    // instead, which shows nothing rather than something
                    // untrue. The purchase is refused server-side regardless,
                    // so silence here costs no money.
                    void fetchPayoutStatus().then(({ status, error }) => {
                      if (!error) setPayoutsReady(status.chargesEnabled);
                    });
                  }
                }}>
                  <Ionicons name="card-outline" size={20} color={isPaid?c.white:c.placeholder}/>
                  <Text style={[s.ticketBtnTxt,isPaid&&{color:c.onPrimary}]}>{t('paidEvent')}</Text>
                  <Text style={[s.ticketBtnSub,isPaid&&{color:'rgba(255,255,255,0.6)'}]}>{t('setPrice')}</Text>
                </TouchableOpacity>
              </View>

              {/* Said once, here, rather than discovered by the first person who
                  tries to buy a ticket. An event with no payout account takes
                  no money at all — the charge is refused before a card is
                  touched — so publishing one is publishing an event nobody can
                  attend. */}
              {isPaid && (
                <LField label={t('refundPolicyLabel')} hint={t('refundPolicyHint')}>
                  <View style={{gap:8}}>
                    {([
                      {id:'flexible', label:'Flexible', sub:'Full ticket refund up to 7 days before'},
                      {id:'standard', label:'Standard', sub:'Full ticket refund up to 48 hours before'},
                      {id:'none',     label:'No refunds', sub:'Except if you cancel or change the event'},
                    ] as {id:RefundPolicy;label:string;sub:string}[]).map(opt => (
                      <TouchableOpacity
                        key={opt.id}
                        style={[s.policyRow, refundPolicy===opt.id && s.policyRowOn]}
                        activeOpacity={0.7}
                        onPress={() => setRefundPolicy(opt.id)}
                      >
                        <Ionicons
                          name={refundPolicy===opt.id ? 'radio-button-on' : 'radio-button-off'}
                          size={20}
                          color={refundPolicy===opt.id ? c.gold : c.placeholder}
                        />
                        <View style={{flex:1}}>
                          <Text style={[s.policyLbl, refundPolicy===opt.id && {color:c.gold}]}>{tx(opt.label)}</Text>
                          <Text style={s.policySub}>{tx(opt.sub)}</Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                </LField>
              )}

              {/* An earlier cutoff, when the organiser wants one — a door
                  time, catering numbers, badges to print. Left off, a paid
                  event closes at its start and a free one at its end. */}
              <View style={s.closeEarlyRow}>
                <View style={{flex:1}}>
                  <Text style={s.fieldLbl}>{t('closeRegistrationEarly')}</Text>
                  <Text style={s.closeEarlyHint}>
                    {isPaid ? t('closesAtStartByDefault') : t('closesAtEndByDefault')}
                  </Text>
                </View>
                <Switch
                  value={closeEarly}
                  onValueChange={v => { setCloseEarly(v); if (v && !closeAt) setCloseAt(startDate ?? new Date()); }}
                  trackColor={{false:c.border,true:c.gold}}
                />
              </View>
              {closeEarly && (
                <View style={s.closeEarlyPickers}>
                  <TouchableOpacity style={s.closeEarlyBtn} onPress={() => openPicker('closeDate')}>
                    <Ionicons name="calendar-outline" size={15} color={c.textMuted}/>
                    <Text style={s.closeEarlyBtnTxt}>
                      {closeAt ? closeAt.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : tx('Pick a date')}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={s.closeEarlyBtn} onPress={() => openPicker('closeTime')}>
                    <Ionicons name="time-outline" size={15} color={c.textMuted}/>
                    <Text style={s.closeEarlyBtnTxt}>
                      {closeAt ? closeAt.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',hour12:true}) : tx('Pick a time')}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {isPaid && payoutsReady === false && (
                <TouchableOpacity style={s.payoutWarn} onPress={() => router.push('/earnings?tab=Settings')}>
                  <Ionicons name="alert-circle" size={18} color={c.gold} />
                  <View style={{flex:1}}>
                    <Text style={s.payoutWarnTitle}>{tx('Set up payouts first')}</Text>
                    <Text style={s.payoutWarnSub}>
                      {tx('Nobody can buy a ticket until your Stripe account is connected. Tap to set it up — it takes a few minutes.')}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={c.textMuted} />
                </TouchableOpacity>
              )}

              {isPaid&&(
                <>
                  <LField label={`Ticket Price (${currency}) *`} error={errors.ticketPrice}>
                    <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
                      <Text style={s.dollar}>$</Text>
                      <TextInput style={[s.input,{flex:1},!!errors.ticketPrice&&s.inputErr]} placeholder="0.00" placeholderTextColor={c.placeholder} value={ticketPrice} onChangeText={v=>{setTicketPrice(v);setErrors(e=>({...e,ticketPrice:''}));}} keyboardType="decimal-pad"/>
                    </View>
                  </LField>
                  <LField label="Capacity" hint="Seats available. Leave blank for no limit.">
                    <TextInput style={s.input} placeholder={tx('No limit')} placeholderTextColor={c.placeholder} value={capacity} onChangeText={v=>setCapacity(v.replace(/\D/g,''))} keyboardType="number-pad"/>
                  </LField>
                  {price>0&&(
                    <View style={s.feeCard}>
                      <Text style={s.feeCardTitle}>{t('revenueBreakdown')}</Text>
                      <View style={s.feeRow}><Text style={s.feeLbl}>{t('ticketPriceLabel')}</Text><Text style={s.feeVal}>${price.toFixed(2)}</Text></View>
                      <View style={s.feeRow}><Text style={s.feeLbl}>{t('feesPaidByBuyer')}</Text><Text style={s.feeVal}>+${(buyerPays - price).toFixed(2)}</Text></View>
                      <View style={s.feeRow}><Text style={s.feeLbl}>{t('buyerPays')}</Text><Text style={s.feeVal}>${buyerPays.toFixed(2)}</Text></View>
                      <View style={[s.feeRow,s.feeTotalRow]}><Text style={s.feeTotalLbl}>{t('youReceive')}</Text><Text style={[s.feeVal,{color:c.green,fontWeight:'700',fontSize:17}]}>${creatorPayout.toFixed(2)}</Text></View>
                    </View>
                  )}
                </>
              )}

              {/* Event preview card */}
              <Text style={s.fieldLbl}>{t('eventPreview')}</Text>
              <Text style={s.previewHint}>{t('previewHintTab')}</Text>
              <EventPreviewCard
                title={title||'Your Event Title'}
                date={displayDate}
                time={displayTime}
                location={displayLocation}
                organizer={organizer}
                type={eventType||'Event'}
                price={isPaid&&price>0?'$'+price.toFixed(2):'Free'}
                bannerImage={bannerImage}
                gradient={gradient}
              />

              {/* The last thing on the step, immediately above Publish.
                  It sat between the refund policy and "Close registration
                  early" before, where "See full terms" ran into the row
                  under it. Agreeing is the final act of the step, and this
                  is where the eye already is when the button is reached. */}
              {isPaid && (
                <View style={s.agreeWrap}>
                  <TouchableOpacity
                    style={s.agreeRow}
                    activeOpacity={0.7}
                    onPress={() => { setAgreedTerms(a => !a); setErrors(e => ({...e, agreedTerms: ''})); }}
                  >
                    <Ionicons
                      name={agreedTerms ? 'checkbox' : 'square-outline'}
                      size={21}
                      color={agreedTerms ? c.gold : (errors.agreedTerms ? c.red : c.placeholder)}
                    />
                    <Text style={s.agreeTxt}>{t('agreeTicketingTerms')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => router.push('/ticketing-terms')}>
                    <Text style={s.agreeLink}>{t('seeFullTerms')}</Text>
                  </TouchableOpacity>
                  {!!errors.agreedTerms && (
                    <Text style={s.agreeErr}>{t('mustAgreeTerms')}</Text>
                  )}
                </View>
              )}
            </>
          )}

          {/* Navigation */}
          <View style={s.navRow}>
            {step>0&&(
              <TouchableOpacity style={s.prevBtn} onPress={prevStep}>
                <Ionicons name="arrow-back" size={17} color={c.text}/>
                <Text style={s.prevBtnTxt}>{t('back')}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[s.nextBtn,submitting&&{opacity:0.5}]}
              onPress={step===STEPS.length-1?()=>handlePublish(false):nextStep}
              disabled={submitting}
            >
              <Text style={s.nextBtnTxt}>{step===STEPS.length-1?(submitting?'Publishing...':'Publish Event'):'Next'}</Text>
              <Ionicons name={step===STEPS.length-1?'checkmark-circle':'arrow-forward'} size={17} color={c.onPrimary}/>
            </TouchableOpacity>
          </View>
          <View style={{height:40}}/>
        </ScrollView>
      </KeyboardScreen>

      {/* Date/Time Picker Modal */}
      <Modal visible={showPicker} transparent animationType="slide">
        <View style={s.pickerOverlay}>
          <TouchableOpacity style={{flex:1}} activeOpacity={1} onPress={()=>setShowPicker(false)}/>
          <View style={s.pickerSheet}>
            <View style={s.pickerSheetHdr}>
              <TouchableOpacity onPress={()=>setShowPicker(false)}>
                <Text style={s.pickerCancel}>{t('cancel')}</Text>
              </TouchableOpacity>
              <Text style={s.pickerSheetTitle}>{pickerTarget.includes('Time')?'Select Time':'Select Date'}</Text>
              <TouchableOpacity onPress={confirmPicker}>
                <Text style={s.pickerDone}>{t('done')}</Text>
              </TouchableOpacity>
            </View>
            <View style={s.pickerContainer}>
              <DateTimePicker
                value={tempDate}
                mode={pickerMode}
                display="spinner"
                onChange={handlePickerChange}
                minimumDate={pickerMode==='date' ? new Date() : undefined}
                textColor={c.navy}
                themeVariant="light"
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Full Preview Modal */}
      <Modal visible={showPreview} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{flex:1,backgroundColor:c.bg}} edges={['top']}>
          <View style={s.previewModalHdr}>
            <Text style={s.previewModalTitle}>{t('eventPreview')}</Text>
            <TouchableOpacity style={s.previewCloseBtn} onPress={()=>setShowPreview(false)}>
              <Ionicons name="close" size={20} color={c.text}/>
            </TouchableOpacity>
          </View>
          <Text style={s.previewModalSub}>{t('previewHintUsers')}</Text>
          <ScrollView
            {...KEYBOARD_SCROLL_PROPS} style={{padding:16}}>
            <EventPreviewCard
              title={title||'Your Event Title'}
              date={displayDate}
              time={displayTime}
              location={displayLocation}
              organizer={organizer}
              type={eventType||'Event'}
              price={isPaid&&price>0?'$'+price.toFixed(2):'Free'}
              bannerImage={bannerImage}
              gradient={gradient}
              fullSize
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function EventPreviewCard({title,date,time,location,organizer,type,price,bannerImage,gradient,fullSize=false}:{
  title:string;date:string;time:string;location:string;organizer:string;type:string;price:string;bannerImage:string;gradient:[string,string];fullSize?:boolean;
}) {
  const c = useThemeColors();
  const pc = makePc(c);
  const { t } = useTranslation();
  return (
    <View style={pc.card}>
      {bannerImage
        ?<Image source={{uri:bannerImage}} style={[pc.banner,fullSize&&pc.bannerLg]} resizeMode="cover"/>
        :<LinearGradient colors={gradient} style={[pc.banner,fullSize&&pc.bannerLg]} start={{x:0,y:0}} end={{x:1,y:1}}>
          <View style={pc.bannerContent}>
            <View style={pc.typePill}><Text style={pc.typePillTxt}>{type}</Text></View>
            <Text style={pc.bannerTitle} numberOfLines={2}>{title}</Text>
          </View>
        </LinearGradient>}
      <View style={pc.body}>
        <View style={pc.topRow}>
          <Text style={pc.titleTxt} numberOfLines={1}>{title}</Text>
          {price==='Free'
            ?<View style={pc.freeBadge}><Text style={pc.freeBadgeTxt}>{t('free')}</Text></View>
            :<View style={pc.paidBadge}><Text style={pc.paidBadgeTxt}>{price}</Text></View>}
        </View>
        {!!organizer&&<Text style={pc.organizerTxt}>by {organizer}</Text>}
        {!!date&&<View style={pc.infoRow}><Ionicons name="calendar-outline" size={13} color={c.textMuted}/><Text style={pc.infoTxt}>{date}{time?' · '+time:''}</Text></View>}
        {!!location&&<View style={pc.infoRow}><Ionicons name="location-outline" size={13} color={c.textMuted}/><Text style={pc.infoTxt} numberOfLines={1}>{location}</Text></View>}
      </View>
    </View>
  );
}
const makePc = (c: ThemeColors) => StyleSheet.create({
  card:{backgroundColor:c.card,borderRadius:16,overflow:'hidden',borderWidth:1,borderColor:c.border,shadowColor:'#000',shadowOffset:{width:0,height:2},shadowOpacity:0.06,shadowRadius:8},
  banner:{height:140,justifyContent:'flex-end',padding:14},
  bannerLg:{height:200},
  bannerContent:{gap:6},
  typePill:{alignSelf:'flex-start',backgroundColor:'rgba(255,255,255,0.2)',borderRadius:100,paddingHorizontal:10,paddingVertical:4},
  typePillTxt:{color:c.onPrimary,fontSize:11,fontWeight:'700'},
  bannerTitle:{fontFamily:'PlayfairDisplay_700Bold',fontSize:18,color:c.onPrimary,lineHeight:24},
  body:{padding:14},
  topRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:4},
  titleTxt:{fontFamily:'PlayfairDisplay_700Bold',fontSize:16,color:c.text,flex:1,marginRight:8},
  freeBadge:{backgroundColor:'#e8f5e9',borderRadius:8,paddingHorizontal:10,paddingVertical:4},
  freeBadgeTxt:{fontSize:11,fontWeight:'700',color:c.green},
  paidBadge:{backgroundColor:'#fff3e0',borderRadius:8,paddingHorizontal:10,paddingVertical:4},
  paidBadgeTxt:{fontSize:11,fontWeight:'700',color:'#e65100'},
  organizerTxt:{fontSize:12,color:c.gold,fontWeight:'600',marginBottom:6},
  infoRow:{flexDirection:'row',alignItems:'center',gap:5,marginBottom:4},
  infoTxt:{fontSize:12,color:c.textSecondary,flex:1},
});

/**
 * Every label, hint and error on this form is translated here rather than at
 * the twenty call sites that pass them, so a new field is translated by
 * existing an entry and nothing else.
 *
 * The trailing asterisk on a required field is handled separately from the
 * words. It means the same thing in both languages — it is punctuation, not
 * copy — so the table holds 'Street Address' once and this puts the asterisk
 * back, instead of holding 'Street Address *' as a second entry that has to
 * be kept in step with the first.
 */
function LField({label,hint,error,children}:{label:string;hint?:string;error?:string;children:React.ReactNode}) {
  const c = useThemeColors();
  const { tx } = useTranslation();
  const required = / \*$/.test(label);
  const shown = tx(label.replace(/ \*$/, '')) + (required ? ' *' : '');
  return (
    <View style={{marginBottom:14}}>
      <Text style={{fontSize:13,fontWeight:'600',color:c.textSecondary,marginBottom:8}}>{shown}{hint&&<Text style={{fontWeight:'400',color:c.textMuted,fontSize:11}}> {tx(hint)}</Text>}</Text>
      {children}
      {!!error&&<Text style={{fontSize:12,color:c.red,marginTop:4}}>{tx(error)}</Text>}
    </View>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root:{flex:1,backgroundColor:c.card},
  hdr:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingVertical:12,borderBottomWidth:1,borderBottomColor:c.border},
  backBtn:{width:36,height:36,borderRadius:18,backgroundColor:c.cardAlt,alignItems:'center',justifyContent:'center'},
  hdrTitle:{fontSize:16,fontWeight:'700',color:c.text},
  hdrRight:{flexDirection:'row',alignItems:'center',gap:12},
  previewIconBtn:{width:36,height:36,borderRadius:18,backgroundColor:'rgba(201,169,110,0.12)',alignItems:'center',justifyContent:'center'},
  draftTxt:{fontSize:14,color:c.gold,fontWeight:'600'},
  stepsRow:{flexDirection:'row',paddingHorizontal:16,paddingTop:14,paddingBottom:8},
  stepWrap:{flex:1,alignItems:'center',gap:4},
  stepDot:{width:26,height:26,borderRadius:13,backgroundColor:c.cardAlt,borderWidth:1.5,borderColor:c.border,alignItems:'center',justifyContent:'center'},
  stepDotActive:{backgroundColor:c.primary,borderColor:c.primary},
  stepDotDone:{backgroundColor:c.green,borderColor:c.green},
  stepNum:{fontSize:11,fontWeight:'700',color:c.textMuted},
  stepNumActive:{color:c.onPrimary},
  stepLbl:{fontSize:9,color:c.textMuted,fontWeight:'600',textAlign:'center'},
  stepLblActive:{color:c.text},
  progressBar:{height:3,backgroundColor:c.cardAlt,marginHorizontal:16,borderRadius:2,marginBottom:16},
  progressFill:{height:3,backgroundColor:c.primary,borderRadius:2},
  scroll:{paddingHorizontal:20},
  bannerPicker:{height:160,borderRadius:16,overflow:'hidden',marginBottom:20},
  bannerImg:{width:'100%',height:'100%'},
  bannerGradient:{flex:1,alignItems:'center',justifyContent:'center',gap:6},
  bannerTxt:{fontSize:14,fontWeight:'600',color:'rgba(255,255,255,0.9)'},
  bannerSub:{fontSize:11,color:'rgba(255,255,255,0.6)'},
  fieldLbl:{fontSize:13,fontWeight:'600',color:c.textSecondary,marginBottom:8},
  addrHint:{fontSize:12,color:c.textMuted,marginTop:6,marginLeft:2},
  addrList:{marginTop:6,borderWidth:1,borderColor:c.border,borderRadius:12,backgroundColor:c.card,overflow:'hidden'},
  addrRow:{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:12,paddingVertical:11,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:c.rowBorder},
  addrMain:{fontSize:14,color:c.text,fontWeight:'500'},
  addrSecondary:{fontSize:12,color:c.textMuted,marginTop:1},
  input:{borderWidth:1.5,borderColor:c.border,borderRadius:12,paddingHorizontal:14,paddingVertical:12,fontSize:14,color:c.text},
  inputErr:{borderColor:c.red},
  multiline:{height:80,textAlignVertical:'top',paddingTop:12},
  multilineLg:{height:110,textAlignVertical:'top',paddingTop:12},
  picker:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderWidth:1.5,borderColor:c.border,borderRadius:12,paddingHorizontal:14,paddingVertical:13},
  pickerTxt:{fontSize:14,color:c.text},
  pickerPH:{color:c.placeholder},
  dropList:{borderWidth:1.5,borderColor:c.border,borderRadius:12,marginTop:4,overflow:'hidden'},
  dropItem:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:14,paddingVertical:12,borderBottomWidth:1,borderBottomColor:c.border},
  dropItemActive:{backgroundColor:'rgba(201,169,110,0.06)'},
  dropTxt:{fontSize:14,color:c.textSecondary},
  scheduleCard:{borderWidth:1.5,borderColor:c.border,borderRadius:16,overflow:'hidden',marginBottom:8},
  scheduleRow:{padding:14},
  scheduleSectionLbl:{fontSize:10,fontWeight:'700',color:c.textMuted,letterSpacing:1,textTransform:'uppercase',marginBottom:10},
  scheduleBtnsRow:{gap:8},
  schedulePicker:{flexDirection:'row',alignItems:'center',gap:12,borderWidth:1,borderColor:c.border,borderRadius:12,padding:12,backgroundColor:c.card},
  schedulePickerFilled:{borderColor:'rgba(26,26,46,0.15)',backgroundColor:c.cardAlt},
  schedulePickerErr:{borderColor:c.red},
  scheduleIconWrap:{width:36,height:36,borderRadius:10,backgroundColor:c.cardAlt,alignItems:'center',justifyContent:'center'},
  scheduleIconWrapFilled:{backgroundColor:c.primary},
  scheduleIconWrapFilledTime:{backgroundColor:'#667eea'},
  schedulePickerInfo:{flex:1},
  schedulePickerLabel:{fontSize:10,fontWeight:'700',color:c.textMuted,textTransform:'uppercase',letterSpacing:0.5,marginBottom:2},
  schedulePickerValue:{fontSize:14,fontWeight:'600',color:c.text},
  schedulePickerPH:{color:c.textMuted,fontWeight:'400'},
  scheduleDivider:{height:1,backgroundColor:c.border},
  datePickerBtn:{flexDirection:'row',alignItems:'center',gap:6,borderWidth:1.5,borderColor:c.border,borderRadius:12,paddingHorizontal:12,paddingVertical:12,width:'48%'},
  datePickerTxt:{fontSize:13,color:c.text,flex:1},
  datePickerPH:{color:c.placeholder},
  errTxt:{fontSize:12,color:c.red,marginBottom:8},
  schedulePreview:{flexDirection:'row',alignItems:'center',gap:8,backgroundColor:'rgba(201,169,110,0.1)',borderRadius:10,padding:12,marginBottom:16},
  schedulePreviewTxt:{fontSize:13,color:c.text,fontWeight:'600',flex:1},
  recBtn:{flexDirection:'row',alignItems:'center',gap:5,borderWidth:1.5,borderColor:c.border,borderRadius:100,paddingHorizontal:14,paddingVertical:8,marginRight:8},
  recBtnActive:{borderColor:c.primary,backgroundColor:c.primary},
  recTxt:{fontSize:12,fontWeight:'600',color:c.textMuted},
  recTxtActive:{color:c.onPrimary},
  venueRow:{flexDirection:'row',gap:8,marginBottom:16},
  venueBtn:{flex:1,alignItems:'center',gap:6,borderWidth:1.5,borderColor:c.border,borderRadius:12,paddingVertical:14},
  venueBtnActive:{borderColor:c.primary,backgroundColor:c.primary},
  venueTxt:{fontSize:12,fontWeight:'700',color:c.textMuted},
  uploadBox:{height:130,borderRadius:14,borderWidth:1.5,borderColor:c.border,borderStyle:'dashed',overflow:'hidden',marginBottom:16,justifyContent:'center'},
  // Taller once there is something to look at, and backed, so a tall floor
  // plan is readable rather than a stripe. 130 is the right height for an
  // empty dashed box and the wrong one for a map.
  uploadBoxFilled:{height:220,borderStyle:'solid',backgroundColor:c.cardAlt},
  uploadBoxInner:{flex:1,alignItems:'center',justifyContent:'center',gap:8,backgroundColor:c.cardAlt},
  uploadBoxTxt:{fontSize:13,color:c.textMuted},
  venueLayoutImg:{width:'100%',height:'100%'},
  closeEarlyRow:{flexDirection:'row',alignItems:'center',gap:12,marginBottom:6},
  closeEarlyHint:{fontSize:11.5,color:c.textMuted,marginTop:2,lineHeight:16},
  closeEarlyPickers:{flexDirection:'row',gap:8,marginBottom:16},
  closeEarlyBtn:{flex:1,flexDirection:'row',alignItems:'center',gap:6,borderWidth:1,
    borderColor:c.border,borderRadius:10,paddingHorizontal:10,paddingVertical:10,backgroundColor:c.cardAlt},
  closeEarlyBtnTxt:{fontSize:13,color:c.text},
  agendaDesc:{fontSize:14,color:c.textMuted,marginBottom:16,lineHeight:20},
  agendaList:{marginBottom:16},
  agendaItem:{flexDirection:'row',alignItems:'center',gap:8,marginBottom:10},
  agendaTimeWrap:{backgroundColor:c.primary,borderRadius:8,paddingHorizontal:10,paddingVertical:5,minWidth:72,alignItems:'center'},
  agendaTimeTxt:{fontSize:11,fontWeight:'700',color:c.onPrimary},
  agendaLine:{width:16,height:1,backgroundColor:c.border},
  agendaDot:{width:8,height:8,borderRadius:4,backgroundColor:c.gold},
  agendaActTxt:{flex:1,fontSize:14,color:c.text},
  emptyAgenda:{paddingVertical:30,alignItems:'center',gap:6},
  emptyAgendaTxt:{fontSize:14,color:c.textMuted,fontWeight:'600'},
  emptyAgendaSub:{fontSize:12,color:c.placeholder},
  addRow:{flexDirection:'row',alignItems:'center',marginBottom:14},
  addBtn:{width:44,height:44,borderRadius:12,backgroundColor:c.primary,alignItems:'center',justifyContent:'center'},
  speakerTag:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderWidth:1,borderColor:c.border,borderRadius:12,marginBottom:8},
  speakerAvt:{width:38,height:38,borderRadius:19,alignItems:'center',justifyContent:'center'},
  speakerAvtTxt:{color:c.onPrimary,fontWeight:'700',fontSize:13},
  speakerName:{fontSize:14,fontWeight:'700',color:c.text},
  speakerRole:{fontSize:12,color:c.textMuted},
  ticketRow:{flexDirection:'row',gap:10,marginBottom:16},
  payoutWarn:{flexDirection:'row',alignItems:'center',gap:10,backgroundColor:c.cardAlt,borderWidth:1,borderColor:c.gold,borderRadius:12,padding:14,marginBottom:16},
  payoutWarnTitle:{fontSize:14,fontWeight:'700',color:c.text,marginBottom:2},
  payoutWarnSub:{fontSize:12,color:c.textMuted,lineHeight:17},
  ticketBtn:{flex:1,alignItems:'center',gap:4,borderWidth:1.5,borderColor:c.border,borderRadius:14,paddingVertical:16},
  ticketBtnFree:{borderColor:c.green,backgroundColor:'#e8f5e9'},
  ticketBtnPaid:{borderColor:c.primary,backgroundColor:c.primary},
  ticketBtnTxt:{fontSize:14,fontWeight:'700',color:c.textMuted},
  ticketBtnSub:{fontSize:11,color:c.textMuted},
  agreeWrap:{marginTop:20,marginBottom:8,gap:10},
  agreeRow:{flexDirection:'row',alignItems:'flex-start',gap:9},
  agreeTxt:{flex:1,fontSize:13.5,color:c.text,lineHeight:19},
  agreeLink:{fontSize:13,fontWeight:'700',color:c.gold,marginLeft:30},
  agreeErr:{fontSize:12.5,color:c.red,marginLeft:30},
  policyRow:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:11,paddingHorizontal:12,borderRadius:12,borderWidth:1,borderColor:c.border,backgroundColor:c.card},
  policyRowOn:{borderColor:c.gold},
  policyLbl:{fontSize:14,fontWeight:'700',color:c.text},
  policySub:{fontSize:12,color:c.textSecondary,marginTop:1},
  currencyBtn:{flex:1,alignItems:'center',paddingVertical:11,borderRadius:12,borderWidth:1,borderColor:c.border,backgroundColor:c.card},
  currencyBtnOn:{backgroundColor:c.navy,borderColor:c.navy},
  currencyTxt:{fontSize:14,fontWeight:'700',color:c.textSecondary},
  currencyTxtOn:{color:c.white},
  dollar:{fontSize:20,fontWeight:'700',color:c.text},
  feeCard:{backgroundColor:c.cardAlt,borderRadius:14,padding:16,marginBottom:16},
  feeCardTitle:{fontSize:11,fontWeight:'700',color:c.text,textTransform:'uppercase',letterSpacing:0.5,marginBottom:12},
  feeRow:{flexDirection:'row',justifyContent:'space-between',marginBottom:8},
  feeLbl:{fontSize:14,color:c.textSecondary},
  feeVal:{fontSize:14,color:c.text,fontWeight:'600'},
  feeTotalRow:{borderTopWidth:1,borderTopColor:c.border,paddingTop:10,marginTop:4},
  feeTotalLbl:{fontSize:15,fontWeight:'700',color:c.text},
  previewHint:{fontSize:12,color:c.textMuted,marginBottom:12,marginTop:-4},
  navRow:{flexDirection:'row',gap:10,marginBottom:16},
  prevBtn:{flex:1,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,borderWidth:1.5,borderColor:c.border,borderRadius:14,paddingVertical:14},
  prevBtnTxt:{fontSize:15,fontWeight:'700',color:c.text},
  nextBtn:{flex:2,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:c.primary,borderRadius:14,paddingVertical:14},
  nextBtnTxt:{fontSize:15,fontWeight:'700',color:c.onPrimary},
  pickerOverlay:{flex:1,backgroundColor:'rgba(0,0,0,0.5)',justifyContent:'flex-end'},
  pickerSheet:{backgroundColor:c.card,borderTopLeftRadius:24,borderTopRightRadius:24,paddingBottom:40},
  pickerSheetHdr:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:20,paddingVertical:16,borderBottomWidth:1,borderBottomColor:c.border},
  pickerCancel:{fontSize:16,color:c.textMuted,fontWeight:'500'},
  pickerSheetTitle:{fontSize:16,fontWeight:'700',color:c.text},
  pickerDone:{fontSize:16,color:c.gold,fontWeight:'700'},
  pickerContainer:{backgroundColor:c.card,paddingVertical:8},
  previewModalHdr:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingVertical:14,borderBottomWidth:1,borderBottomColor:c.border,backgroundColor:c.card},
  previewModalTitle:{fontSize:17,fontWeight:'700',color:c.text},
  previewCloseBtn:{width:32,height:32,borderRadius:16,backgroundColor:c.cardAlt,alignItems:'center',justifyContent:'center'},
  previewModalSub:{fontSize:13,color:c.textMuted,textAlign:'center',paddingVertical:12,backgroundColor:c.card},
});
