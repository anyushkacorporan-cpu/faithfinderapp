import { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, Modal, Alert, Image, ActivityIndicator, RefreshControl} from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { extractFirstUrl, fetchLinkPreview, LinkPreviewData } from '../../src/lib/linkPreview';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Header from '../../src/components/Header';
import { getDailyVerse } from '../../src/lib/dailyVerse';
import { useThemeColors, ThemeColors } from '../../src/lib/theme';
import { TAB_BAR_CLEARANCE } from '../../src/lib/tabBar';
import { useConfirm } from '../../src/components/Confirm';
import { useToast } from '../../src/components/Toast';
import { getCurrentCityState } from '../../src/lib/userLocation';
import { useSettings } from '../../src/lib/settingsStore';
import { useTranslation } from '../../src/lib/i18n';
import { PostCard } from '../../src/components/PostCard';
import { SuspensionBanner } from '../../src/components/SuspensionBanner';
import { fetchSuspension } from '../../src/lib/profileSync';
import { blockedToast, isActive } from '../../src/lib/suspension';
import type { Suspension } from '../../src/lib/suspension';
import { PostShareSheet } from '../../src/components/PostShareSheet';
import { usePosts, addPost, toggleLike, Post, editPost, deletePost, reportPost, isAuthoredBy,
  loadMorePosts, useFeedPaging, syncPostsFromServer } from '../../src/lib/postsStore';
import { getUser } from '../../src/lib/userStore';
import { displayName as userDisplayName, displayInitials as userDisplayInitials } from '../../src/lib/userStore';
import { useConnections, isConnected } from '../../src/lib/connectionsStore';
import { blockUser, isBlocked, useBlocked } from '../../src/lib/blockStore';
import { hidePost, isHidden, useHidden } from '../../src/lib/hiddenStore';
import { searchPeople, PersonResult } from '../../src/lib/profilesStore';
import { addConnection, isConnectedTo } from '../../src/lib/connectionsStore';

import { KeyboardScreen, KEYBOARD_SCROLL_PROPS } from '../../src/components/KeyboardScreen';
type Visibility = 'public' | 'connections';

