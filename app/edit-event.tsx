import { useState } from 'react';
import { useTranslation } from '../src/lib/i18n';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeColors, ThemeColors } from '../src/lib/theme';
import { getEvents, updateEvent, formatPrice } from '../src/lib/eventsStore';
import { endsAtFromText, startsAtFromText, parseDayText } from '../src/lib/eventTime';
import { flushEventNotices } from '../src/lib/eventNotifyApi';
import { KeyboardScreen } from '../src/components/KeyboardScreen';
import { DateTimeSheet, formatDate, formatTime } from '../src/components/DateTimeSheet';
import { platformFeePerTicket, organizerPayoutPerTicket } from '../src/lib/ticketPricing';

export default function EditEventScreen() {
  const { t, tx } = useTranslation();
  const c = useThemeColors();
  const s = makeStyles(c);
  const params = useLocalSearchParams<{ id?: string }>();
  const event = getEvents().find(e => e.id === params.id);

  const [title, setTitle] = useState(event?.title || '');
  const [description, setDescription] = useState(event?.description || '');
  /**
   * Pickers, where there were two free-text boxes.
   *
   * The boxes are what produced an event reading "Mon, Dec 8, 2026" whose
   * stored start was the 7th: the text was saved, the instant behind it
   * could not be read back, and the screen showed one thing while the app
   * acted on another. A wheel cannot be mistyped.
   *
   * Seeded from startsAt and endsAt rather than from the displayed text,
   * because those are the instants the app actually acts on -- registration
   * closing and the payout clock -- and the text is what drifted away from
   * them. An event from before those columns existed falls back to no
   * selection, which the save then leaves alone.
   */
  const seedStart = event?.startsAt ? new Date(event.startsAt) : null;
  const seedEnd = event?.endsAt ? new Date(event.endsAt) : null;
  const [startDate, setStartDate] = useState<Date|null>(
    seedStart && !isNaN(seedStart.getTime()) ? seedStart : null);
  const [startTime, setStartTime] = useState<Date|null>(
    seedStart && !isNaN(seedStart.getTime()) ? seedStart : null);
  const [endTime, setEndTime] = useState<Date|null>(
    seedEnd && !isNaN(seedEnd.getTime()) ? seedEnd : null);

  const [showPicker, setShowPicker] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'date'|'start'|'end'>('date');

  // Exactly what create-event writes, so an event edited here and one made
  // there are indistinguishable afterwards.
  const date = startDate ? formatDate(startDate) : (event?.date || '');
  const time = startTime
    ? formatTime(startTime) + (endTime ? ' – ' + formatTime(endTime) : '')
    : (event?.time || '');
  const [isPaid, setIsPaid] = useState(event?.isPaid || false);
  const [priceText, setPriceText] = useState(event?.isPaid ? String(event.ticketPrice) : '');
  const [capacityText, setCapacityText] = useState(event?.capacity ? String(event.capacity) : '');

  if (!event) {
    return (
      <SafeAreaView style={s.root} edges={['top']}>
        <View style={s.hdr}>
          <TouchableOpacity style={s.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color={c.text} />
          </TouchableOpacity>
          <Text style={s.hdrTitle}>{t('editEvent')}</Text>
          <View style={{width:36}} />
        </View>
        <View style={s.notFound}>
          <Ionicons name="alert-circle-outline" size={40} color={c.placeholder} />
          <Text style={s.notFoundTxt}>{t('eventNotFound')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  function openPicker(target: 'date'|'start'|'end') {
    setPickerTarget(target);
    setShowPicker(true);
  }

  /** What the wheel opens on: the current choice, or something sensible. */
  function pickerSeed(): Date {
    if (pickerTarget === 'date') return startDate ?? new Date();
    if (pickerTarget === 'start') return startTime ?? startDate ?? new Date();
    return endTime ?? startTime ?? startDate ?? new Date();
  }

  function confirmPicker(picked: Date) {
    setShowPicker(false);
    if (pickerTarget === 'date') {
      setStartDate(picked);
      return;
    }
    if (pickerTarget === 'start') {
      setStartTime(picked);
      // An end already before the new start is no longer an end. Cleared
      // rather than nudged: inventing a finish time for somebody's event is
      // worse than asking them for one.
      if (endTime && minutesOf(picked) >= minutesOf(endTime)) setEndTime(null);
      return;
    }
    if (startTime && minutesOf(picked) <= minutesOf(startTime)) {
      Alert.alert(
        tx('That end is before the start'),
        tx('Pick a finishing time later than the one the event begins.'),
      );
      return;
    }
    setEndTime(picked);
  }

  /** Minutes since midnight. Only the clock matters; both share a day. */
  function minutesOf(d: Date) { return d.getHours() * 60 + d.getMinutes(); }

  function handleSave() {
    if (!title.trim()) { Alert.alert(tx('Title required'), tx('Please enter an event title.')); return; }
    const parsedPrice = isPaid ? parseFloat(priceText) : 0;
    if (isPaid && (isNaN(parsedPrice) || parsedPrice < 0)) {
      Alert.alert(tx('Invalid price'), tx('Please enter a valid ticket price.'));
      return;
    }

    // The date is the only box on this screen whose text the app has to
    // understand rather than merely store, and until now it failed in
    // silence: an unreadable date was saved as text, the old instant was
    // kept, and the screen showed the new date over the old timing. One
    // event in the live database spent four days dated the 8th while
    // registration was shut because the app still thought it began on the
    // 7th. Refusing the save is the only honest answer -- writing a guessed
    // instant is worse, and keeping a stale one without saying so is how
    // this happened.
    //
    // The picker cannot produce text this fails on, so the only way to reach
    // here now is an event stored before the picker existed whose date was
    // typed badly and which has no startsAt to seed from. The way out is the
    // picker, which is what the message says.
    if (date.trim() && !parseDayText(date)) {
      Alert.alert(
        tx('That date could not be read'),
        tx('Tap the date field and choose one from the calendar.'),
      );
      return;
    }
    const platformFee = isPaid ? platformFeePerTicket(parsedPrice) : 0;
    const creatorPayout = isPaid ? parseFloat((parsedPrice - platformFee).toFixed(2)) : 0;
    updateEvent(event!.id, {
      title: title.trim(),
      description: description.trim(),
      summary: description.trim(),
      date: date.trim(),
      time: time.trim(),
      // Moved with the text it comes from. This screen changed `date` and
      // `time` and left ends_at on the original day, so an event pushed back a
      // week still had its payout released against the date it used to be on
      // -- the three-day hold counted from a day that no longer existed. Kept
      // as it was when the typed text will not parse, because a wrong instant
      // here is worse than a stale one.
      ...(endsAtFromText(date, time) ? { endsAt: endsAtFromText(date, time)! } : {}),
      ...(startsAtFromText(date, time) ? { startsAt: startsAtFromText(date, time)! } : {}),
      isPaid,
      ticketPrice: parsedPrice,
      capacity: Math.max(
        // Never below what is already sold.
        event?.ticketsSold ?? 0,
        parseInt(capacityText, 10) || 0,
      ),
      price: isPaid ? formatPrice(parsedPrice, event?.currency ?? 'USD') : 'Free',
      platformFee,
      creatorPayout,
    });
    // Not awaited. The trigger has already recorded what changed, so this is
    // only asking the server to send it now rather than on the next flush.
    void flushEventNotices(event!.id);
    Alert.alert(tx('Saved'), tx('Your event has been updated.'), [{ text: 'OK', onPress: () => router.back() }]);
  }

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <View style={s.hdr}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={c.text} />
        </TouchableOpacity>
        <Text style={s.hdrTitle}>{t('editEvent')}</Text>
        <TouchableOpacity onPress={handleSave}>
          <Text style={s.saveTxt}>{t('save')}</Text>
        </TouchableOpacity>
      </View>
      <KeyboardScreen>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={s.fieldWrap}>
            <Text style={s.label}>{t('title')}</Text>
            <TextInput style={s.input} value={title} onChangeText={setTitle} placeholder={tx('Event title')} placeholderTextColor={c.placeholder} />
          </View>

          {/* Buttons, not inputs. A TextInput here would raise the keyboard
              over the very wheel it is meant to open. */}
          <View style={s.fieldWrap}>
            <Text style={s.label}>{t('dateLabel')}</Text>
            <TouchableOpacity style={s.pickerField} onPress={() => openPicker('date')}>
              <Text style={startDate ? s.pickerValue : s.pickerPlaceholder}>
                {startDate ? formatDate(startDate) : tx('e.g. Jan 15, 2026')}
              </Text>
              <Ionicons name="calendar-outline" size={17} color={c.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={s.row}>
            <View style={[s.fieldWrap, {flex:1, marginRight:8}]}>
              <Text style={s.label}>{tx('Starts')}</Text>
              <TouchableOpacity style={s.pickerField} onPress={() => openPicker('start')}>
                <Text style={startTime ? s.pickerValue : s.pickerPlaceholder}>
                  {startTime ? formatTime(startTime) : tx('e.g. 3:00 PM')}
                </Text>
                <Ionicons name="time-outline" size={17} color={c.textMuted} />
              </TouchableOpacity>
            </View>
            <View style={[s.fieldWrap, {flex:1}]}>
              <Text style={s.label}>{tx('Ends')}</Text>
              <TouchableOpacity style={s.pickerField} onPress={() => openPicker('end')}>
                <Text style={endTime ? s.pickerValue : s.pickerPlaceholder}>
                  {endTime ? formatTime(endTime) : tx('e.g. 5:00 PM')}
                </Text>
                <Ionicons name="time-outline" size={17} color={c.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={s.fieldWrap}>
            <Text style={s.label}>{t('description')}</Text>
            <TextInput style={[s.input, s.multiline]} value={description} onChangeText={setDescription} placeholder={tx('Tell people about your event...')} placeholderTextColor={c.placeholder} multiline />
          </View>

          <View style={s.fieldWrap}>
            <Text style={s.label}>{t('ticketType')}</Text>
            <View style={s.ticketRow}>
              <TouchableOpacity style={[s.ticketBtn, !isPaid && s.ticketBtnActive]} onPress={() => setIsPaid(false)}>
                <Ionicons name="gift-outline" size={18} color={!isPaid ? c.white : c.textMuted} />
                <Text style={[s.ticketBtnTxt, !isPaid && s.ticketBtnTxtActive]}>{t('free')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.ticketBtn, isPaid && s.ticketBtnActive]} onPress={() => setIsPaid(true)}>
                <Ionicons name="cash-outline" size={18} color={isPaid ? c.white : c.textMuted} />
                <Text style={[s.ticketBtnTxt, isPaid && s.ticketBtnTxtActive]}>{t('paid')}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {isPaid && (
            <View style={s.fieldWrap}>
              <Text style={s.label}>Ticket Price ({event?.currency ?? 'USD'})</Text>
              <TextInput style={s.input} value={priceText} onChangeText={setPriceText} placeholder="25.00" placeholderTextColor={c.placeholder} keyboardType="decimal-pad" />
            </View>
          )}

          <View style={s.fieldWrap}>
            <Text style={s.label}>{t('capacity')}</Text>
            <TextInput style={s.input} value={capacityText} onChangeText={v=>setCapacityText(v.replace(/\D/g,''))} placeholder={tx('No limit')} placeholderTextColor={c.placeholder} keyboardType="number-pad" />
            {/* Lowering capacity below what is already sold would put the
                event into a state where it has oversold itself, so the floor
                is whatever has gone already. */}
            <Text style={s.capacityHint}>
              {event && event.ticketsSold > 0
                ? `${event.ticketsSold} sold so far. Leave blank for no limit.`
                : 'Seats available. Leave blank for no limit.'}
            </Text>
          </View>

          <Text style={s.note}>{t('quickEditNote')}</Text>

          <TouchableOpacity style={s.saveFullBtn} onPress={handleSave}>
            <Text style={s.saveFullBtnTxt}>{t('saveChanges')}</Text>
          </TouchableOpacity>
          <View style={{height:40}} />
        </ScrollView>
      </KeyboardScreen>

      <DateTimeSheet
        visible={showPicker}
        mode={pickerTarget === 'date' ? 'date' : 'time'}
        value={pickerSeed()}
        onCancel={() => setShowPicker(false)}
        onConfirm={confirmPicker}
      />
    </SafeAreaView>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root:{flex:1,backgroundColor:c.card},
  hdr:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingVertical:12,borderBottomWidth:1,borderBottomColor:c.border},
  backBtn:{width:36,height:36,borderRadius:18,backgroundColor:c.cardAlt,alignItems:'center',justifyContent:'center'},
  hdrTitle:{fontSize:16,fontWeight:'700',color:c.text},
  saveTxt:{fontSize:15,fontWeight:'700',color:c.gold},
  scroll:{paddingHorizontal:20,paddingTop:20},
  fieldWrap:{marginBottom:16},
  row:{flexDirection:'row'},
  label:{fontSize:13,fontWeight:'600',color:c.textSecondary,marginBottom:8},
  input:{borderWidth:1.5,borderColor:c.border,borderRadius:14,paddingHorizontal:16,paddingVertical:13,fontSize:15,color:c.text},
  // Same box as `input`, so swapping the text fields for pickers changes
  // nothing about how the form looks -- only what tapping one does.
  pickerField:{borderWidth:1.5,borderColor:c.border,borderRadius:14,paddingHorizontal:16,paddingVertical:13,
    flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  pickerValue:{fontSize:15,color:c.text,flexShrink:1},
  pickerPlaceholder:{fontSize:15,color:c.placeholder,flexShrink:1},
  multiline:{height:100,textAlignVertical:'top',paddingTop:12},
  ticketRow:{flexDirection:'row',gap:10},
  ticketBtn:{flex:1,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,borderWidth:1.5,borderColor:c.border,borderRadius:14,paddingVertical:14},
  ticketBtnActive:{backgroundColor:c.primary,borderColor:c.primary},
  ticketBtnTxt:{fontSize:14,fontWeight:'700',color:c.textMuted},
  ticketBtnTxtActive:{color:c.onPrimary},
  capacityHint:{fontSize:12,color:c.textMuted,marginTop:6},
  note:{fontSize:12,color:c.textMuted,marginBottom:20,lineHeight:17},
  saveFullBtn:{backgroundColor:c.primary,borderRadius:16,paddingVertical:16,alignItems:'center',shadowColor:c.navy,shadowOffset:{width:0,height:4},shadowOpacity:0.25,shadowRadius:8},
  saveFullBtnTxt:{color:c.onPrimary,fontSize:16,fontWeight:'700'},
  notFound:{flex:1,alignItems:'center',justifyContent:'center',gap:10},
  notFoundTxt:{fontSize:15,color:c.textMuted,fontWeight:'600'},
});
