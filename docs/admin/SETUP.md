# Turning the admin dashboard on

Four things, about ten minutes. Do them in this order.

## 1. The database — one paste

Open **`supabase/APPLY_ALL.sql`** in the repository and copy the whole file.

In the Supabase dashboard: **SQL Editor → New query**, paste it, then change
the one line marked `CHANGE THIS` to the email address you sign in to
FourCircle with. Run it.

It prints a table at the end. The first row lists the administrators — your
address should be there — and the rest should all say **yes**.

If you run it without changing that line, it stops and tells you which
addresses *would* work, so you can copy one of those in and run it again.
Nothing is applied when it stops.

If anything goes wrong it stops and changes nothing, so you can fix it and
paste the same thing again. Running it twice is harmless.

That file is seven migrations (54 to 60) plus the row that makes you an admin,
stitched together. You can run them one at a time instead if you prefer;
they are in `supabase/` under their own numbers.

## 2. The two functions — three commands

In a terminal, in the project folder:

```
npx supabase login
npx supabase link --project-ref mmhpfiabbpzaizkjozjq
npx supabase functions deploy account-notify payments
```

`login` opens a browser and takes a moment. `link` asks for your database
password — that is the one from when the project was created, not your
Supabase account password.

If the last command complains about Docker, add `--use-api` to the end of it.

**Why `payments` as well:** it already exists, and the change to it is one
line — it now records what an event's refund policy said at the moment
somebody asked, which is the fact the Refunds screen needs and cannot work
out afterwards.

### If the CLI will not cooperate

Deploy by hand in the dashboard instead: **Edge Functions → Deploy a new
function**, name it `account-notify`, and paste in the three files from
`supabase/functions/account-notify/` under those same names. Then open
`payments` and paste over its `index.ts`.

Until `account-notify` is deployed, nothing is lost: the emails queue up in
the database and all go out on the first flush afterwards.

## 3. The key

Open **fourcircle.app/admin**. It asks for your Supabase **anon public** key
once and remembers it in that browser.

Supabase dashboard → **Project Settings → API → "anon public"**.

It is safe in a browser — the same key ships inside the phone app, and it
grants nothing on its own, because every table is behind row-level security
and every admin query ends in `is_admin()`. If you ever find yourself holding
a key with the words **service_role** in it, that one is the opposite: it
bypasses everything. The box will refuse it.

To set the key once for everybody instead of once per browser, put it in
`docs/admin/config.js` and commit. The box then never appears.

## 4. Two-factor

The site makes you set it up the first time you sign in: it shows a QR code,
you scan it with an authenticator app, and you type the six digits back.

There is no way round this, on purpose. The account can approve churches and
move money.

---

## If the dashboard says "Nothing here"

That is the database telling you this account has no row in `admins`. Either
step 1 did not run, or the email on the `CHANGE THIS` line was not the one
you actually sign in with. Check the first row of the table step 1 printed.
