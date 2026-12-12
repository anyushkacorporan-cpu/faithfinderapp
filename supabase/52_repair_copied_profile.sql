-- ── Undoing one account's profile being copied onto another ───────────────
--
-- NOT a migration. This is a one-off repair, it names a specific account, and
-- it deletes data on purpose. Read it before running it.
--
-- WHAT HAPPENED
--
-- Signing in used to be `setUser({ id, email })`, and setUser merges. So
-- signing in as a second account on the same phone kept the FIRST account's
-- name, bio, profile photo and cover photo -- everything but the id and the
-- email belonged to somebody else.
--
-- That alone would have been a display bug. It was worse, because
-- syncProfileAfterSignIn treats a filled-in local profile sitting beside a
-- blank server row as "this device had a profile before it had an account"
-- and uploads it:
--
--     if (!migrated[userId] && hasLocalContent && isBlank(row)) {
--       await db.from('profiles').update(toRow(local)).eq('id', userId);
--
-- hasLocalContent was true because of the merge above. isBlank(row) was true
-- because the church account was new. So the previous account's photo and
-- bio were written onto the church's row on the server and stayed there --
-- which is why the church's posts showed a picture nobody had uploaded for
-- it.
--
-- beginSession in src/lib/userStore.ts stops this happening again. It cannot
-- go back and unpick a row that was already overwritten, which is what this
-- is for.
--
-- WHAT THIS DOES
--
-- Clears the profile fields on ONE account, so they can be filled in again
-- in the app. It does not touch the account itself, its email, its posts,
-- its events or its tickets -- only the profile fields that were copied.
--
-- HOW TO RUN IT
--
-- 1. Put the church account's email between the quotes below, in BOTH
--    statements. Nothing happens to any other account.
-- 2. Run the SELECT first, on its own, and look at what comes back. If it
--    returns no row, the email is wrong -- stop and check it rather than
--    running the UPDATE.
-- 3. If the row shows a photo or a bio that belongs to the other account,
--    run the UPDATE.
-- 4. Open the church's profile in the app and set its photo and bio again.

-- STEP 1 -- look first. Run this alone.
select id, account_type, church_name, first_name, last_name,
       bio, location, phone,
       profile_photo, cover_photo
from profiles
where id = (select id from auth.users where email = 'PUT-THE-CHURCH-EMAIL-HERE');

-- STEP 2 -- only once the row above is the account you mean, and the values
-- in it are the ones that were copied across.
update profiles
set profile_photo = null,
    cover_photo   = null,
    bio           = null,
    location      = null,
    phone         = null,
    first_name    = null,
    last_name     = null
where id = (select id from auth.users where email = 'PUT-THE-CHURCH-EMAIL-HERE');
