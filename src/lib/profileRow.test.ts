import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toUser, toRow, isBlank } from './profileRow.ts';
import type { User } from './userStore.ts';

const here = dirname(fileURLToPath(import.meta.url));

/** A church exactly as register-church.tsx leaves the local user. */
const registered = {
  id: 'u1',
  accountType: 'church',
  churchName: 'Living Church',
  address: '123 Faith St, Glen Cove, NY 11542',
  denomination: 'Non-denominational',
  website: 'livingchurch.org',
  phone: '(516) 000-0000',
  serviceTimes: 'Sunday 9AM & 11AM',
} as unknown as User;

test("a registration's address reaches the server", () => {
  // The bug: the form marked Address required, and toRow sent church_name and
  // phone and nothing else, so the one person who would ever read it -- the
  // reviewer -- saw an empty field. There was not even a column to put it in.
  const row = toRow(registered) as Record<string, unknown>;
  assert.equal(row.address, '123 Faith St, Glen Cove, NY 11542');
});

test("so do the website and the denomination", () => {
  // Smaller version of the same thing: these two columns have existed since
  // 03_profiles.sql and nothing ever wrote to them, so every registration
  // reviewed so far showed them blank whatever the church typed.
  const row = toRow(registered) as Record<string, unknown>;
  assert.equal(row.website, 'livingchurch.org');
  assert.equal(row.denomination, 'Non-denominational');
});

test("what goes up comes back down, unchanged", () => {
  // The round trip is the test that matters. A field toRow sends and toUser
  // does not read survives exactly until the next profile edit: sign-in fills
  // the local user from the row, the edit pushes the whole local user back,
  // and the field nobody taught it about goes up as null. Sending without
  // reading is worse than not sending at all, because it looks like it worked.
  const row = toRow(registered) as Record<string, unknown>;
  const back = toUser({ ...row, id: 'u1' });
  assert.equal(back.address, registered.address);
  assert.equal(back.website, registered.website);
  assert.equal(back.denomination, registered.denomination);
  assert.equal(back.churchName, registered.churchName);
  assert.equal(back.phone, registered.phone);

  // And round again: a second edit by that device must not blank them.
  const row2 = toRow({ ...registered, ...back } as User) as Record<string, unknown>;
  assert.equal(row2.address, registered.address);
  assert.equal(row2.website, registered.website);
  assert.equal(row2.denomination, registered.denomination);
});

test("every column toRow writes, toUser reads back", () => {
  // The general form of the test above, so the next field added to one and
  // forgotten in the other fails here rather than in somebody's profile.
  const row = toRow(registered) as Record<string, unknown>;
  const back = toUser({ ...row, id: 'u1' }) as Record<string, unknown>;
  // updated_at is the server's bookkeeping, not the user's; account_type is
  // read back under its own name. Everything else must survive.
  const bookkeeping = new Set(['updated_at']);
  const byRowName: Record<string, string> = {
    account_type: 'accountType', first_name: 'firstName', last_name: 'lastName',
    profile_photo: 'profilePhoto', cover_photo: 'coverPhoto',
    church_name: 'churchName',
  };
  for (const col of Object.keys(row)) {
    if (bookkeeping.has(col)) continue;
    const key = byRowName[col] ?? col;
    assert.ok(key in back, 'toUser never reads ' + col + ' back');
  }
});

test("a personal account is not given church fields", () => {
  const row = toRow({ id: 'u2', accountType: 'personal', firstName: 'Annie',
    bio: 'Hello' } as unknown as User) as Record<string, unknown>;
  assert.equal(row.address, null);
  assert.equal(row.website, null);
  assert.equal(row.denomination, null);
});

test("verification_status is still never written", () => {
  // Unchanged and load-bearing: the answer belongs to whoever reads the claim,
  // and a phone that has been offline since before the approval still thinks
  // it is pending.
  const row = toRow({ id: 'u1', verificationStatus: 'approved' } as unknown as User);
  assert.ok(!('verification_status' in row));
});

test("life verses are still left alone", () => {
  // Omitted rather than null on purpose: naming them with null would erase
  // what people wrote on the next save of every profile that has one.
  const row = toRow(registered);
  assert.ok(!('life_verse' in row));
  assert.ok(!('life_verse_ref' in row));
});

test("a row with only an address is not a blank row", () => {
  // isBlank decides whether the first sign-in on a device may push local data
  // over the server's profile. A church that registered has written something
  // real -- the address -- so that row is not the empty one the sign-up
  // trigger made, and must not be overwritten.
  assert.equal(isBlank({ address: '123 Faith St' }), false);
  assert.equal(isBlank({}), true);
  assert.equal(isBlank({ bio: 'hi' }), false);
});

test("profiles has an address column for it to land in", () => {
  // The app half is useless without the database half: an update naming a
  // column that does not exist fails whole, so this would have taken the rest
  // of the profile save down with it.
  const sql = readFileSync(join(here, '../../supabase/57_registration_address.sql'), 'utf8');
  assert.match(sql, /alter table profiles add column if not exists address text/);
  // And the reviewer has to be able to see it.
  assert.match(sql, /p\.address\s+as claimed_address/);
});
