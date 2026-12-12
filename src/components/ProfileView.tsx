import type { ReactNode } from 'react';
import {
  View, Text, Image, ScrollView, TouchableOpacity, StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors } from '../lib/theme';
import type { ThemeColors } from '../lib/theme';
import { useTranslation } from '../lib/i18n';
import { TAB_BAR_CLEARANCE } from '../lib/tabBar';

/**
 * A profile, drawn the same way whoever is looking.
 *
 * There were two screens. (tabs)/profile.tsx drew your own -- photo left,
 * hanging off the bottom of the cover, name in Playfair, bio under it, one
 * line of facts, Edit Profile level with the photo, bell and gear floating
 * over the cover. user-profile.tsx drew everybody else's, and drew it
 * differently: everything centred, a white header bar instead of icons on
 * the cover, a different name size. The same person looked like two
 * different people depending on who was looking at them.
 *
 * So this is that layout, once, with the handful of genuine differences
 * passed in. The point is not tidiness: it is that the next change to a
 * profile lands on both views, which two screens could never promise.
 *
 * What actually differs, and nothing else:
 *   - the pill level with the photo is Edit Profile, or Connect
 *   - only an owner gets "Change cover" and the camera on their photo
 *   - Activity is private, so a visitor is given one tab
 *   - the "..." on a post is the owner's edit and delete
 *
 * The church layout is NOT this. A church account has its own page --
 * see the redirect in user-profile.tsx -- built around a directory
 * listing, and folding it in here would be pretending two different
 * things are one.
 */
export type ProfileTab = { key: string; label: string };

