# Testing the dashboard, once

Work through this in order. Each step says what to do, what you should see,
and what it tells you if it works. Nothing here touches real money.

If a step does not behave, stop and say which number and what you saw. Most
of it has been tested against a copy of the database; what has not been
tested is your actual data, which is the whole point of doing this.

**Before you start:** make sure Stripe is in **test mode** — the toggle in
the Stripe dashboard. Everything below assumes it.

---

## 1. Can you get in at all

Open **fourcircle.app/admin**.

| | |
|---|---|
| **Expect** | It asks for your anon key (once per browser), then email and password, then a six-digit code. First time, it shows a QR code to scan. |
| **Proves** | Two-factor is compulsory, not optional. |

Now sign out and sign in with an account that is **not** an admin — any
ordinary FourCircle account.

| | |
|---|---|
| **Expect** | "Nothing here. This account is not an administrator." |
| **Proves** | The lock is the database's, not the page's. The page is public; without a row in `admins` it shows nothing, because every query behind it ends in `is_admin()`. |

---

## 2. Approving a church that is already in the directory

In the app, from a **second** account, claim an existing church from the
Churches tab. Then open **Churches** in the dashboard.

| | |
|---|---|
| **Expect** | A card tagged **"Claiming an existing listing"**, with the directory match shown. No address box. |
| **Do** | Approve. |
| **Expect** | It disappears from the queue. In the app, that account now shows as a verified church and can edit the church's page. |
| **Proves** | The old claim path still works, untouched. |

**No address box on this card is correct.** The listing already exists and
already has coordinates; offering to add another would invite two entries for
one church.

---

## 3. Approving a church that is NOT in the directory — the new one

**Living Church is already sitting in your queue waiting for this.**

Open **Churches**. Find the card tagged **"New church — not in the
directory"**.

| | |
|---|---|
| **Expect** | An address box. If the church registered after you ran the SQL, it is pre-filled with what they typed. Living Church registered before, so it will be empty — type the address yourself. |
| **Do** | Press **Find on the map**. |
| **Expect** | A green line: "Found: …" with a full address. **Read it.** It is the only check between a typo and a church pinned in the wrong state. |
| **Do** | If it is the right place, press **Approve**. |
| **Expect** | A confirmation naming the matched address, then the card disappears. |

Now the part that matters:

| | |
|---|---|
| **Do** | Open the app, go to the **Churches** tab, search for that church by name. |
| **Expect** | It is there, like any of the other 235,147. |
| **Proves** | Approving a registration now creates a real directory listing, links it to the account, and hands over ownership. Before this, approving one did none of those things. |

Also try the state filter in the Churches tab for that church's state — it
should still be found. That is the one that catches a geocoder returning
"New York" where the directory wants "NY".

**If "Find on the map" says no match:** try a simpler address — street, city,
state, no suite numbers. If it still will not, use **Approve without a
listing**. The church is verified and told; the listing is owed and recorded
as owed.

---

## 4. Refusing one

You need a church in the queue for this. If you have none spare, register a
throwaway one from a test account.

| | |
|---|---|
| **Do** | Press **Reject**. |
| **Expect** | It asks for a reason and says the church is emailed it. An empty reason cancels. |
| **Do** | Write a real sentence, as if to them. |
| **Expect** | Gone from the queue. |
| **Proves** | The reason now travels with the decision instead of dying in the audit log. |

Check the email arrived — see step 9.

---

## 5. A payout

This is the fiddliest, because of how Stripe test mode holds money.

**First, the setup.** You need an event with a connected organiser and a paid
ticket. When you buy the test ticket, **use card `4000 0000 0000 0077`**, not
the usual `4242` one. That card puts the money straight into the available
balance. With `4242` the funds sit pending for days and the payout will
correctly refuse with *"That money has not cleared Stripe yet."*

| | |
|---|---|
| **Do** | Open **Payouts**. |
| **Expect** | The event listed, with what is payable. |
| **Do** | Press **Send $…**. |
| **Expect** | A confirmation that says it moves real money, then the card updates. |
| **Check** | In Stripe (test mode): **Connect → the account → Payouts**. The payout is there. |
| **Proves** | The whole chain: ticket sale → organiser's balance → payout. |

**There is no "Hold" button, and that is deliberate.** A payout is held by
circumstance, not by a decision: it is not due yet, the organiser has no
connected account, or there is an open dispute. The **Held** and **Cannot pay**
filters show you each kind. Use them to see what is waiting and why.

### The reminder email

Find an event whose organiser has **no** connected account — the **Cannot pay**
filter shows these.

| | |
|---|---|
| **Expect** | A button, **"Email a reminder to connect"**. |
| **Do** | Press it, twice. |
| **Expect** | The first works. The second is refused: *"they were reminded about this event on … — give it a few days."* |
| **Proves** | The button is wired up, and it will not let you pester somebody. |

