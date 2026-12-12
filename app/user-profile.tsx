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
    <SafeAreaView style={s.root} edges={['top']}>
      <Header />
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={s.coverWrap}>
          {/* Only your own cover is available: another person's profile arrives
              as route params (name, initials, colour, photo) and nothing on the
              device stores anyone else's cover, bio or verse. Rather than a flat
              empty block, fall back to a gradient built from that person's own
              accent colour — so "no cover set" reads as designed, which stays
              the right treatment once profiles are real and some genuinely
              have none. */}
          {view.cover ? (
            <Image source={{uri:view.cover}} style={s.cover} resizeMode="cover" />
          ) : (
            <LinearGradient
              colors={coverGradient}
              start={{x:0,y:0}}
              end={{x:1,y:1}}
              style={s.cover}
            />
          )}
          <TouchableOpacity style={s.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color={c.onPrimary} />
          </TouchableOpacity>
          {/* Tappable only when there is a photo to show. Enlarging a circle
              with two letters in it produces two enormous letters, which looks
              like a bug rather than a feature — so with no photo this stays
              the plain View it was and swallows nothing.

              The small avatars in the feed and on comments keep opening the
              person's profile. That is what a tap on those means in every app
              this one is measured against; enlarging is what a tap on the big
              one means, and this is the big one. */}
          <View style={s.avatarWrap}>
            {/* The button wraps the photo, not avatarWrap. avatarWrap is
                absolutely positioned with left:0 right:0, so making it the
                touchable would put an invisible full-width band across the
                cover that opens someone's picture wherever you tapped. */}
            {view.photo ? (
              <TouchableOpacity activeOpacity={0.85} onPress={() => setAvatarFull(true)}>
                <Image source={{uri: view.photo}} style={[s.avatar,{overflow:'hidden'}]} resizeMode="cover"/>
              </TouchableOpacity>
            ) : (
              <View style={[s.avatar,{backgroundColor:color}]}>
                <Text style={s.avatarTxt}>{initials}</Text>
              </View>
            )}
          </View>
        </View>

        <View style={s.personalInfo}>
          <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
            <Text style={s.name}>{displayName}</Text>
            {isChurch && <View style={s.churchBadge}><Text style={s.churchBadgeTxt}>{t('church')}</Text></View>}
          </View>

          {!!(view.city && view.state) && (
            <View style={{flexDirection:'row',alignItems:'center',gap:4,marginTop:10}}>
              <Ionicons name="location-outline" size={14} color={c.textMuted} />
              <Text style={{fontSize:13,color:c.textMuted}}>{view.city}, {view.state}</Text>
            </View>
          )}

          {/* Connect is the whole point of a profile you do not own — without it
              there is no way to build the For You feed. Hidden on your own. */}
          {!isSelf && (
            connected ? (
              <TouchableOpacity
                style={s.connectedBtn}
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
              >
                <Ionicons name="checkmark" size={16} color={c.text} />
                <Text style={s.connectedTxt}>{tx('Connected')}</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={s.connectBtn}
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
              >
                <Ionicons name="add" size={17} color={c.onPrimary} />
                <Text style={s.connectTxt}>{tx('Connect')}</Text>
              </TouchableOpacity>
            )
          )}

          {isSelf ? (
            <TouchableOpacity style={{flexDirection:'row',alignItems:'center',gap:5,marginTop:10}} onPress={() => router.push('/connections')}>
              <Ionicons name="people-outline" size={14} color={c.textMuted} />
              <Text style={{fontSize:13,color:c.textMuted}}>{connectionCount} {connectionCount === 1 ? t('connection') : t('connections')}</Text>
            </TouchableOpacity>
          ) : typeof snapshot?.connectionCount === 'number' ? (
            <View style={{flexDirection:'row',alignItems:'center',gap:5,marginTop:10}}>
              <Ionicons name="people-outline" size={14} color={c.textMuted} />
              <Text style={{fontSize:13,color:c.textMuted}}>{snapshot.connectionCount} {snapshot.connectionCount === 1 ? t('connection') : t('connections')}</Text>
            </View>
          ) : null}

          {!!view.bio && (
            <Text style={{fontSize:14,color:c.textSecondary,textAlign:'center',lineHeight:20,marginTop:12,paddingHorizontal:8}}>{view.bio}</Text>
          )}
        </View>

        {/* The Faith Gallery was here. It went from a person's own profile
            tab and from Edit Profile first, which left this one -- the page
            you get when you tap somebody else's name -- as the only place it
            still appeared, showing photos their owner could no longer see or
            manage on their own profile.

            The viewer below and the galleryPhotos it reads are left
            standing, on the same reasoning as in (tabs)/profile.tsx: they
            cost nothing while nothing opens them, and the photos themselves
            are untouched in the store either way. */}

        <Modal visible={photoViewerVisible} transparent animationType="fade" onRequestClose={() => setPhotoViewerVisible(false)}>
          <View style={{flex:1,backgroundColor:'#000'}}>
            <TouchableOpacity
              onPress={() => setPhotoViewerVisible(false)}
              style={{position:'absolute',top:54,right:20,zIndex:10,width:36,height:36,borderRadius:18,backgroundColor:'rgba(255,255,255,0.15)',alignItems:'center',justifyContent:'center'}}
            >
              <Ionicons name="close" size={20} color="#fff" />
            </TouchableOpacity>
            <FlatList
              data={galleryItems}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              initialScrollIndex={photoViewerIndex}
              getItemLayout={(_, i) => ({ length: Dimensions.get('window').width, offset: Dimensions.get('window').width * i, index: i })}
              keyExtractor={(item) => item.uri}
              renderItem={({ item }) => (
                <View style={{width:Dimensions.get('window').width,flex:1,justifyContent:'center'}}>
                  <Image source={{uri:item.uri}} style={{width:'100%',height:'70%'}} resizeMode="contain" />
                  <View style={{paddingHorizontal:20,paddingTop:16}}>
                    {item.post ? (
                      <>
                        {!!item.post.content && (
                          <Text style={{color:'#fff',fontSize:14,lineHeight:20,marginBottom:14}}>{item.post.content}</Text>
                        )}
                        <View style={{flexDirection:'row',alignItems:'center',gap:20}}>
                          <TouchableOpacity style={{flexDirection:'row',alignItems:'center',gap:6}} onPress={() => toggleLike(item.post!.id)}>
                            <Ionicons name={item.post.liked ? 'heart' : 'heart-outline'} size={20} color={item.post.liked ? '#e74c6f' : '#fff'} />
                            <Text style={{color:'#fff',fontSize:13,fontWeight:'600'}}>{item.post.likes}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={{flexDirection:'row',alignItems:'center',gap:6}}
                            onPress={() => { setPhotoViewerVisible(false); router.push({ pathname: '/comments', params: { postId: item.post!.id } }); }}
                          >
                            <Ionicons name="chatbubble-outline" size={18} color="#fff" />
                            <Text style={{color:'#fff',fontSize:13,fontWeight:'600'}}>{item.post.comments.length}</Text>
                          </TouchableOpacity>
                        </View>
                      </>
                    ) : (
                      <Text style={{color:'rgba(255,255,255,0.5)',fontSize:12}}>{t('sharedToFaithGallery')}</Text>
                    )}
                  </View>
                </View>
              )}
            />
          </View>
        </Modal>

        {/* The tab bar is a single non-interactive tab, so it is a heading, not
            navigation. With no posts it labels a list that is not there —
            dropping it and tightening the empty state saves roughly 170px of
            chrome on a profile that has nothing to show, which is most of them
            until people fill their profiles in. */}
        {userPosts.length > 0 && (
          <View style={s.tabsRow}>
            <View style={[s.tab, s.tabActive]}>
              <Text style={[s.tabTxt, s.tabTxtActive]}>{t('posts')}</Text>
            </View>
          </View>
        )}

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

        <View style={{height:40}} />
      </ScrollView>
      {/* Outside the ScrollView, the same as the community feed and your own
          profile render it. Without this the button above had a handler and
          still did nothing, because there was no sheet for it to open. */}
      <PostShareSheet post={shareTarget} onClose={() => setShareTarget(null)} />

      {/* Same shape as the event banner viewer in event-detail.tsx: near-black
          ground, close button top right, `contain` so a portrait photo is
          shown whole rather than cropped to fill. Tapping the background
          closes it too — the button is for people who look for a button. */}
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
    </SafeAreaView>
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
  coverWrap:{position:'relative'},
  cover:{width:'100%',height:160,backgroundColor:c.primary},
  backBtn:{position:'absolute',top:14,left:14,width:36,height:36,borderRadius:18,backgroundColor:'rgba(0,0,0,0.35)',alignItems:'center',justifyContent:'center'},
  avatarWrap:{position:'absolute',bottom:-40,left:0,right:0,alignItems:'center'},
  avatar:{width:80,height:80,borderRadius:40,alignItems:'center',justifyContent:'center',borderWidth:3,borderColor:c.card,shadowColor:'#000',shadowOffset:{width:0,height:2},shadowOpacity:0.15,shadowRadius:6},
  avatarTxt:{color:c.onPrimary,fontWeight:'700',fontSize:22},
  personalInfo:{paddingHorizontal:16,alignItems:'center',paddingTop:48,paddingBottom:16},
  name:{fontSize:19,fontWeight:'700',color:c.text,fontFamily:undefined},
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
