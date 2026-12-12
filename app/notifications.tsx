import { useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Image, Dimensions } from 'react-native';
import { formatRelativeTime } from '../src/lib/postsStore';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
// Gesture Handler 3 dropped the old Swipeable. ReanimatedSwipeable is the
// replacement and takes the same props this screen uses.
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import {
  useSharedValue, useAnimatedReaction, runOnJS,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeColors, ThemeColors } from '../src/lib/theme';
import { useNotifications, useUnreadCount, markRead, markAllRead, clearAllNotifications, clearNotification,
  syncNotificationsFromServer } from '../src/lib/notificationsStore';
import { useTranslation } from '../src/lib/i18n';
import { useProfile } from '../src/lib/profilesStore';
import { useConfirm } from '../src/components/Confirm';

const TYPE_KEYS: Record<string, string> = {
  like: 'typeLike', church_post: 'typeChurchPost', event: 'typeEvent',
  comment: 'typeComment', share: 'typeShare', invite: 'typeInvite', verification: 'typeVerification',
  // Both of these arrive from the server and neither had a key, so the pill
  // beside them rendered empty — a coloured chip with nothing in it.
  announcement: 'typeAnnouncement', follow: 'typeFollow',
};

/**
 * Who the notification is from.
 *
 * The list showed a coloured type icon and nothing else, so a row said what had
 * happened without saying who — the one fact you look for first. The photo is
 * resolved from the profile directory the way CommentAvatar does it, rather
 * than copied onto the notification when it is made: a copy would be frozen at
 * that moment and go stale the next time someone changes their picture.
 *
 * The type icon survives as a badge. It is how the list stays scannable, and
 * losing it to gain the photo would be a trade, not an improvement.
 *
 * Tappable, as of the round that fixed where the rows lead. It was not,
 * deliberately: the row has one action and a second target inside it makes
 * which one fired a matter of where a thumb landed. But the two destinations
 * are not interchangeable -- a like leads to the post, and the only way to
 * reach the person who liked it was to find them by hand -- and a photo is
 * the one part of a row people already expect to be a person's.
 */
function NotifActor({ n, onPress }: { n: any; onPress: () => void }) {
  const c = useThemeColors();
  const s = makeStyles(c);
  const profile = useProfile(n.actorId || undefined, n.actorName || undefined);
  const photo = profile?.photo;

  // No actor at all — an account since deleted, or a type that never had one.
  // The icon on its own is the honest answer there.
  if (!n.actorName) {
    return (
      <View style={[s.notifIconWrap, { backgroundColor: n.color + '20' }]}>
        <Ionicons name={n.icon as any} size={20} color={n.color} />
      </View>
    );
  }

  const initials = n.actorName.trim().split(/\s+/).slice(0, 2)
    .map((w: string) => w[0]).join('').toUpperCase();

  return (
    <TouchableOpacity
      style={s.notifAvatarWrap}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={n.actorName}
    >
      <View style={[s.notifAvatar, !photo && { backgroundColor: profile?.color || n.color }]}>
        {photo
          ? <Image source={{ uri: photo }} style={{ width: '100%', height: '100%' }} />
          : <Text style={s.notifAvatarTxt}>{initials}</Text>}
      </View>
      <View style={[s.notifTypeBadge, { backgroundColor: n.color }]}>
        <Ionicons name={n.icon as any} size={10} color="#fff" />
      </View>
    </TouchableOpacity>
  );
}

/**
 * How far a row has to be dragged before letting go deletes it outright.
 *
 * Half the screen, capped, which is about where Mail and Messages act. Well
 * clear of the 80pt the button itself occupies, so revealing the button and
 * deleting cannot be confused for one another.
 */
const FULL_SWIPE = Math.min(220, Dimensions.get('window').width * 0.5);

/**
 * Delete, behind the row.
 *
 * It was always on screen. ReanimatedSwipeable lays its action container out
 * with StyleSheet.absoluteFill, so the action sits BEHIND the row and is
 * hidden only because the row covers it -- and s.notifRow set no background
 * colour at all, so the row was transparent and the red button showed
 * through it permanently, with "49 minutes ago" printed on top of the word
 * Delete. The fix is the opaque row below; nothing here was wrong.
 *
 * Carrying on past the button deletes without the second tap, which is the
 * behaviour the swipe already implies.
 */
