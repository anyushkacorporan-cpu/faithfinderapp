import type { ProfileSnapshot } from './profilesStore';

/**
 * A `profiles` row, as the directory needs it.
 *
 * Nothing in the app ever read somebody else's profile. Every single query
 * against `profiles` was `.eq('id', me.id)` or `.eq('id', userId)` -- the
 * signed-in account's own row, always -- so the only source for anyone
 * else's profile was profilesStore, a device-local cache written from
 * getUser(). Opening another account showed their name and initials off the
 * route and nothing else: no cover photo, no bio, because this device had
 * never been told.
 *
 * The server was ready the whole time. 03_profiles.sql:
 *
 *     create policy profiles_select on profiles
 *       for select using (public_profile or auth.uid() = id);
 *
 * A public profile is readable by anyone; a private one only by its owner.
 * So privacy needs no code here at all: a private profile simply returns no
 * row, the directory stays empty for them, and the screen falls back to the
 * name and initials it was given -- which is what a private profile is
 * allowed to show. Hiding fields in the client would have been the weaker
 * answer anyway, since the API would still have handed them over.
 *
 * This module is the mapping, kept pure and apart from the fetch so it can
 * be run without a server.
 */
export type ProfileRow = {
  id?: string | null;
  account_type?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  church_name?: string | null;
  bio?: string | null;
  location?: string | null;
  profile_photo?: string | null;
  cover_photo?: string | null;
  show_location?: boolean | null;
  claimed_church_id?: string | null;
};

/** Initials from a display name, the same two-word rule the app uses. */
export function initialsFor(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2)
    .map(w => w[0] || '').join('').toUpperCase();
}

/** The name an account goes by: a church is its church name. */
export function nameFor(row: ProfileRow): string {
  if ((row.account_type || 'personal') === 'church') {
    return (row.church_name || '').trim();
  }
  return `${row.first_name || ''} ${row.last_name || ''}`.trim();
}

/**
 * A row as the directory holds it, or null when there is nothing to hold.
 *
 * `color` and `connectionCount` are deliberately absent: neither is a column
 * on the server, and publishProfile merges rather than overwrites, so
 * omitting them keeps whatever the device already knew instead of blanking
 * an avatar colour to undefined.
 */
export function rowToSnapshot(row: ProfileRow | null | undefined):
    Omit<ProfileSnapshot, 'updatedAt'> | null {
  if (!row || !row.id) return null;
  const name = nameFor(row);
  // publishProfile refuses an entry with no name, and rightly: an entry
  // keyed to a blank name would match every nameless lookup.
  if (!name) return null;

  // "Show Location on Profile", honoured where it leaves the server rather
  // than where a profile is drawn -- the same reasoning as the local
  // publish in postsStore, which hides the city from everybody except the
  // one person already allowed to see it if you do it in the view.
  const share = row.show_location !== false;
  const [city, state] = (row.location || '').split(',').map(p => p.trim());

  return {
    id: row.id,
    name,
    accountType: (row.account_type || 'personal') === 'church' ? 'church' : 'personal',
    photo: row.profile_photo || undefined,
    cover: row.cover_photo || undefined,
    bio: row.bio || undefined,
    // Empty string, not undefined: publishProfile skips undefined, so a
    // location published before the switch was turned off would survive.
    city: share ? (city || undefined) : '',
    state: share ? (state || undefined) : '',
    initials: initialsFor(name),
    claimedChurchId: row.claimed_church_id || undefined,
  };
}

/** The columns the directory actually needs, for the select. */
export const PROFILE_COLUMNS =
  'id,account_type,first_name,last_name,church_name,bio,location,'
  + 'profile_photo,cover_photo,show_location,claimed_church_id';
