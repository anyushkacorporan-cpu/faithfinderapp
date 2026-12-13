import type { User } from './userStore';

/**
 * The profile's two translations: server row → the app's User, and back.
 *
 * Lifted out of profileSync.ts so they can be tested. profileSync imports
 * supabase and a dozen stores, so nothing in it can be loaded by a test
 * runner; these two functions are pure and are where the mistakes live.
 *
 * They have to agree. A column that toRow sends but toUser does not read is
 * erased the next time anyone edits their profile on a device that signed in
 * after it was written: the sign-in fills the local user from the row, the
 * edit pushes the whole local user back, and the field it never learned about
 * goes up as null. That is not hypothetical -- it is why the three church
 * registration fields are added to both at once, and why profileRow.test.ts
 * checks the round trip rather than each direction on its own.
 */

/** Server row → the User shape the app already uses. */
export function toUser(row: any): Partial<User> {
  return {
    id: row.id,
    accountType: row.account_type || 'personal',
    firstName: row.first_name || undefined,
    lastName: row.last_name || undefined,
    bio: row.bio || undefined,
    location: row.location || undefined,
    profilePhoto: row.profile_photo || undefined,
    coverPhoto: row.cover_photo || undefined,
    churchName: row.church_name || undefined,
    phone: row.phone || undefined,
    // Down as well as up. A field that is only ever written is erased by the
    // next edit made on a device that signed in after it: toRow sends null for
    // anything the local user does not have.
    address: row.address || undefined,
    website: row.website || undefined,
    denomination: row.denomination || undefined,
    // Read, never written. `toRow` leaves it out on purpose — see
    // submitVerification below.
    verificationStatus: row.verification_status && row.verification_status !== 'none'
      ? row.verification_status : undefined,
  };
}

/**
 * The User shape → the columns the server holds.
 *
 * verification_status is deliberately absent. It is the one profile column this
 * account does not own: the answer is set by whoever reads the claim, and a
 * phone that has been offline since before the approval still thinks it is
 * pending. Sending it on every unrelated profile edit would mean a stale copy
 * arguing with the decision. (The trigger in 17_more_notifications.sql would
 * refuse it, so this is politeness rather than protection — but a write that is
 * always thrown away is a write that should not be made.)
 */
export function toRow(u: User) {
  return {
    account_type: u.accountType || 'personal',
    first_name: u.firstName ?? null,
    last_name: u.lastName ?? null,
    bio: u.bio ?? null,
    location: u.location ?? null,
    profile_photo: u.profilePhoto ?? null,
    cover_photo: u.coverPhoto ?? null,
    // life_verse and life_verse_ref are deliberately absent rather than null.
    // The columns still exist and still hold what people wrote; an update
    // that named them with null would erase that on the next save of every
    // profile that has one. Omitted, the update does not touch them.
    church_name: u.churchName ?? null,
    phone: u.phone ?? null,
    // The three a church registration asks for and nothing ever sent. The
    // address has nowhere to go without 57_registration_address.sql; website
    // and denomination have had columns since the beginning and were simply
    // never written, so every registration reviewed so far showed them blank
    // whatever was typed.
    address: u.address ?? null,
    website: u.website ?? null,
    denomination: u.denomination ?? null,
    updated_at: new Date().toISOString(),
  };
}

/** Is this row still the empty one the sign-up trigger created? */
export function isBlank(row: any): boolean {
  return !row.bio && !row.location && !row.profile_photo && !row.cover_photo
    && !row.life_verse && !row.phone && !row.address;
}