Press it on an organiser who **does** have an account connected and it
refuses that too — a reminder to connect, sent to someone who has, reads as
a broken product.

---

## 6. A refund

| | |
|---|---|
| **Do** | From a test account, buy a ticket and request a refund. As the organiser, decline it with a reason. |
| **Do** | Open **Refunds** in the dashboard. |
| **Expect** | The request, with a tag saying whether the event's own policy **required** a refund. |

That tag is the thing to look at. It is recorded at the moment of asking,
because by the time you are reading it the event has usually passed and the
answer cannot be worked out any more.

**A request made before you deployed the updated `payments` function will say
"Policy verdict not recorded"** — that is honest, not broken. Ones made after
will say which way it went.

| | |
|---|---|
| **Do** | **Refund the buyer**, or **Uphold the refusal** with a reason. |
| **Check** | In Stripe (test mode), the refund is on the payment. |

---

## 7. A report

| | |
|---|---|
| **Do** | From a test account, report a post. |
| **Do** | Open **Reports**. |
| **Expect** | The report, the reason given, and a snapshot of what was posted — so you can judge it even if it is deleted while you look. |
| **Do** | **Dismiss** one, and **Remove** another. |
| **Expect** | Remove deletes the post; it is gone from the app. |

---

## 8. Suspending an account

Find a test account in **Accounts** — search by name.

| | |
|---|---|
| **Expect** | **Suspend 7 days**, **Suspend 30 days**, **Ban**. |
| **Do** | Press **Suspend 7 days**. |
| **Expect** | It asks for a reason, saying the account is shown that sentence. An empty reason cancels. Then it confirms. |
| **Expect** | The card now says *suspended until …* and offers only **Lift the suspension**. |

Now sign in to the app as that account.

| | |
|---|---|
| **Expect** | A red banner at the top of the feed: what you cannot do, until when, that you can still read and your tickets are safe, and your reason in quotes. |
| **Do** | Try to post. |
| **Expect** | *"You can post again after …"* — not a silent failure. |
| **Do** | Try to like something, follow somebody, buy a ticket. |
| **Expect** | All refused. |
| **Do** | Try to change your bio or display name. |
| **Expect** | It does not stick. That is on purpose: otherwise the abuse just moves into the bio. |
| **But** | Notification settings and privacy toggles still work, and you can still delete your own old posts and report things. |

Then **Lift the suspension** and check the banner is gone and posting works.

**Two things you cannot do, by design:** suspend yourself, and suspend
another administrator. Both are refused with a sentence saying why. Try them.

### A suspended organiser's money

| | |
|---|---|
| **Do** | Suspend an organiser who has a payout waiting, then open **Payouts**. |
| **Expect** | The card says **Organiser suspended**, explains that the ticket holders keep their tickets, and has **no Send button**. |
| **Proves** | A payout cannot be pulled back once Stripe sends it, so it waits. The people who bought tickets are not the people who did anything wrong, so the event goes ahead. |

Lift the suspension and the Send button comes back.

## 9. Did the emails actually go?

Four should have fired by now: approved, rejected, payout sent, connect
reminder.

**The quickest check** is the inbox of whatever test accounts you used.

**If one is missing**, run this in the Supabase SQL editor:

```sql
select kind, email, created_at, sent_at, send_error
  from account_mail_queue
 order by created_at desc
 limit 20;
```

- `sent_at` null → it is still queued. The `account-notify` function has not
  run or is not deployed. Nothing is lost; it goes out on the next flush.
- `sent_at` set, `send_error` null → FourCircle handed it to Resend. If it
  did not arrive, that is Resend or a spam folder, not this.
- `send_error` filled → it says what went wrong.

You can also read all four without sending anything, by opening
`email-previews/index.html` from the repository in a browser.

---

## 10. The audit log

Everything you did above should be in it.

```sql
select created_at, action, target_type, target_id, detail
  from admin_actions
 order by created_at desc
 limit 30;
```

| | |
|---|---|
| **Expect** | A row per action, stamped with your user id. |
| **Proves** | Nothing an admin does on the dashboard goes unrecorded. |

**One honest limit.** The log has no insert, update or delete rule, so
nobody signed in — including an admin on the dashboard — can add to it, edit
it or erase from it. But the SQL editor you just ran that query in connects
as the **database owner**, and the owner is above all of those rules, on
every table in the project. So do not test this by trying to delete a row in
the SQL editor: it will work, and it will tell you nothing.

That is not a hole I can close from here; it is what owning a database
means. What it does mean is that the trail is safe from the dashboard, the
app, and anyone who gets hold of an admin login — which is what the log is
for.

---

## When you are done

Tell me which numbers passed and which did not, and what you saw. For
anything that misbehaved, the exact message on screen is the useful part.
