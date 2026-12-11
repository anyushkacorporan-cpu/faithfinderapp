/**
 * Where tapping a notification should go.
 *
 * Lifted out of notificationsApi so it can be run on its own. That module
 * opens with `import { supabase }`, which drags in the whole client and
 * cannot load outside the app -- and this is the one function in the chain
 * where being wrong means every notification of some type leads to the wrong
 * screen, silently, for as long as nobody complains.
 *
 * It is pure: a row in, a route out, no store and no network.
 */

/** Just the fields of a notification row that bear on where it leads. */
export type DestinationRow = {
  type: string;
  post_id?: string | null;
  comment_id?: string | null;
  event_id?: string | null;
  actor_id?: string | null;
  actor_name?: string | null;
};

export type Destination = {
  navigateTo: string;
  navigateParams?: Record<string, string>;
};

export function notificationDestination(r: DestinationRow): Destination {
  // An event notification names an event and nothing else.
  if (r.event_id) {
    return { navigateTo: '/event-detail', navigateParams: { id: r.event_id } };
  }
  // A like, a comment, a reply, a reshare: the post is the subject, and the
  // comment thread is where a comment or reply actually lives.
  if (r.post_id) {
    return { navigateTo: '/comments', navigateParams: { postId: r.post_id } };
  }
  // The review answering, rather than a person doing something. It belongs
  // on the profile that was verified, which is the reader's own.
  if (r.type === 'verification') {
    return { navigateTo: '/(tabs)/profile' };
  }
  /*
   * A follow names nobody but the follower.
   *
   * This is the bug the whole module exists for. With no post and no event
   * a follow fell through to the Community tab, so "Sam Torres started
   * following you" dropped you into the feed rather than onto Sam Torres --
   * the one thing the notification is about. Anything else that arrives
   * with an actor and no subject is about that actor for the same reason.
   */
  if (r.actor_id || r.actor_name) {
    const params: Record<string, string> = {};
    if (r.actor_id) params.authorId = r.actor_id;
    if (r.actor_name) params.name = r.actor_name;
    return { navigateTo: '/user-profile', navigateParams: params };
  }
  // Nothing to open: no subject and nobody to attribute it to. The feed is
  // the least wrong place to be left.
  return { navigateTo: '/(tabs)/community' };
}
