import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../lib/i18n';
import { title as titleFor, detail as detailFor } from '../lib/suspension';
import type { Suspension } from '../lib/suspension';

/**
 * What a suspended account sees at the top of the feed.
 *
 * The database already refuses the write (60_suspension.sql). Without this,
 * the Post button would simply do nothing, which reads as a broken app:
 * people try again, then again, then write to support. A sentence saying
 * what happened, why, and until when turns a bug report into an answer.
 *
 * Red rather than the app's gold. Every other banner in FourCircle is
 * something nice; this one should not be mistaken for one at a glance.
 */
export function SuspensionBanner({ suspension }: { suspension: Suspension | null }) {
  const { tx } = useTranslation();
  if (!suspension) return null;
  return (
    <View style={s.wrap} accessibilityRole="alert">
      <View style={s.row}>
        <Ionicons name="alert-circle" size={20} color="#b3261e" style={s.icon} />
        <View style={s.body}>
          <Text style={s.title}>{titleFor(suspension, tx)}</Text>
          <Text style={s.detail}>{detailFor(suspension, tx)}</Text>
          {!!suspension.reason && (
            // Their words, verbatim, in quotes. Paraphrasing a moderation
            // decision is how a disagreement about behaviour turns into a
            // disagreement about what was said.
            <Text style={s.reason}>&ldquo;{suspension.reason}&rdquo;</Text>
          )}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    backgroundColor: '#fdecea',
    borderWidth: 1,
    borderColor: '#f3c6c1',
    borderRadius: 14,
    padding: 14,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  icon: { marginRight: 10, marginTop: 1 },
  body: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700', color: '#8c1d18', marginBottom: 4 },
  detail: { fontSize: 13, lineHeight: 19, color: '#5f1b16' },
  reason: {
    fontSize: 13, lineHeight: 19, color: '#5f1b16',
    fontStyle: 'italic', marginTop: 8,
  },
});
