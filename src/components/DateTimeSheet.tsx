import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useThemeColors, ThemeColors } from '../lib/theme';
import { useTranslation } from '../lib/i18n';

/**
 * The date and time picker, in one place.
 *
 * It lived inside create-event, which had pickers, while edit-event had two
 * free-text boxes. That split is what produced an event reading
 * "Mon, Dec 8, 2026" whose stored start was the 7th: a picker cannot be
 * mistyped, and the text box could be, and was.
 *
 * Lifted here rather than copied so the two screens cannot drift. The sheet
 * owns the spinner and nothing else -- it is handed a starting value and
 * gives back whatever was chosen, so each screen keeps its own rules about
 * what that value means.
 */

/** "Thu, Dec 10, 2026" — the format the app has always displayed. */
export function formatDate(d: Date) {
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

/** "9:30 AM" */
export function formatTime(d: Date) {
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

export function DateTimeSheet({
  visible, mode, value, minimumDate, onCancel, onConfirm,
}: {
  visible: boolean;
  mode: 'date' | 'time';
  /** Where the spinner starts. Read once per opening, not continuously. */
  value: Date;
  minimumDate?: Date;
  onCancel: () => void;
  onConfirm: (picked: Date) => void;
}) {
  const c = useThemeColors();
  const s = makeStyles(c);
  const { t, tx } = useTranslation();
  const [temp, setTemp] = useState(value);

  // Re-seeded when the sheet opens, deliberately not while it is open.
  // Watching `value` as well would reset the spinner under the thumb every
  // time the parent re-rendered.
  useEffect(() => {
    if (visible) setTemp(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={s.pickerOverlay}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onCancel} />
        <View style={s.pickerSheet}>
          <View style={s.pickerSheetHdr}>
            <TouchableOpacity onPress={onCancel}>
              <Text style={s.pickerCancel}>{t('cancel')}</Text>
            </TouchableOpacity>
            <Text style={s.pickerSheetTitle}>
              {mode === 'time' ? tx('Select Time') : tx('Select Date')}
            </Text>
            <TouchableOpacity onPress={() => onConfirm(temp)}>
              <Text style={s.pickerDone}>{t('done')}</Text>
            </TouchableOpacity>
          </View>
          <View style={s.pickerContainer}>
            <DateTimePicker
              value={temp}
              mode={mode}
              display="spinner"
              // Android fires once and dismisses itself; iOS streams as the
              // wheel turns and waits for Done.
              onChange={(_, selected) => { if (selected) setTemp(selected); }}
              minimumDate={minimumDate}
              textColor={c.navy}
              themeVariant="light"
            />
          </View>
          {Platform.OS === 'android' && <View style={{ height: 8 }} />}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  pickerOverlay:{flex:1,backgroundColor:'rgba(0,0,0,0.5)',justifyContent:'flex-end'},
  pickerSheet:{backgroundColor:c.card,borderTopLeftRadius:24,borderTopRightRadius:24,paddingBottom:40},
  pickerSheetHdr:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:20,paddingVertical:16,borderBottomWidth:1,borderBottomColor:c.border},
  pickerCancel:{fontSize:16,color:c.textMuted,fontWeight:'500'},
  pickerSheetTitle:{fontSize:16,fontWeight:'700',color:c.text},
  pickerDone:{fontSize:16,color:c.gold,fontWeight:'700'},
  pickerContainer:{backgroundColor:c.card,paddingVertical:8},
});
