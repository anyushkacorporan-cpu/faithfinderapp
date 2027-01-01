import { Text, StyleSheet } from 'react-native';
import { useThemeColors } from '../lib/theme';

/**
 * The FourCircle wordmark.
 *
 * Set to match the logo artwork: FOURCIRCLE in caps, in a geometric sans, with
 * the letters close together. Poppins SemiBold is the face; its circular O and
 * C and its straight-legged R are what make the artwork look the way it does,
 * which is why this is not DM Sans or Playfair with `textTransform` on top.
 *
 * There used to be a small gold cross to the left of the name. It is gone at
 * the owner's request, on every screen that shows the wordmark, so the name
 * stands on its own exactly as the logo does.
 *
 * Tracking stays at zero. The artwork is set tight, and letterspacing is the
 * easiest way to make a geometric wordmark stop looking like the original.
 */
export default function Logo({ size = 'medium', tint }: { size?: 'small' | 'medium' | 'large'; tint?: string }) {
  const c = useThemeColors();
  // `tint` pins the wordmark color (used on the always-light auth screens so the
  // logo stays dark navy regardless of the saved theme). Otherwise it follows the theme.
  const textColor = tint ?? c.text;
  // Sized against a real iPhone rather than by eye. "FOURCIRCLE" in this face
  // is about 6.1pt wide for every 1pt of size, so at `large` it fills roughly
  // 60% of the line on an SE and 55% on a Pro Max -- the proportion the logo
  // was approved at. Picking these by eye in a narrow mockup gives a wordmark
  // that looks right in the mockup and small on the phone.
  const fontSize = size === 'large' ? 32 : size === 'small' ? 16 : 22;

  return <Text style={[s.txt, { fontSize, color: textColor }]}>FOURCIRCLE</Text>;
}

const s = StyleSheet.create({
  txt: { fontFamily: 'Poppins_600SemiBold', letterSpacing: 0, includeFontPadding: false },
});
