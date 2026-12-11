/**
 * What this device's user record should become when an account signs in.
 *
 * Lifted out of userStore so it can be run on its own: that module opens by
 * importing AsyncStorage and hydrating, so it cannot load outside the app --
 * and getting this wrong merges two people's identities quietly. It did:
 * sign-in was `setUser({ id, email })`, setUser merges, and so signing in as
 * a second account on one phone kept the FIRST account's name, bio, profile
 * photo and cover photo. Everything but the id and the email belonged to
 * somebody else.
 *
 * It is pure: a record and an identity in, a record out.
 */

/** Only the fields the decision turns on. Callers pass the whole user. */
export type SessionRecord = {
  id?: string;
  email?: string;
  signedInAs?: string;
  createdAt?: string;
  [key: string]: unknown;
};

/**
 * Whether taking up `id` means abandoning somebody else's profile.
 *
 * `signedInAs` is the only thing that can answer it. `id` cannot: newId()
 * issues real UUIDs, so an id minted on this device before anyone signed up
 * is indistinguishable from one the server issued -- and those two cases
 * need opposite treatment. A record that has never been signed in holds a
 * profile the person wrote before they had an account, which is theirs and
 * is exactly what syncProfileAfterSignIn migrates to the server. A record
 * signed in as somebody else holds somebody else's.
 */
export function isAccountSwitch(current: SessionRecord, id: string): boolean {
  return !!current.signedInAs && current.signedInAs !== id;
}

export function recordForSession(
  current: SessionRecord, id: string, email: string | undefined, now: () => string,
): SessionRecord {
  if (isAccountSwitch(current, id)) {
    // Nothing carried over. Anything kept here is the previous account's,
    // and would be stamped on this one's posts and then uploaded to this
    // one's profile row by the blank-row migration.
    return { id, email, signedInAs: id, createdAt: now() };
  }
  return {
    ...current,
    id,
    signedInAs: id,
    // An absent email must not erase one already known -- a magic-link
    // sign-in does not always carry it.
    ...(email === undefined ? {} : { email }),
  };
}
