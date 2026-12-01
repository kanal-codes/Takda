# Takda: Reservation Request Flow, Design Proposal

**Status:** proposal for review, nothing built. **Date:** 2026-12-02.
**Scope:** Site Needs items P1 to P6, Q2, Q6, Q7 and X1 (docs/Takda_Site_Needs.md, sections 4.6, 5 and 6). Everything marked "Recommended" is my proposal, not a decision. When you confirm or change them, they move into the PRD (section 8 of Site Needs lists those edits) and the decisions log.

---

## 1. Recommended answers to the open questions

| Question | Recommendation | Why |
|---|---|---|
| 1. Do guests still exist? | **Yes, per venue.** A venue chooses a booking mode: `instant` (today's guest flow, unchanged), `approval` (guest or account, staff approve) or `payment` (account required, pay then proof). | The guest path, manage tokens and their tests already work. Only venues that take payment need accounts, so a court that just wants a calendar never forces a registration step. |
| 2. Who registers? | **Customers self-register. Owners do not.** Owners are approved with `npm run grant-owner` for now; a "Request access" screen can come later. | Step 4 already makes venue creation owner-only, so open sign-ups are safe. The landing page keeps one owner button and no second registration path. |
| 3. Timeline | **Keep QR check-in (week 8). Cut the Leaflet map and reminders first, as the PRD already says. Build the request flow in the five slices in section 8, which replace the week 9 approval-mode item.** | QR check-in is one of the four wedges and is small. Approval mode is the base the request flow needs anyway. |
| 4. Payment methods and window | **GCash, Maya, bank transfer and other** (already stored). Add a per-venue `payment_window_minutes`, default 30, range 10 to 1440. Bank transfers can set a longer window. | One setting covers the bank-transfer concern without special cases in code. |
| 5. Marigold `#F5B301` | Needs your eyes on the real landing page. It is only a dot, an underline and four side bars today. | Cannot be checked from here. |

---

## 2. Booking modes and states

New venue setting `booking_mode` (`instant` | `approval` | `payment`). It replaces `require_approval`, which is migrated (`true` becomes `approval`).

Two new states are added to the booking state machine, `awaiting_payment` and `under_review`. `pending` stays for approval mode without payment.

```
instant:   (insert) ──> confirmed
approval:  (insert) ──> pending ──approve──> confirmed
                          ├──decline──> declined
                          └──expire───> cancelled
payment:   (insert) ──> awaiting_payment ──proof uploaded──> under_review ──approve──> confirmed
                          │  ▲                                  │
                          │  └────────ask for clearer proof─────┤
                          ├──timer ends──> cancelled            ├──reject (reason)──> declined
                          └──customer cancels──> cancelled      └──staff cancel──> cancelled
```

| From | To | Actor | Conditions |
|---|---|---|---|
| awaiting_payment | under_review | Customer | Before `expires_at`; a proof file was uploaded |
| awaiting_payment | cancelled | System | `expires_at` passed (reason `payment_expired`) |
| awaiting_payment | cancelled | Customer | Any time before proof |
| under_review | confirmed | Owner or staff | Approve |
| under_review | declined | Owner or staff | Reject; a reason is required and is emailed |
| under_review | awaiting_payment | Owner or staff | "Ask for a clearer proof": a note is required, a new `expires_at` of now plus the payment window is set, at most 3 times |
| under_review, confirmed | cancelled | Owner or staff | Any time; sets `refund_due` if a proof exists |

**Invariants:** `awaiting_payment` and `under_review` hold the slot like `confirmed` does. All existing terminal states still release it. A booking under review has **no timer**: it is held until a person decides (the oldest-first queue, badge and nudges in section 7 exist so that does not mean forever). Every transition is a conditional update (`where status = <expected>`), so staff approving at the same moment the timer fires gives one winner and the other gets `INVALID_TRANSITION`.

---

## 3. Data model (draft migration, not applied)

```sql
-- venue settings
alter table businesses
  add column booking_mode text not null default 'instant'
    check (booking_mode in ('instant','approval','payment')),
  add column payment_window_minutes int not null default 30
    check (payment_window_minutes between 10 and 1440);
update businesses set booking_mode = 'approval' where require_approval;
-- require_approval is dropped in a later migration, after the code stops reading it

-- bookings
alter table bookings
  add column customer_user_id uuid references auth.users(id) on delete set null,
  add column proof_path text,                 -- storage object path, private bucket
  add column proof_uploaded_at timestamptz,
  add column proof_note text,                 -- staff's "ask again" note, shown to the customer
  add column proof_attempts int not null default 0 check (proof_attempts between 0 and 3),
  add column payment_reference text,          -- the reference the customer typed, for Q7
  add column decline_reason text,
  add column late_proof boolean not null default false,
  add column refund_due boolean not null default false,
  drop constraint bookings_status_check,
  add constraint bookings_status_check check (status in
    ('pending','awaiting_payment','under_review','confirmed','checked_in',
     'completed','cancelled','declined','no_show')),
  drop constraint bookings_cancel_reason_check,
  add constraint bookings_cancel_reason_check check (cancel_reason in
    ('customer','staff','expired','payment_expired'));

create index bookings_customer on bookings (customer_user_id, (lower(during)));
create index bookings_review_queue on bookings (business_id, proof_uploaded_at)
  where status = 'under_review';

-- Q7: one active booking per reference per venue
create unique index bookings_payment_reference
  on bookings (business_id, lower(payment_reference))
  where payment_reference is not null
    and status not in ('cancelled','declined','no_show');
```

The exclusion constraint's `where` clause changes from `status not in (...)` to the same list, so the new states hold the slot automatically. No new table is needed, so there are no new grants. Storage is the only new infrastructure (section 5).

**Customer accounts need no profile table.** The booking already stores name, email and phone as a snapshot. The form prefills from the account email and the customer's last booking.

---

## 4. Customer authority and RLS

- Customers are ordinary Supabase Auth users with **no `business_members` row**. Email verification is required before the first request (`EMAIL_UNVERIFIED` otherwise).
- **RLS gives customers nothing.** Every existing policy is membership based, so a logged-in customer reads and writes no booking, business or log row directly. This is deliberate: a customer policy such as `customer_user_id = auth.uid()` would expose columns like `manage_token_hash`, `notes` and `proof_path`.
- Customer routes run with the service role and check `customer_user_id = session user` in code, returning a trimmed object (no personal data of anyone else, no token hash).
- Staff and owners keep working through `is_member` and the owner-only routes unchanged. A person can be both a customer and staff.
- **Sign-ups:** turn "Allow new users to sign up" ON in Supabase only when `/register` ships. Step 4 means a registered customer cannot create a venue, and the dashboard shows them "No venue linked".
- **Login redirect:** after sign-in, members go to `/dashboard/day`, everyone else to `/account/bookings`.
- A customer who registers with an email that has a pending staff invite becomes staff when they next open the dashboard. That is the existing, intended claim rule, and it needs a confirmed email.

---

## 5. Proof upload and storage

- Private Supabase Storage bucket `payment-proofs`, objects at `{business_id}/{booking_id}/{uuid}.jpg`. No public policy and no direct client access.
- **Upload path:** the server checks the session, the booking owner, the status and `expires_at`, then returns a signed upload URL (`createSignedUploadUrl`). The browser compresses first (canvas, longest side 1600 px, JPEG about 0.8, target under 500 KB, hard cap 1.5 MB), shows progress, and offers retry. A second call confirms the object exists and moves the booking to `under_review`. HEIC that the browser cannot decode gets a plain message asking for a screenshot instead.
- **Staff view:** a staff-only route checks membership and returns a signed URL valid for 60 seconds. Nothing is ever linked permanently.
- **Retention:** proof files are deleted 30 days after the booking ends or is cancelled (SQL job plus storage delete; manual runbook first, like the other retention items in PRD 14.2). The free tier has 1 GB, which is roughly 2,000 proofs at 500 KB.
- Tesseract.js pre-fill (X2) stays out. It would never approve anything automatically.

---

## 6. API, timer and expiry

| Route | Who | Purpose |
|---|---|---|
| `POST /api/requests` | Customer session | Create a request. Same validation and the same insert as `POST /api/bookings`, with the status from the venue's mode. `Idempotency-Key` supported. 201 returns `code`, `status`, `expiresAt`, `serverNow` and the venue's payment details |
| `GET /api/requests/[code]` | Customer, own booking | Status for "My bookings" |
| `POST /api/requests/[code]/proof/upload-url` | Customer | Signed upload URL |
| `POST /api/requests/[code]/proof` | Customer | Confirm upload, optional reference, move to `under_review` |
| `POST /api/requests/[code]/cancel` | Customer | Cancel before proof |
| `POST /api/bookings/[code]/transition` | Staff | Gains `reject` (reason), `ask_proof` (note) and `mark_refunded` |
| `GET /api/bookings/[code]/proof-url` | Staff | 60-second signed URL |

New error codes: `EMAIL_UNVERIFIED` (403), `LIMIT_PENDING_REQUESTS` (422, at most 3 open requests per account), `PROOF_TOO_LARGE` (422), `PROOF_NOT_FOUND` (422), `PAYMENT_WINDOW_CLOSED` (422). `SLOT_TAKEN` keeps its up to 3 alternatives.

**The timer comes from the database.** The client counts down from `expiresAt` minus `serverNow` (so a wrong phone clock does not matter) and reloads the status when it reaches zero.

**Expiry must not wait for a cron job.** The PRD's 15-minute cron is too coarse for a 30-minute hold, and the exclusion constraint cannot test `now()`. So:
1. A SQL function `expire_stale_requests(business_id)` cancels `awaiting_payment` rows past `expires_at`. It runs before every booking insert and every availability load, so a stale hold never blocks a new customer.
2. The availability query also ignores `awaiting_payment` rows past `expires_at`, so the calendar is right even before the sweep runs.
3. A `pg_cron` job every 5 minutes does the same sweep and sends the "your time ran out" email.

**Late payment.** The proof upload route still accepts a file after the timer ran out, stores it on the cancelled booking with `late_proof = true`, and the request shows up in the staff queue with the slot's current state (free or taken). Staff can re-book it with quick-add if the slot is free, or set `refund_due`. The full automatic "revive" (X1) stays out.

---

## 7. Screens

- **`/register`**: email, password, confirmation email. Same card layout as sign-in.
- **`/account/bookings`** (customer shell: light header with wordmark, My bookings, menu): each booking is a card with its status. For `awaiting_payment` it shows the live countdown, the venue's payment methods and notes, the booking code to quote, and an Upload button. For `under_review` it says "We're checking your payment." For a clearer-proof request it shows the staff note.
- **`/dashboard/requests`** (new nav item, count badge, Q2): oldest first, one card per request with the proof image, amount if the service has a price, and Approve, Reject (reason field) and Ask for a clearer proof (note field). Late proofs appear in their own group. A refund-due flag staff can clear (Q6) shows on cancelled paid bookings.
- **Quick-add against a held slot:** the 409 for staff includes who holds it (status, name, expiry), with a shortcut to the request.
- **Nudges:** if a proof has waited 2 hours, the owner gets one email. The badge and queue order carry the rest.
- **Closures with paid bookings (P6):** the closure form lists affected bookings, offers bulk cancel and notify, and sets `refund_due` for paid ones.

Emails (new templates): `request_received` (with deadline and payment details), `proof_received`, `request_approved` (the existing confirmation), `request_declined` (with reason), `proof_needed` (with note), `request_expired`, and the owner nudge.

---

## 8. Build slices

Each slice leaves the app working and can be demonstrated on its own. Ease uses the Site Needs scale (5 is a day or less).

| Slice | Contents | Ease | Notes |
|---|---|---|---|
| **5a** Approval base | `booking_mode` migration, `pending` creation, approve and decline in the UI, `/dashboard/requests` with badge, `request_*` emails, wizard offers the mode | 3 | This is the old week 9 approval-mode item and the base for everything below |
| **5b** Customer accounts | `/register`, login redirect, customer shell, `customer_user_id`, `/account/bookings` (status only), booking through an account | 2 | Sign-ups go ON here |
| **5c** Payment window | `awaiting_payment`, countdown, payment details on screen, lazy expiry plus cron, `request_received` and expired emails, pending-request cap | 1 | First end-to-end payment flow |
| **5d** Proof and review | Storage bucket, compression and upload, `under_review`, reject and ask-again, signed staff URLs | 2 | Most new infrastructure |
| **5e** Edge cases | Late proof, refund-due flag (Q6), unique reference (Q7), quick-add holder info, closures with paid bookings (P6), nudge email | 2 | |

**Fallback if time slips:** stop after 5c. Staff then confirm payment by checking their own GCash or Maya app and pressing Approve. That is a complete, honest flow without proof upload, and 5d and 5e become future work in the paper.

---

## 9. Decisions to confirm

1. Booking modes with guests kept for `instant` and `approval` venues (section 1, question 1).
2. Customers self-register, owners are approved by script (question 2).
3. Slice order 5a to 5e with the stop-after-5c fallback, and QR check-in kept ahead of it (question 3).
4. Per-venue `payment_window_minutes`, default 30 (question 4).
5. No timer while under review; a person always decides, with a 2-hour owner nudge (section 2).
6. No customer RLS policies; customers act only through server routes (section 4).