export default function CommunityScreen() {
  const c = useThemeColors();
  const s = makeStyles(c);
  // The specified grey for the search field's icon and its placeholder. A
  // light-mode value, so dark mode keeps the theme's own placeholder tone.
  const searchGrey = c.isDark ? c.placeholder : '#6B6B76';
  const { showConfirm } = useConfirm();
  const [activeTab, setActiveTab] = useState<'foryou'|'discover'>('foryou');
  const allPosts = usePosts();
  const { showToast } = useToast();
  const appSettings = useSettings();
  const { t, tx } = useTranslation();
  const connections = useConnections();
  const user = getUser();


  const connectedNames = connections.map(c => c.name);
  const displayName = userDisplayName(user);
  const initials = userDisplayInitials(user);
  // When "Public Profile" is off, the user's own posts are kept out of the
  // public Discover feed (strangers can't see them) — they still show under
  // "For You" for the user and their connections.
  const isPublicProfile = appSettings.privacy.publicProfile;
  // Re-render when the block list changes so a block takes effect immediately.
  useBlocked();
  // Re-render when either list changes so an unhide or unblock shows at once.
  useHidden();
  const visible = allPosts.filter(p => !isBlocked(p.authorId, p.authorName) && !isHidden(p.id));
  const { loadingMore } = useFeedPaging();

  const posts = activeTab === 'foryou'
    ? visible.filter(p =>
        isAuthoredBy(p, user.id, displayName) || connectedNames.includes(p.authorName)
      )
    : visible.filter(p =>
        (p.feed === 'discover' || p.feed === 'both') &&
        !(!isPublicProfile && isAuthoredBy(p, user.id, displayName))
      );

  const [showCreate, setShowCreate] = useState(false);
  const [menuPost, setMenuPost] = useState<Post | null>(null);
  const [reportPostTarget, setReportPostTarget] = useState<Post | null>(null);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [editText, setEditText] = useState('');
  // Which post's Repost/Share sheet is open. The sheet itself lives in
  // PostShareSheet, which the profile screen renders too.
  const [shareTarget, setShareTarget] = useState<Post | null>(null);

  // Finding people, from the top of the feed. Sits in the header slot beside
  // the bell rather than in the scroll, so it does not move as posts load.
  const [peopleQuery, setPeopleQuery] = useState('');
  const peopleResults: PersonResult[] = peopleQuery.trim()
    ? searchPeople(peopleQuery, { excludeId: user.id })
    : [];
  // Asked of the server on open rather than remembered, because a
  // suspension can start or end while the app is running.
  const [suspension, setSuspension] = useState<Suspension | null>(null);
  useEffect(() => { void fetchSuspension().then(setSuspension); }, []);

  const [newPostText, setNewPostText] = useState('');
  const [isPosting, setIsPosting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Pull-to-refresh used to wait 800ms and fetch nothing: the spinner turned,
  // the feed did not change, and a post someone else had just written stayed
  // invisible until the app was restarted.
  async function handleRefresh() {
    setRefreshing(true);
    try { await syncPostsFromServer(); } finally { setRefreshing(false); }
  }
  const [newPostImages, setNewPostImages] = useState<string[]>([]);
  const MAX_POST_PHOTOS = 20;
  const [detectedUrl, setDetectedUrl] = useState<string | null>(null);
  const [linkPreviewData, setLinkPreviewData] = useState<LinkPreviewData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [visibility, setVisibility] = useState<Visibility>('public');
  // Only church accounts can mark a post as an announcement.
  const [isAnnouncement, setIsAnnouncement] = useState(false);
  const [showLocation, setShowLocation] = useState(true);

  async function handleCreatePost() {
    if (isPosting) return;
    // The database refuses this anyway. Stopping here is about saying why:
    // without it the button does nothing, which reads as a broken app and
    // arrives as a support email rather than as an answer. isActive is
    // re-checked rather than trusted, so a suspension that expired while
    // the app was open does not keep somebody out.
    if (isActive(suspension)) {
      const t = blockedToast(suspension!, tx);
      showToast(t.title, t.body, 'error');
      setShowCreate(false);
      return;
    }
    // A post needs *something* — but photos are something. Requiring text
    // meant attaching pictures, tapping Post, and watching nothing happen,
    // with no error to explain it.
    if (!newPostText.trim() && newPostImages.length === 0) {
      showToast(tx('Nothing to post'), tx('Write something or add a photo.'), 'error');
      return;
    }
    setIsPosting(true);

    let city: string | undefined;
    let state: string | undefined;
    if (appSettings.location.locationEnabled) {
      const loc = await getCurrentCityState();
      if (loc) { city = loc.city; state = loc.state; }
    }

    const announcing = user.accountType === 'church' && isAnnouncement;

    addPost({
      images: newPostImages.length ? newPostImages : undefined,
      linkUrl: detectedUrl || undefined,
      linkPreview: linkPreviewData || undefined,
      authorName: displayName, authorInitials: initials,
      authorType: user.accountType === 'church' ? 'church' : 'personal',
      authorColor: '#667eea', authorPhoto: user.profilePhoto, content: newPostText.trim(), time: 'now',
      city,
      state,
      feed: visibility === 'public' ? 'discover' : 'foryou',
      isAnnouncement: announcing,
      // Stamp the claimed church so the post shows on that church's page.
      churchPlaceId: user.accountType === 'church' ? user.placeId : undefined,
      churchName: user.accountType === 'church' ? user.churchName : undefined,
    });
    // The announcement notification is not made here any more. It used to be
    // faked on this phone, which meant it reached exactly one follower — the
    // person writing it, and only if they followed their own church. The
    // insert now fans it out to every follower server-side.
    setNewPostText(''); setNewPostImages([]); setDetectedUrl(null); setLinkPreviewData(null);
    setShowCreate(false); setVisibility('public'); setShowLocation(true); setIsAnnouncement(false);
    setIsPosting(false);
  }

  function openProfile(post: Post) {
    router.push({
      pathname: '/user-profile',
      params: { authorId: post.authorId || '', name: post.authorName, initials: post.authorInitials, color: post.authorColor, type: post.authorType, city: post.city || '', state: post.state || '', photo: post.authorPhoto || '' }
    });
  }

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <Header
        left={
          <View style={s.peopleSearchRow}>
            <Ionicons name="search-outline" size={18} color={searchGrey} />
            <TextInput
              style={s.peopleSearchInput}
              value={peopleQuery}
              onChangeText={setPeopleQuery}
              placeholder={tx('Search for connections...')}
              placeholderTextColor={searchGrey}
              autoCorrect={false}
              autoCapitalize="words"
              returnKeyType="search"
            />
            {!!peopleQuery && (
              <TouchableOpacity onPress={() => setPeopleQuery('')}>
                {/* Same 18 and same grey as the magnifier at the other end
                    of the field, which it had drifted away from. Still the
                    filled glyph: this one is a button, not a label. */}
                <Ionicons name="close-circle" size={18} color={searchGrey} />
              </TouchableOpacity>
            )}
          </View>
        }
      />
      {!!peopleQuery.trim() && (
        <View style={s.peopleResults}>
          <Text style={s.peopleResultsTitle}>
            {tx('People')} ({peopleResults.length})
          </Text>
          {peopleResults.length === 0 ? (
            <Text style={s.peopleNoResults}>{tx('No one found by that name.')}</Text>
          ) : (
            <ScrollView style={{maxHeight:260}} keyboardShouldPersistTaps="handled">
              {peopleResults.map(p => {
                const already = isConnectedTo(p.id, p.name);
                return (
                  <View key={p.id} style={s.peopleRow}>
                    {p.photo ? (
                      <Image source={{uri:p.photo}} style={s.peopleAvatar} resizeMode="cover" />
                    ) : (
                      <View style={[s.peopleAvatar,{backgroundColor:p.color||c.navy,alignItems:'center',justifyContent:'center'}]}>
                        <Text style={s.peopleAvatarTxt}>{p.initials || p.name.slice(0,2).toUpperCase()}</Text>
                      </View>
                    )}
                    <TouchableOpacity
                      style={{flex:1,minWidth:0}}
                      onPress={() => router.push({ pathname:'/user-profile', params:{ authorId:p.id, name:p.name, initials:p.initials||'', color:p.color||'', type:p.accountType==='church'?'church':'user' } })}
                    >
                      <Text style={s.peopleName} numberOfLines={1}>{p.name}</Text>
                      {/* Name, photo and city only — the same fields a search
                          result carries everywhere else in the app. */}
                      {!!(p.city && p.state) && (
                        <Text style={s.peopleMeta} numberOfLines={1}>{p.city}, {p.state}</Text>
                      )}
                    </TouchableOpacity>
                    {already ? (
                      <Text style={s.peopleConnected}>{tx('Connected')}</Text>
                    ) : (
                      <TouchableOpacity style={s.peopleConnectBtn} onPress={() => {
                        addConnection({
                          id: p.id, name: p.name,
                          type: p.accountType === 'church' ? 'church' : 'user',
                          color: p.color || c.navy,
                          initials: p.initials || p.name.slice(0,2).toUpperCase(),
                        });
                        showToast(tx('Connected'), tx('You will now see posts from') + ' ' + p.name, 'success');
                      }}>
                        <Text style={s.peopleConnectTxt}>{t('connect')}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}

      <View style={s.tabBar}>
        <View style={s.tabToggle}>
          {(['foryou','discover'] as const).map(tab => (
            <TouchableOpacity key={tab} style={[s.tabPill, activeTab===tab&&s.tabPillActive]} onPress={() => setActiveTab(tab)}>
              <Text style={[s.tabPillTxt, activeTab===tab&&s.tabPillTxtActive]}>{tab === 'foryou' ? t('forYou') : t('discover')}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Daily verse — sits under the feed switcher so it reads as a banner
          over the posts rather than a header over the whole app. Set small and
          italic so it reads as a quiet epigraph over the feed rather than
          competing with the posts under it. */}
      <View style={s.verseBar}>
        <View style={s.verseAccent} />
        <Text style={s.verseTxt}>{getDailyVerse(appSettings.appearance.language).text} <Text style={s.verseRef}>— {getDailyVerse(appSettings.appearance.language).reference}</Text></Text>
      </View>

      {/* The way into the composer, in the place a feed puts it: your own face
          and a field that is really a button. It opens the same modal the dark
          Post button in the switcher row used to open — same state, same
          screen, one call.

          Only a bottom rule: the verse bar above already draws its own bottom
          border, and a second one here would read as a 2px line. */}
      <View style={s.composeRow}>
        {(user.profilePhoto || user.avatar) ? (
          <Image source={{uri: user.profilePhoto || user.avatar}} style={s.composeRowAvatar} resizeMode="cover" />
        ) : (
          <View style={[s.composeRowAvatar, s.composeRowAvatarEmpty]}>
            <Text style={s.composeRowInitials}>{initials}</Text>
          </View>
        )}
        <TouchableOpacity style={s.composeRowField} activeOpacity={0.7} onPress={() => setShowCreate(true)}>
          <Text style={s.composeRowFieldTxt}>{tx('What\'s on your heart?')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
            {...KEYBOARD_SCROLL_PROPS} style={s.scroll} showsVerticalScrollIndicator={false}
            // Within a screen of the bottom, fetch the next page. A tab's
            // filter can leave few posts showing out of a full page held, so
            // this may fire again immediately and page on down — which is the
            // point: the store's own guards stop it at the end.
            scrollEventThrottle={200}
            onScroll={e => {
              const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
              const fromBottom = contentSize.height - contentOffset.y - layoutMeasurement.height;
              if (fromBottom < layoutMeasurement.height) void loadMorePosts();
            }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={c.gold} colors={[c.gold]} />}>
        <SuspensionBanner suspension={isActive(suspension) ? suspension : null} />
        {posts.length === 0 && activeTab === 'foryou' && (
          <View style={s.emptyFeed}>
            <Ionicons name="people-outline" size={48} color={c.placeholder} />
            <Text style={s.emptyTitle}>{t('yourFeedQuiet')}</Text>
            <Text style={s.emptySub}>{t('connectWithChurches')}</Text>
            <TouchableOpacity style={s.emptyBtn} onPress={() => setActiveTab('discover')}>
              <Text style={s.emptyBtnTxt}>{t('browseDiscover')}</Text>
            </TouchableOpacity>
          </View>
        )}
        {posts.map(post => (
          <PostCard key={post.id} post={post} showLocation={!!(post.city && post.state)}
            isOwnPost={isAuthoredBy(post, user.id, displayName)}
            onLike={() => toggleLike(post.id)}
            onComment={() => router.push({ pathname: '/comments', params: { postId: post.id } })}
            onShare={() => setShareTarget(post)}
            onOpenProfile={() => openProfile(post)}
            onMenu={() => setMenuPost(post)}
          />
        ))}
        {/* Only while a page is actually in flight. A permanent "no more posts"
            line at the bottom of a feed of four posts reads as an error. */}
        {loadingMore && (
          <View style={{ paddingVertical: 20, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={c.gold} />
          </View>
        )}
        <View style={{ height: TAB_BAR_CLEARANCE }} />
      </ScrollView>

      {/* Create Post */}
      <Modal visible={showCreate} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex:1, backgroundColor: c.bg }} edges={['top']}>
          <View style={s.modalHdr}>
            <TouchableOpacity onPress={() => { setShowCreate(false); setNewPostText(''); setNewPostImages([]); setDetectedUrl(null); setLinkPreviewData(null); setDetectedUrl(null); setLinkPreviewData(null); }}>
              <Text style={s.cancelTxt}>{t('cancel')}</Text>
            </TouchableOpacity>
            <Text style={s.modalTitle}>{t('newPost')}</Text>
            <TouchableOpacity style={[s.postBtn, (!newPostText.trim()||isPosting)&&{opacity:0.4}]} onPress={handleCreatePost} disabled={!newPostText.trim()||isPosting}>
              <Text style={s.postBtnTxt}>{t('post')}</Text>
            </TouchableOpacity>
          </View>
          {/* dismissOnTap off: this screen's content is a scroll view, so the
          wrapper catches no tap the scroll view has not already taken — but it
          claims the responder on touch-down and swallows horizontal drags,
          which stops the row of chips below from being swiped. The scroll view
          now dismisses on drag instead. */}
          <KeyboardScreen dismissOnTap={false}>
            <ScrollView {...KEYBOARD_SCROLL_PROPS} contentContainerStyle={{paddingBottom:40}}>
              <View style={s.composeAuthor}>
                <View style={[s.composeAvatar,{backgroundColor:'#667eea'}]}>
                  <Text style={s.composeAvatarTxt}>{initials}</Text>
                </View>
                <View style={{flex:1}}>
                  <Text style={s.composeAuthorName}>{displayName}</Text>
                  <TouchableOpacity
                    style={s.visToggle}
                    onPress={() => setVisibility(visibility === 'public' ? 'connections' : 'public')}
                  >
                    <Ionicons name={visibility==='public'?'earth':'people'} size={13} color={c.text}/>
                    <Text style={s.visToggleTxt}>{visibility==='public'?t('visibilityPublic'):t('connections')}</Text>
                    <Ionicons name="swap-horizontal" size={13} color={c.textMuted}/>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Announcements are a church-only capability: they notify every
                  follower, so a personal account never sees this control. */}
              {user.accountType === 'church' && (
                <TouchableOpacity
                  style={[s.announceToggle, isAnnouncement && s.announceToggleOn]}
                  onPress={() => setIsAnnouncement(v => !v)}
                  activeOpacity={0.85}
                >
                  <View style={[s.announceIcon, isAnnouncement && {backgroundColor:c.gold}]}>
                    <Ionicons name="megaphone" size={15} color={isAnnouncement ? c.onPrimary : c.gold}/>
                  </View>
                  <View style={{flex:1}}>
                    <Text style={[s.announceLabel, isAnnouncement && {color:c.text}]}>{tx('Post as announcement')}</Text>
                    <Text style={s.announceDesc}>{tx('Notifies everyone who follows your church')}</Text>
                  </View>
                  <Ionicons
                    name={isAnnouncement ? 'checkmark-circle' : 'ellipse-outline'}
                    size={22}
                    color={isAnnouncement ? c.gold : c.placeholder}
                  />
                </TouchableOpacity>
              )}
              <TextInput
                style={s.composeInput}
                placeholder={tx('What\'s on your heart?')}
                placeholderTextColor={c.placeholder}
                value={newPostText}
                onChangeText={(t) => {
                  setNewPostText(t);
                  const url = extractFirstUrl(t);
                  if (url && url !== detectedUrl) {
                    setDetectedUrl(url);
                    setLoadingPreview(true);
                    setLinkPreviewData(null);
                    fetchLinkPreview(url).then(data => {
                      setLinkPreviewData(data);
                      setLoadingPreview(false);
                    });
                  } else if (!url && detectedUrl) {
                    setDetectedUrl(null);
                    setLinkPreviewData(null);
                  }
                }}
                multiline
                autoFocus
              />

              {/* One photo fills the width, as before. Several become a strip
                  you scroll — each with its own remove button, so a wrong one
                  can be taken out without starting the selection again. */}
              {newPostImages.length === 1 && (
                <View style={{marginHorizontal:16,marginBottom:12,position:'relative'}}>
                  <Image source={{uri:newPostImages[0]}} style={{width:'100%',height:280,borderRadius:14,backgroundColor:c.cardAlt}} resizeMode="contain"/>
                  <TouchableOpacity
                    style={{position:'absolute',top:8,right:8,width:28,height:28,borderRadius:14,backgroundColor:'rgba(0,0,0,0.55)',alignItems:'center',justifyContent:'center'}}
                    onPress={() => setNewPostImages([])}
                  >
                    <Ionicons name="close" size={16} color="#fff"/>
                  </TouchableOpacity>
                </View>
              )}

              {newPostImages.length > 1 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:12}} contentContainerStyle={{paddingHorizontal:16,gap:8}}>
                  {newPostImages.map((uri, i) => (
                    <View key={`${uri}-${i}`} style={{position:'relative'}}>
                      <Image source={{uri}} style={{width:110,height:110,borderRadius:12,backgroundColor:c.cardAlt}} resizeMode="cover"/>
                      <TouchableOpacity
                        style={{position:'absolute',top:5,right:5,width:24,height:24,borderRadius:12,backgroundColor:'rgba(0,0,0,0.55)',alignItems:'center',justifyContent:'center'}}
                        onPress={() => setNewPostImages(prev => prev.filter((_, j) => j !== i))}
                      >
                        <Ionicons name="close" size={14} color="#fff"/>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              )}

              <TouchableOpacity
                style={{flexDirection:'row',alignItems:'center',gap:8,marginHorizontal:16,marginBottom:14,alignSelf:'flex-start'}}
                onPress={async () => {
                  const {status} = await ImagePicker.requestMediaLibraryPermissionsAsync();
                  if (status !== 'granted') return;
                  const remaining = MAX_POST_PHOTOS - newPostImages.length;
                  if (remaining <= 0) {
                    // Say so. Silently doing nothing when a button is tapped
                    // reads as the button being broken.
                    showToast(
                      tx('Photo limit reached'),
                      `${tx('A post can have up to')} ${MAX_POST_PHOTOS} ${tx('photos')}.`,
                      'error',
                    );
                    return;
                  }
                  // allowsEditing is mutually exclusive with multiple
                  // selection, and is ignored on iOS when both are set — so
                  // the crop step goes, rather than pretending to be there.
                  const result = await ImagePicker.launchImageLibraryAsync({
                    mediaTypes:['images'],
                    allowsMultipleSelection:true,
                    selectionLimit: remaining,
                    quality:0.8,
                  });
                  if (result.canceled) return;
                  // Added to what is already there, so a second trip to the
                  // library extends the post rather than replacing it.
                  const picked = result.assets.map(a => a.uri);
                  // selectionLimit is not enforced on every platform, so the
                  // cap is applied here too — and anything dropped is
                  // reported rather than vanishing between the picker and the
                  // strip.
                  if (picked.length > remaining) {
                    showToast(
                      tx('Photo limit reached'),
                      `${tx('Only the first')} ${remaining} ${tx('were added — a post can have up to')} ${MAX_POST_PHOTOS}.`,
                      'error',
                    );
                  }
                  setNewPostImages(prev => [...prev, ...picked].slice(0, MAX_POST_PHOTOS));
                }}
              >
                <Ionicons name="image-outline" size={18} color={c.gold}/>
                <Text style={{fontSize:13,fontWeight:'600',color:c.gold}}>
                  {newPostImages.length ? `${tx('Add more')} (${newPostImages.length}/${MAX_POST_PHOTOS})` : tx('Add photos')}
                </Text>
              </TouchableOpacity>

              {loadingPreview && (
                <View style={{flexDirection:'row',alignItems:'center',gap:8,marginHorizontal:16,marginBottom:14}}>
                  <ActivityIndicator size="small" color={c.gold}/>
                  <Text style={{fontSize:12,color:c.textMuted}}>{t('fetchingPreview')}</Text>
                </View>
              )}

              {linkPreviewData && !loadingPreview && (
                <View style={{marginHorizontal:16,marginBottom:14,borderWidth:1,borderColor:c.border,borderRadius:14,overflow:'hidden',backgroundColor:c.cardAlt}}>
                  {!!linkPreviewData.image && (
                    <Image source={{uri:linkPreviewData.image}} style={{width:'100%',height:160}} resizeMode="cover"/>
                  )}
                  <View style={{padding:12}}>
                    {!!linkPreviewData.siteName && (
                      <Text style={{fontSize:11,color:c.gold,fontWeight:'700',textTransform:'uppercase',marginBottom:2}}>{linkPreviewData.siteName}</Text>
                    )}
                    {!!linkPreviewData.title && (
                      <Text style={{fontSize:14,fontWeight:'700',color:c.text}} numberOfLines={2}>{linkPreviewData.title}</Text>
                    )}
                    {!!linkPreviewData.description && (
                      <Text style={{fontSize:12,color:c.textMuted,marginTop:3}} numberOfLines={2}>{linkPreviewData.description}</Text>
                    )}
                  </View>
                </View>
              )}

              <View style={s.composeHint}>
                <Ionicons name={visibility==='public'?'earth-outline':'people-outline'} size={13} color={c.gold}/>
                <Text style={s.composeHintTxt}>{visibility==='public'?t('visibleInDiscover'):t('visibleToConnectionsOnly')}</Text>
              </View>
            </ScrollView>
          </KeyboardScreen>
        </SafeAreaView>
      </Modal>

            {/* Post Options Menu */}
      <Modal visible={!!menuPost} transparent animationType="fade" onRequestClose={() => setMenuPost(null)}>
        <TouchableOpacity style={{flex:1,backgroundColor:c.overlay,justifyContent:'flex-end'}} activeOpacity={1} onPress={() => setMenuPost(null)}>
          <View style={{backgroundColor:c.card,borderTopLeftRadius:24,borderTopRightRadius:24,paddingTop:8,paddingBottom:32}}>
            <View style={{width:36,height:4,borderRadius:2,backgroundColor:c.border,alignSelf:'center',marginVertical:10}}/>
            {menuPost && isAuthoredBy(menuPost, user.id, displayName) ? (
              <>
                <TouchableOpacity style={{flexDirection:'row',alignItems:'center',gap:14,paddingHorizontal:20,paddingVertical:16}} onPress={() => {
                  setEditingPost(menuPost); setEditText(menuPost.repostComment || menuPost.content); setMenuPost(null);
                }}>
                  <Ionicons name="create-outline" size={22} color={c.text}/>
                  <Text style={{fontSize:15,fontWeight:'600',color:c.text}}>{t('editPost')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={{flexDirection:'row',alignItems:'center',gap:14,paddingHorizontal:20,paddingVertical:16}} onPress={() => {
                  const target = menuPost;
                  setMenuPost(null);
                  showConfirm({
                    title: tx('Delete Post'),
                    message: tx('Are you sure you want to delete this post? This cannot be undone.'),
                    buttons: [
                      { text: tx('Cancel'), style: 'cancel' },
                      { text: tx('Delete'), style: 'destructive', onPress: () => deletePost(target!.id) },
                    ],
                  });
                }}>
                  <Ionicons name="trash-outline" size={22} color={c.red}/>
                  <Text style={{fontSize:15,fontWeight:'600',color:c.red}}>{t('deletePost')}</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TouchableOpacity style={{flexDirection:'row',alignItems:'center',gap:14,paddingHorizontal:20,paddingVertical:16}} onPress={() => {
                  setReportPostTarget(menuPost); setMenuPost(null);
                }}>
                  <Ionicons name="flag-outline" size={22} color={c.red}/>
                  <Text style={{fontSize:15,fontWeight:'600',color:c.red}}>{t('reportPost')}</Text>
                </TouchableOpacity>

                {/* Reporting asks someone else to act; blocking is the control
                    this person has over their own feed. Both are offered. */}
                <TouchableOpacity style={{flexDirection:'row',alignItems:'center',gap:14,paddingHorizontal:20,paddingVertical:16}} onPress={() => {
                  const target = menuPost;
                  setMenuPost(null);
                  if (!target) return;
                  showConfirm({
                    title: tx('Block') + ' ' + target.authorName,
                    message: tx('You will no longer see their posts or comments anywhere in FourCircle. You can undo this in Settings.'),
                    buttons: [
                      { text: t('cancel'), style: 'cancel' },
                      { text: tx('Block'), style: 'destructive', onPress: () => {
                        blockUser({ id: target.authorId, name: target.authorName });
                        showToast(tx('Blocked'), tx('You will no longer see posts from') + ' ' + target.authorName, 'info');
                      } },
                    ],
                  });
                }}>
                  <Ionicons name="ban-outline" size={22} color={c.red}/>
                  <Text style={{fontSize:15,fontWeight:'600',color:c.red}}>{tx('Block')} {menuPost?.authorName}</Text>
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity style={{flexDirection:'row',alignItems:'center',justifyContent:'center',paddingVertical:16,marginTop:4}} onPress={() => setMenuPost(null)}>
              <Text style={{fontSize:15,fontWeight:'600',color:c.textMuted}}>{t('cancel')}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Report Post Modal */}
      <Modal visible={!!reportPostTarget} transparent animationType="fade" onRequestClose={() => setReportPostTarget(null)}>
        <TouchableOpacity style={{flex:1,backgroundColor:c.overlay,justifyContent:'flex-end'}} activeOpacity={1} onPress={() => setReportPostTarget(null)}>
          <View style={{backgroundColor:c.card,borderTopLeftRadius:24,borderTopRightRadius:24,paddingTop:8,paddingBottom:32}}>
            <View style={{width:36,height:4,borderRadius:2,backgroundColor:c.border,alignSelf:'center',marginVertical:10}}/>
            <Text style={{fontSize:17,fontWeight:'700',color:c.text,textAlign:'center',marginBottom:4}}>{t('reportPost')}</Text>
            <Text style={{fontSize:13,color:c.textMuted,textAlign:'center',marginBottom:14,paddingHorizontal:24}}>{t('whyReporting')}</Text>
            {[
              {id:'spam', label:'Spam'},
              {id:'harassment', label:'Harassment or bullying'},
              {id:'inappropriate', label:'Inappropriate content'},
              {id:'misleading', label:'False or misleading information'},
              {id:'hate_speech', label:'Hate speech'},
              {id:'other', label:'Other'},
            ].map(reason => (
              <TouchableOpacity key={reason.id} style={{paddingHorizontal:20,paddingVertical:14,borderTopWidth:1,borderTopColor:c.rowBorder}} onPress={() => {
                const target = reportPostTarget;
                setReportPostTarget(null);
                reportPost(target!.id, reason.id as any, displayName);
                // Take it out of their feed as well as filing the report. The
                // old copy promised a review by a team that does not exist yet.
                hidePost(target!.id);
                showToast(tx('Reported'), tx("Thanks for telling us. You won't see this post again."), 'info');
              }}>
                <Text style={{fontSize:15,color:c.text}}>{tx(reason.label)}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={{flexDirection:'row',alignItems:'center',justifyContent:'center',paddingVertical:16,marginTop:4}} onPress={() => setReportPostTarget(null)}>
              <Text style={{fontSize:15,fontWeight:'600',color:c.textMuted}}>{t('cancel')}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Edit Post Modal */}
      <Modal visible={!!editingPost} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setEditingPost(null)}>
        <SafeAreaView style={{flex:1,backgroundColor:c.bg}} edges={['top']}>
          <View style={s.modalHdr}>
            <TouchableOpacity onPress={() => setEditingPost(null)}><Text style={s.cancelTxt}>{t('cancel')}</Text></TouchableOpacity>
            <Text style={s.modalTitle}>{t('editPost')}</Text>
            <TouchableOpacity style={s.postBtn} onPress={() => {
              if (editingPost) {
                if (editingPost.repostOf) {
                  editPost(editingPost.id, {}); // marks edited; repostComment handled below
                }
                editPost(editingPost.id, editingPost.repostOf ? {} : { content: editText });
              }
              setEditingPost(null);
            }}>
              <Text style={s.postBtnTxt}>{t('save')}</Text>
            </TouchableOpacity>
          </View>
          <TextInput
            style={s.composeInput}
            multiline
            autoFocus
            value={editText}
            onChangeText={setEditText}
            placeholder={tx('What\'s on your mind?')}
            placeholderTextColor={c.placeholder}
          />
        </SafeAreaView>
      </Modal>

      <PostShareSheet post={shareTarget} onClose={() => setShareTarget(null)} />
    </SafeAreaView>
  );
}


const makeStyles = (c: ThemeColors) => StyleSheet.create({
  // A pill, 44 tall at radius 22, matching the two circles beside it. The
  // height replaces the old vertical padding rather than adding to it.
  // #F4F2EF is the specified light-mode fill; dark mode keeps c.inputBg.
  peopleSearchRow:{flexDirection:'row',alignItems:'center',gap:10,height:44,borderRadius:22,paddingHorizontal:16,backgroundColor:c.isDark?c.inputBg:'#F4F2EF'},
  // Typed text stays c.text. 15/#6B6B76 describes the placeholder, which is
  // set where the field is drawn; what someone types has to stay readable.
  peopleSearchInput:{flex:1,fontSize:15,color:c.text,padding:0},
  peopleResults:{backgroundColor:c.card,paddingHorizontal:16,paddingTop:12,paddingBottom:4,borderBottomWidth:1,borderBottomColor:c.border},
  peopleResultsTitle:{fontSize:12,fontWeight:'700',color:c.textMuted,textTransform:'uppercase',letterSpacing:0.5,marginBottom:8},
  peopleNoResults:{fontSize:13,color:c.textMuted,paddingBottom:14},
  peopleRow:{flexDirection:'row',alignItems:'center',gap:11,paddingVertical:9},
  peopleAvatar:{width:40,height:40,borderRadius:20,overflow:'hidden'},
  peopleAvatarTxt:{color:'#fff',fontSize:13,fontWeight:'700'},
  peopleName:{fontSize:15,fontWeight:'600',color:c.text},
  peopleMeta:{fontSize:12,color:c.textMuted,marginTop:1},
  peopleConnected:{fontSize:10,fontWeight:'700',color:c.gold,letterSpacing:0.4,textTransform:'uppercase'},
  peopleConnectBtn:{backgroundColor:c.primary,borderRadius:100,paddingHorizontal:14,paddingVertical:7},
  peopleConnectTxt:{color:c.onPrimary,fontSize:13,fontWeight:'700'},
  announceToggle:{flexDirection:'row',alignItems:'center',gap:10,marginHorizontal:16,marginTop:12,paddingHorizontal:12,paddingVertical:10,borderRadius:14,borderWidth:1,borderColor:c.border,backgroundColor:c.card},
  announceToggleOn:{borderColor:c.gold,backgroundColor:'rgba(201,169,110,0.10)'},
  announceIcon:{width:30,height:30,borderRadius:9,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(201,169,110,0.16)'},
  announceLabel:{fontSize:13,fontWeight:'700',color:c.textSecondary},
  announceDesc:{fontSize:11,color:c.textMuted,marginTop:1},
  verseBar:{flexDirection:'row',alignItems:'stretch',gap:12,paddingVertical:10,paddingRight:16,paddingLeft:14,borderTopWidth:1,borderTopColor:c.border,borderBottomWidth:1,borderBottomColor:c.border,backgroundColor:c.card},
  verseAccent:{width:3,backgroundColor:c.gold},
  // PlayfairDisplay_400Regular_Italic is already loaded in app/_layout.tsx, so
  // this is a real italic face rather than a slanted regular one.
  verseTxt:{flex:1,fontFamily:'PlayfairDisplay_400Regular_Italic',fontSize:13,color:c.text,lineHeight:19},
  verseRef:{fontFamily:'PlayfairDisplay_400Regular',fontSize:12,color:c.textMuted},
  root:{flex:1,backgroundColor:c.bg},
  // The switcher no longer shares this row with anything, so it spans the
  // width inside the app's usual 16pt gutter.
  tabBar:{flexDirection:'row',alignItems:'center',paddingHorizontal:16,paddingTop:2,paddingBottom:10,backgroundColor:c.card},
  tabToggle:{flex:1,flexDirection:'row',backgroundColor:c.cardAlt,borderRadius:100,padding:3},
  tabPill:{flex:1,paddingVertical:8,borderRadius:100,alignItems:'center'},
  tabPillActive:{backgroundColor:c.card,shadowColor:'#000',shadowOffset:{width:0,height:1},shadowOpacity:0.08,shadowRadius:3},
  tabPillTxt:{fontSize:13,fontWeight:'600',color:c.textMuted},
  tabPillTxtActive:{color:c.text,fontWeight:'700'},
  composeRow:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:16,paddingVertical:10,backgroundColor:c.card,borderBottomWidth:1,borderBottomColor:c.border},
  composeRowAvatar:{width:40,height:40,borderRadius:20,overflow:'hidden'},
  // No colour on the fallback: a plain white disc with a thin rule, so the row
  // stays as quiet as the field beside it.
  composeRowAvatarEmpty:{backgroundColor:c.white,borderWidth:1,borderColor:c.border,alignItems:'center',justifyContent:'center'},
  composeRowInitials:{fontSize:14,fontWeight:'700',color:c.navy},
  // #D6D1C6 and #85858F are the specified light-mode values. Both are light
  // shades, so in dark mode each falls back to the theme's own token rather
  // than drawing a pale outline and pale text on a dark card.
  composeRowField:{flex:1,height:40,justifyContent:'center',paddingHorizontal:14,borderRadius:20,borderWidth:1,borderColor:c.isDark?c.border:'#D6D1C6'},
  composeRowFieldTxt:{fontSize:16,color:c.isDark?c.placeholder:'#85858F'},
  scroll:{flex:1},
  emptyFeed:{alignItems:'center',paddingVertical:64,paddingHorizontal:32,gap:12},
  emptyTitle:{fontSize:17,fontWeight:'700',color:c.text},
  emptySub:{fontSize:13,color:c.textMuted,textAlign:'center',lineHeight:20},
  emptyBtn:{marginTop:8,backgroundColor:c.primary,borderRadius:22,paddingHorizontal:28,paddingVertical:13},
  emptyBtnTxt:{color:c.onPrimary,fontSize:14,fontWeight:'700'},
  modalHdr:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingVertical:14,borderBottomWidth:1,borderBottomColor:c.border},
  cancelTxt:{fontSize:15,color:c.textMuted},
  modalTitle:{fontSize:16,fontWeight:'700',color:c.text},
  postBtn:{backgroundColor:c.primary,borderRadius:100,paddingHorizontal:20,paddingVertical:8},
  postBtnTxt:{color:c.onPrimary,fontSize:14,fontWeight:'700'},
  composeAuthor:{flexDirection:'row',alignItems:'flex-start',gap:12,padding:16,paddingBottom:8},
  composeAvatar:{width:42,height:42,borderRadius:21,alignItems:'center',justifyContent:'center'},
  composeAvatarTxt:{color:c.white,fontWeight:'700',fontSize:15},
  composeAuthorName:{fontSize:15,fontWeight:'700',color:c.text,marginBottom:8},
  visibilityRow:{flexDirection:'row',gap:8},
  visToggle:{flexDirection:'row',alignItems:'center',gap:6,alignSelf:'flex-start',borderWidth:1.5,borderColor:c.border,borderRadius:100,paddingHorizontal:12,paddingVertical:6,marginTop:2},
  visToggleTxt:{fontSize:12,fontWeight:'700',color:c.text},
  visChip:{flexDirection:'row',alignItems:'center',gap:4,borderWidth:1.5,borderColor:c.navy,borderRadius:100,paddingHorizontal:10,paddingVertical:4},
  visChipActive:{backgroundColor:c.navy},
  visChipTxt:{fontSize:11,fontWeight:'700',color:c.text},
  composeInput:{fontSize:16,color:c.text,lineHeight:25,minHeight:140,paddingHorizontal:16,paddingVertical:8,textAlignVertical:'top'},
  locationToggle:{flexDirection:'row',alignItems:'center',gap:10,marginHorizontal:16,paddingVertical:14,borderTopWidth:1,borderTopColor:c.border},
  locationToggleTxt:{flex:1,fontSize:13},
  toggleSwitch:{width:46,height:27,borderRadius:14,backgroundColor:c.cardAlt,padding:3},
  toggleOn:{backgroundColor:c.gold},
  toggleThumb:{width:21,height:21,borderRadius:11,backgroundColor:c.white},
  toggleThumbOn:{transform:[{translateX:19}]},
  composeHint:{flexDirection:'row',alignItems:'flex-start',gap:8,marginHorizontal:16,paddingVertical:10},
  composeHintTxt:{flex:1,fontSize:12,color:c.textMuted,lineHeight:18},
  filterBtn:{flexDirection:'row',alignItems:'center',gap:5,backgroundColor:c.cardAlt,borderWidth:1.5,borderColor:c.border,borderRadius:12,paddingHorizontal:10,paddingVertical:8},
  filterBtnActive:{backgroundColor:c.navy,borderColor:c.navy},
  filterBtnTxt:{fontSize:12,fontWeight:'600',color:c.text},
  resultCount:{fontSize:11,fontWeight:'700',color:c.textMuted,letterSpacing:0.5,textTransform:'uppercase',paddingHorizontal:16,paddingTop:14,paddingBottom:6},
  searchBar:{flex:1,flexDirection:'row',alignItems:'center',gap:8,backgroundColor:c.cardAlt,borderRadius:14,paddingHorizontal:12,paddingVertical:10,borderWidth:1,borderColor:c.border},
  searchInput:{flex:1,fontSize:14,color:c.text,padding:0},
});