export function ProfileView({
  isOwnProfile, name, initials, bio, place, coverPhoto, profilePhoto,
  avatarColor, connectionCount, onOpenConnections, isPrivate, ministries,
  actionPill, onPickCover, onPickAvatar, tabs, activeTab, onTab,
  floatingIcons, children,
}: {
  isOwnProfile: boolean;
  name: string;
  initials: string;
  bio?: string;
  /** "City, ST". Already filtered for Show Location by the caller, which
   *  is the only side that knows whose setting applies. */
  place?: string;
  coverPhoto?: string;
  profilePhoto?: string;
  /** Behind the initials when there is no photo. */
  avatarColor?: string;
  connectionCount: number;
  onOpenConnections?: () => void;
  /** Owner only: the lock beside the facts. A visitor is never told. */
  isPrivate?: boolean;
  ministries?: string[];
  /** Level with the photo: Edit Profile for an owner, Connect for a visitor. */
  actionPill?: ReactNode;
  onPickCover?: () => void;
  onPickAvatar?: () => void;
  tabs: ProfileTab[];
  activeTab: string;
  onTab: (key: string) => void;
  /** Pinned over the cover, outside the scroll view, so it stays put. */
  floatingIcons?: ReactNode;
  /** Whatever the active tab shows. */
  children: ReactNode;
}) {
  const c = useThemeColors();
  const s = makeStyles(c);
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView style={s.root} edges={[]}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* marginTop rather than a taller box: a cover starting at y=0 and
            carrying `+ insets.top` of extra height puts a photo under the
            clock and battery and leaves them unreadable on anything but a
            dark, even image. Starting below the inset leaves the screen's
            own background up there. */}
        <View style={[s.coverWrap, { marginTop: insets.top }]}>
          {coverPhoto
            ? <Image source={{ uri: coverPhoto }} style={{ width: '100%', height: 200 }} resizeMode="cover" />
            : <View style={s.cover} />}

          {isOwnProfile && !!onPickCover && (
            <TouchableOpacity style={s.addCoverBtn} onPress={onPickCover}>
              <Ionicons name="camera-outline" size={14} color="#fff" />
              <Text style={s.addCoverTxt}>{coverPhoto ? t('changeCover') : t('addCover')}</Text>
            </TouchableOpacity>
          )}

          <View style={s.avatarWrap}>
            <TouchableOpacity
              style={{ width: 90, height: 90 }}
              activeOpacity={isOwnProfile ? 0.7 : 1}
              disabled={!isOwnProfile || !onPickAvatar}
              onPress={onPickAvatar}
            >
              {profilePhoto
                ? <Image source={{ uri: profilePhoto }} style={[s.avatar, { overflow: 'hidden' }]} resizeMode="cover" />
                : <View style={[s.avatar, !!avatarColor && { backgroundColor: avatarColor }]}>
                    <Text style={s.avatarTxt}>{initials}</Text>
                  </View>}
              {isOwnProfile && !!onPickAvatar && (
                <View style={s.avatarCameraBadge}>
                  <Ionicons name="camera" size={12} color="#fff" />
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* In the cover box rather than below it, because "level with the
              bottom of the photo" is only expressible where the photo is:
              the avatar hangs 45px past the cover, so this shares that
              offset. */}
          {!!actionPill && <View style={s.actionPillSlot}>{actionPill}</View>}
        </View>

        <View style={s.personalInfo}>
          <Text style={s.name}>{name}</Text>
          {!!bio && <Text style={s.bio}>{bio}</Text>}

          {/* One line of plain facts rather than a row of filled chips.
              Location first, then the count, which stays tappable. */}
          <View style={s.infoLine}>
            {!!place && (
              <>
                <Ionicons name="location-outline" size={14} color={headerPalette(c).gold} />
                <Text style={s.infoPlace}>{place}</Text>
                {/* The dot belongs to the place, not the count: with no
                    location there is nothing for it to separate. */}
                <Text style={s.infoDot}>·</Text>
              </>
            )}
            <TouchableOpacity activeOpacity={0.7} onPress={onOpenConnections} disabled={!onOpenConnections}>
              <Text style={s.infoCount}>
                {connectionCount}
                <Text style={s.infoCountWord}>
                  {' '}{connectionCount === 1 ? t('connectionLower') : t('connectionsLower')}
                </Text>
              </Text>
            </TouchableOpacity>
            {isOwnProfile && isPrivate && (
              <>
                <Text style={s.infoDot}>·</Text>
                <Ionicons name="lock-closed" size={13} color={headerPalette(c).gold} />
                <Text style={s.infoPlace}>{t('privateWord')}</Text>
              </>
            )}
          </View>

          {!!ministries?.length && (
            <View style={s.ministriesRow}>
              {ministries.map(m => (
                <View key={m} style={s.ministryTag}><Text style={s.ministryTagTxt}>{m}</Text></View>
              ))}
            </View>
          )}
        </View>

        {/* One tab is a heading, not navigation, but it keeps the rule above
            the posts in the same place for both views -- which is the whole
            point of drawing them from one component. */}
        <View style={s.tabsRow}>
          {tabs.map(tab => (
            <TouchableOpacity
              key={tab.key}
              style={[s.tab, activeTab === tab.key && s.tabActive]}
              onPress={() => onTab(tab.key)}
              disabled={tabs.length < 2}
            >
              <Text style={[s.tabTxt, activeTab === tab.key && s.tabTxtActive]}>{tab.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {children}

        <View style={{ height: TAB_BAR_CLEARANCE }} />
      </ScrollView>

      {/* Outside the ScrollView so they stay pinned: on your own profile the
          settings sheet is the only way into settings, so it must not scroll
          out of reach. */}
      {!!floatingIcons && (
        <View style={[s.floatingIcons, { top: insets.top + 8 }]} pointerEvents="box-none">
          {floatingIcons}
        </View>
      )}
    </SafeAreaView>
  );
}

const headerPalette = (c: ThemeColors) => ({
  body:  c.isDark ? c.textSecondary : '#3A3A46',
  gold:  c.isDark ? c.gold          : '#957020',
  muted: c.isDark ? c.textSecondary : '#6B6B76',
  ink:   c.isDark ? c.text          : '#1F1B3A',
});

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  coverWrap: { position: 'relative', height: 220, marginBottom: 50, overflow: 'visible' },
  cover: { width: '100%', height: 200, backgroundColor: c.navy },
  addCoverBtn: {
    position: 'absolute', bottom: 50, left: 12, flexDirection: 'row', alignItems: 'center',
    gap: 5, backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5,
  },
  addCoverTxt: { color: '#fff', fontSize: 12 },
  avatarWrap: { position: 'absolute', bottom: -45, left: 20, alignItems: 'flex-start' },
  avatar: {
    width: 90, height: 90, borderRadius: 45, backgroundColor: c.navy, borderWidth: 3,
    borderColor: c.card, alignItems: 'center', justifyContent: 'center', shadowColor: c.navy,
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 6,
  },
  avatarTxt: { color: '#fff', fontSize: 32, fontWeight: '700' },
  avatarCameraBadge: {
    position: 'absolute', bottom: 0, right: 0, width: 24, height: 24, borderRadius: 12,
    backgroundColor: c.navy, borderWidth: 2, borderColor: c.card,
    alignItems: 'center', justifyContent: 'center',
  },
  actionPillSlot: { position: 'absolute', bottom: -45, right: 20 },
  personalInfo: { paddingHorizontal: 20, alignItems: 'flex-start', paddingBottom: 24 },
  name: {
    fontFamily: 'PlayfairDisplay_700Bold', fontSize: 22, lineHeight: 28,
    letterSpacing: -0.3, color: c.text, textAlign: 'left',
  },
  bio: {
    fontSize: 16, lineHeight: 24, letterSpacing: 0.1,
    color: headerPalette(c).body, textAlign: 'left', marginTop: 8,
  },
  infoLine: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap',
    columnGap: 6, rowGap: 6, marginTop: 16,
  },
  infoPlace: { fontSize: 14, color: headerPalette(c).gold, fontWeight: '500' },
  infoDot: { fontSize: 14, color: headerPalette(c).muted },
  infoCount: { fontSize: 14, color: headerPalette(c).ink, fontWeight: '600' },
  infoCountWord: { fontSize: 14, color: headerPalette(c).muted, fontWeight: '400' },
  ministriesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  ministryTag: { borderWidth: 1.5, borderColor: c.gold, borderRadius: 100, paddingHorizontal: 16, paddingVertical: 6 },
  ministryTagTxt: { fontSize: 13, color: c.gold, fontWeight: '600' },
  // Copied from church-detail's tabsRow so every profile in the app shares
  // one visual language for the bar above its posts.
  tabsRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: c.border, marginTop: 4 },
  tab: { flex: 1, paddingVertical: 13, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: c.navy },
  tabTxt: { fontSize: 14, fontWeight: '600', color: c.textMuted },
  tabTxtActive: { color: c.text, fontWeight: '700' },
  floatingIcons: { position: 'absolute', right: 12, zIndex: 10 },
});

/** The pill level with the photo, so both views build it the same way. */
export function ProfilePill({ icon, label, onPress, filled }: {
  icon?: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress?: () => void;
  /** Connected reads as a state rather than an invitation. */
  filled?: boolean;
}) {
  const c = useThemeColors();
  const p = pillStyles(c);
  return (
    <TouchableOpacity
      style={[p.pill, filled && p.pillFilled]}
      activeOpacity={0.7}
      onPress={onPress}
      disabled={!onPress}
    >
      {!!icon && <Ionicons name={icon} size={15} color={filled ? c.white : c.text} />}
      <Text style={[p.txt, filled && p.txtFilled]}>{label}</Text>
    </TouchableOpacity>
  );
}

const pillStyles = (c: ThemeColors) => StyleSheet.create({
  pill: {
    height: 40, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 16, borderRadius: 100,
    backgroundColor: c.card, borderWidth: 1, borderColor: c.border,
  },
  pillFilled: { backgroundColor: c.navy, borderColor: c.navy },
  txt: { fontSize: 14, fontWeight: '700', color: c.text },
  txtFilled: { color: c.white },
});
