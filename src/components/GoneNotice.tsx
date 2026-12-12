import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeColors } from '../lib/theme';
import type { ThemeColors } from '../lib/theme';
import { useTranslation } from '../lib/i18n';

/**
 * What a notification opens when the thing it was about is gone.
 *
 * A notification outlives its subject. Somebody likes a post and deletes it;
 * an organiser cancels and removes an event; the notice stays in the list
 * either way, because nothing goes back and rescinds it.
 *
 * comments.tsx answered that with `if (!post) return null`, which renders
 * literally nothing: a blank screen, no header, and no back button, so the
 * only way out was the system swipe. This is a screen with a way off it.
 *
 * It keeps the back button in the same place the real screen has it, so
 * returning to Notifications is the same movement whether the post is there
 * or not.
 */
export function GoneNotice({ message, icon = 'alert-circle-outline' }: {
  message: string;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const c = useThemeColors();
  const s = makeStyles(c);
  const { t } = useTranslation();
  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <View style={s.hdr}>
        <TouchableOpacity
          style={s.backBtn}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
        >
          <Ionicons name="chevron-back" size={24} color={c.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }} />
      </View>
      <View style={s.body}>
        <Ionicons name={icon} size={46} color={c.placeholder} />
        <Text style={s.msg}>{message}</Text>
        <TouchableOpacity style={s.btn} onPress={() => router.back()}>
          <Text style={s.btnTxt}>{t('goBack')}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.card },
  hdr: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8 },
  backBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 32, paddingBottom: 80 },
  msg: { fontSize: 15, color: c.textMuted, fontWeight: '600', textAlign: 'center', lineHeight: 21 },
  btn: {
    marginTop: 6, borderRadius: 100, paddingHorizontal: 20, paddingVertical: 11,
    backgroundColor: c.cardAlt, borderWidth: 1, borderColor: c.border,
  },
  btnTxt: { fontSize: 14, fontWeight: '700', color: c.text },
});
