import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Image, Dimensions, Modal, FlatList, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Header from '../src/components/Header';
import { useThemeColors, ThemeColors } from '../src/lib/theme';
import { useTranslation } from '../src/lib/i18n';
import { useProfile } from '../src/lib/profilesStore';
import { fetchProfileIntoDirectory } from '../src/lib/profileSync';
import { ProfileView, ProfilePill } from '../src/components/ProfileView';
import { usePosts, toggleLike, isAuthoredBy, Post } from '../src/lib/postsStore';
import { isBlocked, useBlocked } from '../src/lib/blockStore';
import { isHidden, useHidden } from '../src/lib/hiddenStore';
import { useUser } from '../src/lib/userStore';
import { useConnectionCount, useConnections, isConnectedTo, addConnection, removeConnection, connectionFromAuthor } from '../src/lib/connectionsStore';
import { useToast } from '../src/components/Toast';
import { useConfirm } from '../src/components/Confirm';
import { PostCard } from '../src/components/PostCard';
import { PostShareSheet } from '../src/components/PostShareSheet';

export default function OtherUserProfileScreen() {
  const c = useThemeColors();
  // Which post has its Repost/Share sheet open. The same state the community
  // feed and your own profile keep, because it opens the same sheet.
  const [shareTarget, setShareTarget] = useState<Post | null>(null);
  const s = makeStyles(c);
  const { t, tx } = useTranslation();
  const params = useLocalSearchParams<{
    id?: string; name?: string; initials?: string; color?: string;
    type?: string; city?: string; state?: string; photo?: string; authorId?: string;
  }>();

  const allPosts = usePosts();
  const displayName = params.name || 'User';
  const initials = params.initials || displayName.slice(0,2).toUpperCase();
  const color = params.color || c.gold;
  // What to display. Your own profile reads live from userStore; anyone
  // else's comes from the directory, with the route params as a last resort
  // for someone this device has never recorded.
  const snapshot = useProfile(params.authorId, displayName);
  /*
   * Whether this is a church, decided in one place.
   *
   * It was `params.type === 'church'`, and five call sites computed that
   * parameter five different ways: community.tsx sends post.authorType,
   * which is 'personal' for a person; a few lines down the same file sends
   * 'user' instead; connections.tsx forwards whatever a connection happens
   * to store; CommentAvatar sends 'church' or 'user'; and ActivityList sent
   * no type at all, so a church opened from the activity list was drawn as
   * a person. The snapshot answers it from the account's own account_type,
   * which is one answer whatever route was taken. The parameter is kept as
   * the first-paint guess, before the fetch lands.
   */
  const isChurch = snapshot ? snapshot.accountType === 'church' : params.type === 'church';
  // Re-render when the block list changes so an unblock shows immediately.
  useBlocked();
  // Blocking has to hold here too. Their posts were hidden from the feeds and
  // from comment threads, but their profile still listed every one of them -
  // so blocking someone and then opening their profile undid the block.
  const authorBlocked = isBlocked(params.authorId, displayName);
  useHidden();
  const userPosts = authorBlocked
    ? []
    : allPosts.filter(p => isAuthoredBy(p, params.authorId, displayName) && !isHidden(p.id));
  const galleryPhotos = userPosts.filter(p => !!p.image).map(p => p.image as string);

  const currentUser = useUser();
  const currentUserDisplayName = currentUser.accountType === 'church'
    ? currentUser.churchName
    : `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim();
  // Prefer ids: two people can share a display name.
  const isSelf =
    (!!params.authorId && !!currentUser.id && params.authorId === currentUser.id) ||
    (!!currentUserDisplayName && currentUserDisplayName === displayName);

  useEffect(() => {
    if (isSelf) {
      router.replace('/profile');
    }
  }, [isSelf]);

  /*
   * Ask the server who this is.
   *
   * Until this, nothing in the app ever read another account's profile --
   * every query against `profiles` was the signed-in account's own row --
   * so this screen had only the name, initials and colour carried on the
   * route, and the cover photo, bio and location were simply missing.
   *
   * Privacy stays the server's business. profiles_select in 03_profiles.sql
   * is `public_profile or auth.uid() = id`, so a private account returns no
   * row, the directory stays empty for them, and everything below falls
   * back to the route exactly as it did before. Nothing here needs to know
   * which it was.
   */
  /**
   * Whether the question "what kind of account is this?" has been answered.
   *
   * Not just cosmetic: until the fetch lands, the only thing the screen has
   * to go on is the route, and the route is wrong often enough that this
   * whole round of work exists. Drawing first and correcting after is what
   * produced the flash of a person's profile before a church's.
   */
  const [resolved, setResolved] = useState(false);
  useEffect(() => {
    if (isSelf) { setResolved(true); return; }
    // Nothing to ask about: an old post carrying only a name. The route is
    // all there is, so there is nothing to wait for.
    if (!params.authorId) { setResolved(true); return; }
    let alive = true;
    void (async () => {
      await fetchProfileIntoDirectory(params.authorId);
      if (alive) setResolved(true);
    })();
    return () => { alive = false; };
  }, [params.authorId, isSelf]);

  /*
   * One layout per kind of account.
   *
   * A church account opened from Community landed here and was drawn as a
   * person with a small "Church" badge on it, while the same church opened
   * from the Churches tab got the real church page -- the photo pager, the
   * About|Posts bar, the service times. Two different pages for one church,
   * depending on where you tapped.
   *
   * So a church is sent to the church page, the same way this screen
   * already sends you to your own profile when the account turns out to be
   * yours. replace, not push, so Back returns to where you came from --
   * Notifications, say -- rather than to this screen on the way past.
   *
   * A church that has not claimed a directory listing has no church page to
   * go to, so it stays here and keeps the badge. Nothing to redirect to is
   * a better reason to stay than a route parameter was.
   */
  const claimedChurchId = snapshot?.claimedChurchId;
  /*
   * Which id the church page should be opened under.
   *
   * A claimed listing wins, because that is the identity the Churches tab
   * uses and saving or following the church from either place should mean
   * the same thing. Without one, the account's own id -- no directory row
   * exists to collide with, so there is nothing to disagree with.
   *
   * This used to require the claimed listing, which was wrong: "is a
   * church" and "has an OSM row behind it" are different questions, and
   * only the first one decides which layout to draw. A church that went
   * through register-church rather than claim-church has no listing --
   * submitVerification() is called there with no argument -- and was left
   * on the person layout for it, with its own name, a pending verification
   * and a public profile. church-detail does not need the listing: it
   * matches posts on the church's NAME as well as a place id, so the posts
   * come through either way.
   */
  const churchPageId = claimedChurchId ? 'db_' + claimedChurchId : (params.authorId || '');
  useEffect(() => {
    if (isSelf || !isChurch || !churchPageId) return;
    router.replace({
      pathname: '/church-detail',
      params: { id: churchPageId, name: snapshot?.name || displayName },
    });
  }, [isSelf, isChurch, churchPageId]);
  const view = {
    cover:        isSelf ? currentUser.coverPhoto   : snapshot?.cover,
    photo:        isSelf ? currentUser.profilePhoto : (snapshot?.photo || params.photo),
    bio:          isSelf ? currentUser.bio          : snapshot?.bio,
    // The directory wins outright once it has an entry, rather than falling
    // back on `||`. Somebody with "Show Location on Profile" off publishes an
    // empty city, and an empty string is falsy — so `||` reached past the
    // answer to the route param, which carries the city of whichever post was
    // tapped to get here and would have put it back on screen.
    city:         snapshot ? snapshot.city  : params.city,
    state:        snapshot ? snapshot.state : params.state,
  };

  const connectionCount = useConnectionCount();
  const { showToast } = useToast();
  const { showConfirm } = useConfirm();
  // Subscribe so the button flips as soon as the state changes anywhere.
  useConnections();
  // Their avatar colour, darkened, gives every profile a distinct cover that is
  // still recognisably theirs. shadeHex keeps it a plain string pair so the
  // gradient types cleanly.
  const coverGradient: [string, string] = [color, shadeHex(color, -0.45)];

  const connectionId = params.authorId || displayName;
  const connected = isConnectedTo(params.authorId, displayName);

  // The gallery is images from their posts plus the ones they curated in Edit
  // Profile. The curated set used to be visible only to its owner, because the
  // directory did not carry it - so a viewer saw a partial gallery.
  const ownGallery = isSelf ? (currentUser.photos || []) : (snapshot?.photos || []);
  const combinedGalleryPhotos = [...new Set([...galleryPhotos, ...ownGallery])];
  const galleryItems = combinedGalleryPhotos.map(uri => ({ uri, post: userPosts.find(p => p.image === uri) || null }));

  // Separate from the gallery's viewer below. That one pages through a list by
  // index; this shows one picture and closes. Sharing it would mean feeding a
  // profile photo into an array it does not belong to.
  const [avatarFull, setAvatarFull] = useState(false);
  const [photoViewerVisible, setPhotoViewerVisible] = useState(false);
  const [photoViewerIndex, setPhotoViewerIndex] = useState(0);

  if (isSelf) {
    return <View style={{flex:1,backgroundColor:c.card}} />;
  }

  /*
   * Do not draw a person until it is certain this is one.
   *
   * Two cases, one screen. Either the answer is still coming -- so anything
   * drawn now is a guess off the route -- or the answer is in and it is a
   * church, which means a redirect is already on its way and the person
   * layout would appear for exactly one frame on the way past. That frame
   * is the flash.
   *
   * A profile this device already knows resolves on the first render with
   * no wait at all, which is most repeat visits.
   */
  const redirectPending = isChurch && !!churchPageId;
  if (redirectPending || (!resolved && !snapshot && !!params.authorId)) {
    return (
      <View style={{flex:1,backgroundColor:c.card,alignItems:'center',justifyContent:'center'}}>
        <ActivityIndicator color={c.gold} />
      </View>
    );
  }

  return (
    <>
      <ProfileView
        isOwnProfile={false}
        name={displayName}
        initials={initials}
        bio={view.bio}
        place={[view.city, view.state].filter(Boolean).join(', ') || undefined}
        coverPhoto={view.cover}
        profilePhoto={view.photo}
        avatarColor={color}
        connectionCount={snapshot?.connectionCount ?? 0}
        tabs={[{ key: 'Posts', label: t('posts') }]}
        activeTab="Posts"
        onTab={() => {}}
        actionPill={
          connected ? (
            <ProfilePill
              icon="checkmark"
              label={tx('Connected')}
              filled
              onPress={() => showConfirm({
                title: tx('Remove connection'),
                message: tx('You will stop seeing their posts in For You.'),
                buttons: [
                  { text: t('cancel'), style: 'cancel' },
                  { text: tx('Remove'), style: 'destructive', onPress: () => {
                    removeConnection(connectionId);
                    showToast(tx('Removed'), displayName, 'info');
                  } },
                ],
              })}
            />
          ) : (
            <ProfilePill
              icon="add"
              label={tx('Connect')}
              onPress={() => {
                addConnection(connectionFromAuthor({
                  authorId: params.authorId,
                  authorName: displayName,
                  authorType: isChurch ? 'church' : 'personal',
                  authorColor: color,
                  authorInitials: initials,
                }));
                showToast(tx('Connected'), tx('You will now see posts from') + ' ' + displayName, 'success');
              }}
            />
          )
        }
      >
        {userPosts.length === 0 ? (
          <View style={s.emptyState}>
            <Ionicons name="document-text-outline" size={26} color={c.placeholder} />
            <Text style={s.emptyTxt}>{t('noPostsYet')}</Text>
          </View>
        ) : (
          <View>
            {userPosts.map(post => (
              <PostCard
                key={post.id}
                post={post}
                showLocation={true}
                onLike={() => toggleLike(post.id)}
                onComment={() => router.push({ pathname: '/comments', params: { postId: post.id } })}
                onShare={() => setShareTarget(post)}
                onOpenProfile={() => {}}
              />
            ))}
          </View>
        )}
      </ProfileView>

      {/* Outside the ScrollView, the same as the community feed and your own
          profile render it. */}
      <PostShareSheet post={shareTarget} onClose={() => setShareTarget(null)} />

      {/* Near-black ground, close button top right, `contain` so a portrait
          photo is shown whole rather than cropped to fill. Tapping the
          background closes it too -- the button is for people who look for
          a button. */}
      <Modal visible={avatarFull} transparent animationType="fade" onRequestClose={() => setAvatarFull(false)}>
        <TouchableOpacity
          style={{flex:1,backgroundColor:'rgba(0,0,0,0.95)',justifyContent:'center',alignItems:'center'}}
          activeOpacity={1}
          onPress={() => setAvatarFull(false)}
        >
          <TouchableOpacity
            style={{position:'absolute',top:60,right:20,zIndex:1,width:40,height:40,borderRadius:20,backgroundColor:'rgba(255,255,255,0.2)',alignItems:'center',justifyContent:'center'}}
            onPress={() => setAvatarFull(false)}
          >
            <Ionicons name="close" size={24} color={c.onPrimary} />
          </TouchableOpacity>
          {!!view.photo && (
            <Image source={{uri: view.photo}} style={{width:'100%',height:'80%'}} resizeMode="contain" />
          )}
        </TouchableOpacity>
      </Modal>
    </>
  );
}

/** Lighten (amount > 0) or darken (amount < 0) a #rrggbb colour. */
function shadeHex(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
    const shifted = amount < 0 ? v * (1 + amount) : v + (255 - v) * amount;
    return Math.max(0, Math.min(255, Math.round(shifted)));
  });
  return '#' + ch.map(v => v.toString(16).padStart(2, '0')).join('');
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  connectBtn:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,marginTop:14,paddingHorizontal:22,paddingVertical:10,borderRadius:100,backgroundColor:c.primary},
  connectTxt:{fontSize:14,fontWeight:'700',color:c.onPrimary},
  connectedBtn:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,marginTop:14,paddingHorizontal:20,paddingVertical:10,borderRadius:100,borderWidth:1,borderColor:c.border,backgroundColor:c.cardAlt},
  connectedTxt:{fontSize:14,fontWeight:'700',color:c.text},
  root:{flex:1,backgroundColor:c.card},
  backBtn:{position:'absolute',top:14,left:14,width:36,height:36,borderRadius:18,backgroundColor:'rgba(0,0,0,0.35)',alignItems:'center',justifyContent:'center'},
  churchBadge:{backgroundColor:'rgba(201,169,110,0.12)',borderRadius:100,paddingHorizontal:8,paddingVertical:2},
  churchBadgeTxt:{fontSize:10,fontWeight:'700',color:c.gold},
  divider:{height:8,backgroundColor:c.card},
  section:{paddingHorizontal:16,paddingVertical:16},
  sectionHdr:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:14},
  sectionTitle:{fontSize:16,fontWeight:'700',color:c.text},
  tabsRow:{flexDirection:'row',borderTopWidth:1,borderBottomWidth:1,borderColor:c.border},
  tab:{flex:1,alignItems:'center',paddingVertical:12},
  tabActive:{borderBottomWidth:2,borderBottomColor:c.navy},
  tabTxt:{fontSize:14,fontWeight:'600',color:c.textMuted},
  tabTxtActive:{color:c.text,fontWeight:'700'},
  emptyState:{paddingVertical:22,alignItems:'center',gap:6,paddingHorizontal:40},
  emptyTxt:{fontSize:13,fontWeight:'600',color:c.textMuted},
});