function DeleteAction({ translation, onDelete, label, rowStyle, txtStyle }: {
  translation: SharedValue<number>;
  onDelete: () => void;
  label: string;
  rowStyle: any;
  txtStyle: any;
}) {
  // Once only. The reaction fires on every frame of the drag, and the row is
  // still on screen for the frame or two before the list redraws without it.
  const fired = useSharedValue(false);
  useAnimatedReaction(
    () => translation.value,
    v => {
      'worklet';
      if (!fired.value && v < -FULL_SWIPE) {
        fired.value = true;
        runOnJS(onDelete)();
      }
    },
  );
  return (
    <TouchableOpacity style={rowStyle} onPress={onDelete}>
      <Ionicons name="trash-outline" size={22} color="#fff" />
      <Text style={txtStyle}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function NotificationsScreen() {
  const c = useThemeColors();
  const s = makeStyles(c);
  const { t } = useTranslation();
  const { showConfirm } = useConfirm();
  const notifications = useNotifications();
  const unread = useUnreadCount();

  // The list is synced at app open, which can be hours before anyone taps the
  // bell. Pull again on the way in so it is current when it is actually read.
  useEffect(() => { void syncNotificationsFromServer(); }, []);

  /**
   * Open whoever the notification is from.
   *
   * Separate from the row's own destination on purpose: a like leads to the
   * post, and before this there was no way at all to reach the person who
   * liked it. Marks read too -- the notification has been dealt with either
   * way round.
   */
  function openActor(notif: any) {
    if (!notif.actorId && !notif.actorName) return;
    markRead(notif.id);
    const params: Record<string, string> = {};
    if (notif.actorId) params.authorId = notif.actorId;
    if (notif.actorName) params.name = notif.actorName;
    router.push({ pathname: '/user-profile', params });
  }

  function handleNotifTap(notif: any) {
    markRead(notif.id);
    if (notif.navigateTo) {
      // navigateTo is a string carried on the notification record, so it cannot
      // be checked against the generated route union at compile time. This is
      // the only place in the app that legitimately needs the cast -- every
      // other route is a literal and is type-checked.
      if (notif.navigateParams) {
        router.push({ pathname: notif.navigateTo as any, params: notif.navigateParams });
      } else {
        router.push(notif.navigateTo as any);
      }
    }
  }

  return (
    <GestureHandlerRootView style={{flex:1}}>
    <SafeAreaView style={s.root} edges={['top']}>
      <View style={s.hdr}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={c.text} />
        </TouchableOpacity>
        <Text style={s.hdrTitle}>{t('notifications')}</Text>
        <View style={s.hdrRight}>
          {unread > 0 && (
            <TouchableOpacity style={s.markAllBtn} onPress={markAllRead}>
              <Text style={s.markAllTxt}>{t('markAllRead')}</Text>
            </TouchableOpacity>
          )}
          {notifications.length > 0 && (
            /* It asked nothing and emptied the list. There is no undo, and
               the button sits a thumb's width from Mark all read. */
            <TouchableOpacity style={s.clearAllBtn} onPress={() => showConfirm({
              title: t('clearAllNotificationsQ'),
              message: t('clearAllNotificationsMsg'),
              buttons: [
                { text: t('cancel'), style: 'cancel' },
                { text: t('clearAll'), style: 'destructive', onPress: clearAllNotifications },
              ],
            })}>
              <Text style={s.clearAllTxt}>{t('clearAll')}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {notifications.length === 0 ? (
        <View style={s.emptyNotifs}>
          <Ionicons name="notifications-outline" size={48} color={c.placeholder} />
          <Text style={s.emptyNotifsTxt}>{t('noNotificationsYet')}</Text>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          {notifications.map(n => (
            <Swipeable
              key={n.id}
              friction={2}
              rightThreshold={40}
              renderRightActions={(_progress, translation) => (
                <DeleteAction
                  translation={translation}
                  onDelete={() => clearNotification(n.id)}
                  label={t('delete')}
                  rowStyle={s.deleteAction}
                  txtStyle={s.deleteActionTxt}
                />
              )}
            >
              <TouchableOpacity style={[s.notifRow, !n.read && s.notifRowUnread]} onPress={() => handleNotifTap(n)} activeOpacity={0.75}>
                <NotifActor n={n} onPress={() => openActor(n)} />
                <View style={s.notifContent}>
                  <View style={s.notifTopRow}>
                    {/* Two lines, not one. Titles are built from a name and an action —
                        "Grace Community Church posted an announcement" — and the
                        name is the half that got cut. Spanish runs longer again. */}
                    {/* The name is a second way to the same place as the
                        photo. compose() in notificationsApi builds every
                        actor-bearing title as "<name> did something", so the
                        name can be lifted off the front and made its own
                        target -- as a nested Text, so the sentence still
                        wraps as one sentence rather than breaking into two
                        boxes. A title that does not start with the name, or
                        has no actor at all, is drawn exactly as before. */}
                    <Text style={s.notifTitle} numberOfLines={2}>
                      {!!n.actorName && typeof n.title === 'string' && n.title.startsWith(n.actorName) ? (
                        <>
                          <Text style={s.notifName} onPress={() => openActor(n)}>
                            {n.actorName}
                          </Text>
                          {n.title.slice(n.actorName.length)}
                        </>
                      ) : n.title}
                    </Text>
                    {!n.read && <View style={s.unreadDot} />}
                  </View>
                  <Text style={s.notifBody} numberOfLines={2}>{n.body}</Text>
                  <View style={s.notifBottomRow}>
                    <View style={[s.typePill, { backgroundColor: n.color + '18' }]}>
                      <Text style={[s.typePillTxt, { color: n.color }]} numberOfLines={1}>{t(TYPE_KEYS[n.type] as any)}</Text>
                    </View>
                    <Text style={s.notifTime}>{formatRelativeTime(n.createdAt, n.time)}</Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={16} color={c.placeholder} style={s.chevron} />
              </TouchableOpacity>
            </Swipeable>
          ))}
          <View style={{ height: 40 }} />
        </ScrollView>
      )}
    </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root:{flex:1,backgroundColor:c.card},
  hdr:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingVertical:12,borderBottomWidth:1,borderBottomColor:c.border},
  backBtn:{width:36,height:36,borderRadius:12,backgroundColor:c.cardAlt,alignItems:'center',justifyContent:'center'},
  hdrTitle:{fontSize:18,fontWeight:'700',color:c.text},
  hdrRight:{flexDirection:'row',alignItems:'center',gap:8},
  markAllBtn:{backgroundColor:c.cardAlt,borderRadius:100,paddingHorizontal:10,paddingVertical:6},
  markAllTxt:{fontSize:11,fontWeight:'600',color:c.text},
  clearAllBtn:{backgroundColor:'rgba(231,76,111,0.1)',borderRadius:100,paddingHorizontal:10,paddingVertical:6},
  clearAllTxt:{fontSize:11,fontWeight:'600',color:c.red},
  emptyNotifs:{flex:1,alignItems:'center',justifyContent:'center',gap:10,paddingBottom:100},
  emptyNotifsTxt:{fontSize:14,color:c.textMuted,fontWeight:'600'},
  // backgroundColor is the whole of the always-visible-Delete bug. The
  // swipe action is laid out behind the row with absoluteFill, so a row
  // with no background of its own is a window onto it.
  /*
   * alignItems is flex-start, not center: a row with a two-line title and a
   * two-line body is about 80pt tall, and a centred avatar floated in the
   * middle of it instead of sitting beside the name it belongs to.
   *
   * paddingHorizontal is here rather than on the scroll view, which is
   * where it used to be. With it on the scroll view, every row's background
   * -- the unread tint, and the red of a swipe -- stopped 16pt short of
   * both edges and sat in white gutters instead of running to them.
   */
  notifRow:{flexDirection:'row',alignItems:'flex-start',gap:12,paddingVertical:14,paddingHorizontal:16,
    backgroundColor:c.card,borderBottomWidth:1,borderBottomColor:c.cardAlt},
  deleteAction:{backgroundColor:'#ef4444',justifyContent:'center',alignItems:'center',width:80,gap:4},
  deleteActionTxt:{color:'#fff',fontSize:11,fontWeight:'700'},
  /*
    * Unread, visibly.
    *
    * This was the screen's gold at 4%, which over white is #fdfcf9 -- a
    * difference of two values in each channel, which is no difference at
    * all. The dot beside the title was carrying the whole distinction on
    * its own. Same gold, mixed down to 12%, which reads as a tint rather
    * than as a smudge; opaque because an unread row replaces the
    * background outright rather than layering, and it has to cover the
    * delete action behind it.
    */
  notifRowUnread:{backgroundColor:c.isDark?'#312d2c':'#f9f5ee'},
  // A circle, like every other avatar in the column. This was a rounded
  // square, so a notification with no actor was visibly a different kind
  // of thing from the one above it for no reason anyone could name.
  notifIconWrap:{width:46,height:46,borderRadius:23,alignItems:'center',justifyContent:'center',flexShrink:0},
  notifAvatarWrap:{width:46,height:46,flexShrink:0},
  notifAvatar:{width:46,height:46,borderRadius:23,overflow:'hidden',alignItems:'center',justifyContent:'center'},
  notifAvatarTxt:{color:'#fff',fontWeight:'700',fontSize:16},
  // Sits on the circle's lower edge, ringed in the screen's own background so
  // it reads as a badge rather than a smudge on the photo.
  // Ringed in the row's own colour. It was c.bg, which is not what the row
  // is painted in: in dark mode that put a #0f0f13 halo on a #1b1b21 row.
  notifTypeBadge:{position:'absolute',right:-2,bottom:-2,width:20,height:20,borderRadius:10,
    alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:c.card},
  notifContent:{flex:1},
  notifTopRow:{flexDirection:'row',alignItems:'center',gap:6,marginBottom:3},
  notifTitle:{fontSize:14,fontWeight:'700',color:c.text,flex:1},
  // Underlined rather than coloured: the row already carries the type's
  // colour on the badge, and a second coloured thing reads as a second
  // kind of thing.
  notifName:{textDecorationLine:'underline'},
  unreadDot:{width:8,height:8,borderRadius:4,backgroundColor:c.gold,flexShrink:0},
  notifBody:{fontSize:13,color:c.textSecondary,lineHeight:18,marginBottom:6},
  notifBottomRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  typePill:{borderRadius:100,paddingHorizontal:8,paddingVertical:3,flexShrink:1},
  typePillTxt:{fontSize:10,fontWeight:'700'},
  // Never the thing that gives way. The Spanish type labels run long and
  // this is the half somebody actually reads.
  notifTime:{fontSize:11,color:c.textMuted,flexShrink:0,marginLeft:8},
  // The one thing in the row that still wants to be in the middle of it.
  chevron:{alignSelf:'center'},
});
