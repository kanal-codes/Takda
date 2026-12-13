# Takda — Product Requirements Document

**A configurable time-slot reservation platform with QR check-in and swappable email/SMS notifications**

| | |
|---|---|
| **Author** | Arendiem 3 |
| **Version** | 0.17 (draft) |
| **Date** | December 13, 2026 |
| **Status** | Weeks 1 to 10 and redesign steps 1 to 4 are built. Unit tests, the integration scripts and the scheduled jobs have been verified; the hand walkthrough on the live site is still to do (CLAUDE.md, Phase 1). Retention automation and the Leaflet map are not built; the reservation request flow is parked (docs/Takda_Requests_Design.md). Assumption-based (no stakeholder interviews) |
| **Target area** | Makilala and Kidapawan, Cotabato (private businesses only, no LGU systems) |

### Change log

| Version | Change |
|---|---|
| 0.1 | Initial PRD |
| 0.2 | AI integration removed from scope (section 11) |
| 0.3 | Applied an external review (accepted, modified and deferred items are listed in Appendix B). Added: staff membership model, staff-created bookings, hardened schema (buffers, overnight hours, idempotency, audit fields), booking state machine, API contracts and error codes, rate limiting, spam control, privacy and retention, a validation protocol that needs no interviews, revised metrics and timeline, and a decisions log (section 22) |
| 0.4 | As-built update after the core engine (weeks 3 and 4). Next.js 16 with `proxy.ts` and Cache Components off; explicit table grants (9.5); public reads served by server routes only; slot grid anchored to opening time, touching windows merged, and `computeSlots` emits in-hours slots only (FR-5); new error codes `INVALID_INPUT`, `INVALID_BODY`, `INTERNAL`; additive response fields (`open`, alternatives on other resources); spam-control notes (8.3); integrity-test evidence (15, 18.1); decisions log entries for 2026-11-26 and 2026-11-27 |
| 0.5 | As-built update after the week 5 calendar UI and customer booking flow: public venue page at `/v/[slug]`, signed form token and its two error codes (`FORM_EXPIRED`, `TOO_FAST`), `GET /api/booking-form-token`, selection rules for fixed and flexible lengths (FR-15), spam-control notes (8.3), open question 7, decisions log entries for 2026-11-27 |
| 0.6 | As-built update after week 6: `NotificationChannel` with a Brevo adapter, confirmation email with `.ics`, `GET /api/bookings/[code]/public`, `POST /api/bookings/[code]/cancel`, `POST /api/bookings/recover`, `/manage/[code]`, the manage token carried in the URL fragment, recovery that issues a new token, new template `booking_recovery`, `timezone` added to the public status response, lifecycle test, decisions log entries for 2026-11-29 |
| 0.7 | As-built update after week 7a: sign-in, dashboard day view, staff quick-add, print day sheet, staff cancel through `POST /api/bookings/[code]/transition` (keyed by code, not id), pure staff state machine, `/login` and proxy redirects, decisions log entries for 2026-11-29 |
| 0.8 | As-built update after week 7b: setup wizard with six templates and a live calendar preview, settings page, closures (blackouts), staff invites and revocation, owner-only API routes, `staff_invite` template, `/auth/confirm` and `/auth/set-password`, decisions log entries for 2026-11-30 |
| 0.9 | Status and evidence update: weeks 5 to 7 verified by the automated scripts and by manual browser checks; verification log added to 18.1; progress note added to section 17 |
| 0.10 | Site redesign, steps 1 to 3 (docs/Takda_Site_Needs.md): Ink & Marigold tokens, shared public header, dashboard shell (sidebar, phone pill, menu sheet, venue switcher), landing page, restyled sign-in, forgot password (`POST /api/auth/forgot`, `password_reset` template, buckets `forgot:email` and `forgot:ip`), decisions log entries for 2026-12-01 |
| 0.11 | Site redesign, step 4: owner-only venue creation (server check on `POST /api/dashboard/venues`, `can_create_venue` in app_metadata, `npm run grant-owner`, direct insert on `businesses` revoked), owner Payment details setting (`payment_methods`, `payment_notes`, `PUT /api/dashboard/venues/[slug]/payment`, `/dashboard/payment-details`), decisions log entries for 2026-12-01 |
| 0.12 | Scope check: the reservation request flow (customer accounts, payments) is parked as a design proposal and stays out of the 12-week plan; work resumes at week 8 |
| 0.13 | As-built update after week 8: QR image route, QR in the confirmation email, public `/checkin/[code]`, staff scanner at `/dashboard/checkin` with typed-code fallback, `POST /api/checkin`, pure `checkInCheck` rules, Check in and No-show buttons in the day list, `test:checkin`, decisions log entries for 2026-12-02 |
| 0.14 | As-built update after week 9: approval mode (settings and wizard fields, request emails, Approve and Decline in the day list, pending group on the day view), `reminder`, `request_received`, `request_approved`, `request_declined` and `request_expired` templates, cron routes `/api/cron/reminders` and `/api/cron/expire-pending`, SQL functions for auto-complete and the rate-limit sweep, `supabase/cron.example.sql`, keep-alive workflow, `test:jobs`, decisions log entries for 2026-12-02 |
| 0.15 | Week 10: directions link made a proper touch target and named after the venue, skip link and `main` landmarks, 44 px controls, focus and reduced-motion safety net, login error wiring, `docs/Accessibility_Checklist.md`; Leaflet map deferred; decisions log entries for 2026-12-03 |
| 0.16 | Replanned as a personal project: weeks 11 and 12 (paper, adviser, classmate SUS, 10-venue research, load test, demo video) are replaced by the phases in CLAUDE.md (prove it by hand, make it safe for real customers, pilot with one venue, build only what the pilot asks for); added `docs/Walkthrough_Checklist.md`; decisions log entries for 2026-12-04 |
| 0.17 | Docs reconciled with the code and the live database (2026-12-13): missing routes, error codes, rate-limit bucket, payment columns, configuration limits, notification design, and as-built gaps (retention, timezone, closures and removals with upcoming bookings) |

> **Name:** *Takda* means "set" or "appointed" in Filipino, as in a fixed time. Tagline: *"Sakto ang oras."*

---

## 1. Overview

Takda is a web-based reservation system for small businesses that rent or schedule time: courts, clinics, salons, function halls, study rooms and similar. Owners configure their business once (resources, services, opening hours, rules). Customers see an hourly calendar where reserved slots show **red**, book in under a minute, and receive an email confirmation. Staff can also record phone and walk-in bookings on the same calendar, and check customers in by scanning a QR code.

Takda is **open-ended by design**: every business-specific detail lives in configuration, not code. That makes it easy to tailor to a real business if the chance arises, and it removes the need for interviews at this stage.

### 1.1 Learning objectives (the real purpose of this capstone)

| Area | Skill practiced |
|---|---|
| Full-stack web | Next.js (App Router), API routes, Supabase (Postgres, Auth, RLS) |
| Data integrity | Time-range modeling, database-level double-booking prevention, idempotent writes |
| Security | Row Level Security, token design, rate limiting, spam control |
| Integrations | Transactional email with calendar files, swappable SMS adapter, QR generation and scanning |
| UX | Calendar UI, accessibility, mobile-first design, front-desk workflows |
| Process | Double Diamond, assumption logging, usability testing, decisions log |

### 1.2 Positioning and alternatives considered

A reviewer will ask why an owner shouldn't just use Messenger, Calendly or a salon app. The table below records my understanding of each alternative; **verify current plans and features before citing any cell in the paper**.

| Alternative | Likely strengths | Likely gaps for a small multi-resource venue |
|---|---|---|
| Messenger / phone / notebook | Zero setup, already in use | No shared availability, no check-in, no record, easy to double-book |
| Calendly (free plan) | Fast setup, familiar to customers | Built around a person's calendar rather than several resources (Court 1-3) with their own hours; no front-desk check-in |
| Booksy / Fresha | Strong for salons | Salon-focused and app-first; pricing to check |
| SimplyBook.me | Feature-rich | Heavier setup; many features on paid tiers |
| Google Calendar appointment schedules | Free, familiar | One calendar at a time; no resource model; no check-in |

**Positioning statement**

> Takda is a zero-cost, zero-hardware reservation system for small Philippine venues with **several bookable resources** (courts, chairs, halls) and **front-desk staff**, where today the system is a Facebook page and a notebook.

**Four defensible wedges** (everything else is table stakes and should not be presented as a differentiator):

1. **Configurable inventory:** multiple resources, per-resource hours, variable service durations, turnover buffers and overnight windows.
2. **One calendar for every channel:** customer self-service and staff-entered phone/walk-in bookings share the same availability, so the calendar never drifts from reality.
3. **QR check-in without hardware:** staff scan with a phone camera.
4. **Free-tier stack:** the entire system runs on free tiers.

---

## 2. Problem Statement

> Small venue owners need a way to take and manage time-slot bookings without double-booking or chasing confirmations in chat, because Messenger and phone bookings are untracked, easy to forget, and invisible to other customers.

### 2.1 Assumptions (to be tested with the protocol in 2.2)

| # | Assumption | Confidence | How to validate cheaply |
|---|---|---|---|
| A1 | Many small venues take bookings through Messenger, calls or paper notebooks | High | Secondary research (2.2) |
| A2 | Double bookings and "is it available?" messages are common | Medium | Secondary research (2.2) |
| A3 | No-shows cost owners money or lost slots | Medium | Ask any owner if one becomes available |
| A4 | Owners are not technical and need setup under 10 minutes | High | Timed setup task with classmates |
| A5 | Customers mostly book from phones | High | Check mobile traffic if deployed |
| A6 | Email is an acceptable first channel; SMS is preferred later | Medium | Compare delivery and read rates in testing |
| A7 | Free tiers are enough for demo-scale usage | High | Load test within limits |
| A8 | Many bookings still arrive by phone or walk-in, so staff must be able to record them | High | Secondary research (2.2) |
| A9 | Some customers have no email address | Medium | Secondary research (2.2) |

### 2.2 Validation without stakeholder interviews (secondary-research protocol)

1. Select **10 venues** in Makilala and Kidapawan across four categories (court, salon, clinic, hall).
2. For each, record on a fixed form: Do they publish booking instructions or post open slots? Are there public "fully booked" or "slot available" posts? Are there visible complaints about double booking, no-shows or slow replies? Are hourly rates listed?
3. Tabulate as **Assumption → Observable proxy → Evidence count**. This upgrades A1, A2 and A8 from "assumed" to "supported by public data from N venues".
4. Ethics: use public pages only, and record counts and patterns, never customers' names or comments verbatim.
5. Complementary methods: heuristic evaluation by your adviser, SUS and timed tasks with 5 to 8 classmates, and the automated tests in section 18.

---

## 3. Goals and Non-Goals

### 3.1 Goals
1. **Zero double bookings**, enforced by the database and not only by the UI.
2. **Fast booking:** a customer completes a booking in under 60 seconds.
3. **Easy configuration:** an owner can create a bookable business in under 10 minutes using a template.
4. **Clear availability:** reserved slots are visible at a glance, including for color-blind users.
5. **Swappable notifications:** email now, SMS later, without touching booking logic.
6. **One calendar for every channel:** staff can record phone and walk-in bookings in under 15 seconds.
7. **Runs entirely on free tiers**, with no hardware.

### 3.2 Non-Goals (v1)
- Online payments or deposits
- Recurring bookings and multi-day packages
- Native mobile apps (the responsive web app is the product)
- Integration with any government or LGU system
- Marketplace features (reviews, ratings, discovery across businesses)
- Customer accounts and waitlists
- Multi-language UI (English with local-friendly copy)
- AI features (removed in v0.2; see section 11)

---

## 4. Users and Personas

> All personas are fictional and assumption-based.

| Persona | Role | Goals | Pain points |
|---|---|---|---|
| **Ma'am Liza**, 45, court owner | Business owner | Fill slots, avoid double booking, spend less time on Messenger | Not tech-savvy, answers the same questions all day |
| **Kuya Ben**, 28, front-desk staff | Staff | Record phone bookings, know who is arriving, check them in quickly | Arguments over who booked first |
| **Jun**, 21, young professional | Customer | Book a Saturday evening slot fast, see what's free | Waiting for replies, unsure if a slot is really available |

### 4.1 Roles and permissions

| Role | Authentication | Can do |
|---|---|---|
| Owner | Supabase Auth (email/password); `business_members.role = 'owner'` | Everything for their business: configuration, bookings, staff management |
| Staff | Supabase Auth, invited by the owner; `business_members.role = 'staff'` | View and manage bookings, create bookings for callers, check in, print the day sheet. Cannot change configuration or manage staff |
| Customer | None by design; holds no row anywhere | View availability and book. Authority comes from two tokens only: `code` (low risk, identifies a booking) and `manage_token` (high risk, emailed, stored only as a hash) |

### 4.2 Staff invitation flow
1. The owner enters a staff email at `/dashboard/staff`; the server inserts a `staff_invites` row (email lowercased; 3 invites per address per hour).
2. The server makes sure an auth user exists (`createUser` with the email pre-confirmed) and generates a recovery link. Takda sends the email itself through the notification layer (template `staff_invite`), not Supabase's own mailer. A person who has never signed in gets a "set your password" link; an existing user gets a plain sign-in link.
3. The set-password link opens `/auth/confirm`, which shows a button and only then posts to `/auth/verify`, because mail scanners open links and would use up a one-time token. `/auth/verify` exchanges the token for a session and redirects to `/auth/set-password`.
4. Whenever a signed-in, email-confirmed user loads the dashboard, any pending `staff_invites` for their email become `business_members` rows with `role = 'staff'` and `accepted_at` is set. A mistyped address therefore gives nobody access.
5. Revoking staff deletes the `business_members` row and the invite row. Access ends immediately because every policy and route goes through membership. Owners cannot be removed here. A pending invite can be cancelled.

---

## 5. Scope

### 5.1 MVP (must exist for the demo)
- Business setup wizard with **templates** (court, clinic, salon, hall, study room)
- Resources, services, opening hours (including overnight windows), blackout dates, booking rules, turnover buffer
- Public venue page with hourly calendar (available, reserved/red, buffer, closed, past)
- Guest booking with name, email and optional phone
- **Staff-created bookings** for phone and walk-in customers
- Database-enforced double-booking prevention, including buffers
- Idempotent booking submission
- Email confirmation with a calendar (`.ics`) attachment, and cancellation via an emailed manage link
- Booking recovery if the customer loses the email
- Staff role and staff invitations
- Owner and staff dashboard: day view (with customer phone), upcoming bookings, cancel booking, **printable day sheet**
- Rate limiting and basic spam control on public routes

### 5.2 v1 (experience layers; each module independently cut-able)
- **QR code** in the confirmation email, staff scan page, check-in
- No-show marking and auto-complete job
- Approval mode (`pending` requests) with expiry
- Reminder emails (scheduled)
- **Leaflet map** on the venue page (baseline: address line plus a "Get directions" link)
- Retention and anonymization job (policy is documented in the MVP; automation may slip to v1.1)

### 5.3 Later
SMS adapter, recurring bookings, deposits, per-resource slot length, AI-assisted features (see section 11), exports and reports, optional CAPTCHA.

### 5.4 Cut order
If any week slips, cut in this order: **(1) Leaflet map, (2) reminders, (3) approval mode.** The MVP is never cut.

---

## 6. User Stories and Acceptance Criteria

### Owner
| ID | Story | Acceptance criteria |
|---|---|---|
| O1 | As an owner, I can create my business from a template so setup is fast. | Template pre-fills resources, services, hours and rules; all are editable; setup completes in under 10 minutes in testing |
| O2 | I can set opening hours per weekday, optionally per resource, including overnight windows. | A 20:00 to 02:00 window is accepted; slots outside hours render as closed and cannot be booked |
| O3 | I can block dates or time ranges. | Blocked ranges render grey and are rejected by the booking API |
| O4 | I can set booking rules: slot length, min/max duration, lead time, max advance days, buffer, cancellation cutoff, active bookings per email. | Rules are enforced server-side, not only in the UI |
| O5 | I can see today's and upcoming bookings in one view. | Day view lists time, resource, customer, phone and status, sorted by time |
| O6 | I can cancel a booking and the customer is notified if an email exists. | Slot becomes available; cancellation email is logged |
| O7 | I can create a booking on behalf of a caller so the calendar reflects reality. | Appears immediately on the public calendar; stored with `source = 'staff'` and the staff user; bypasses lead time; still enforces overlap, hours and blackouts; completes in under 15 seconds |
| O8 | I can print today's day sheet. | `/dashboard/day?print=1` prints a clean table of time, resource, customer, phone and status |
| O9 | I can invite and revoke staff. | Invite email sent; revoked staff lose access immediately |
| O10 (v1) | I can approve or decline pending requests. | Pending requests appear at the top of the day view; decision emails are logged |

### Customer
| ID | Story | Acceptance criteria |
|---|---|---|
| C1 | I can see which hours are free or taken. | Reserved slots are red with an icon and label; available slots are green |
| C2 | I can book a slot with my name and email. | Completes in under 60 seconds in usability tests |
| C3 | If someone books the slot first, I'm told clearly and shown alternatives. | Conflict returns `SLOT_TAKEN` with up to 3 alternative times |
| C4 | I receive a confirmation email. | Includes details, a calendar file, a manage link and (v1) a QR code |
| C5 | I can cancel within the allowed window. | After the cutoff, cancellation is refused with an explanation |
| C6 | *(retired in v0.2; was the AI booking box)* | |
| C7 | If I lose my confirmation email, I can get my booking links again using my email. | Always returns the same response whether or not bookings exist. New links are emailed and replace the old ones, because only the token hash is stored |

### Staff
Staff can do O5, O6, O7 and O8. Additionally:

| ID | Story | Acceptance criteria |
|---|---|---|
| S1 (v1) | I can scan a customer's QR to check them in. | Marks the booking `checked_in` with timestamp and staff user; cancelled, wrong-day or already-used codes show a clear warning |
| S2 (v1) | I can mark a no-show. | Status changes and is visible in the day view |

---

## 7. Functional Requirements

### 7.1 Configuration and templates
- **FR-1** Each business has a configurable timezone (default `Asia/Manila`). As built, the column exists and every part of the app reads it, but there is no setting for it: new venues are always `Asia/Manila`.
- **FR-2** Resources, services and rules are stored as data; no business-specific logic in code.
- **FR-3** Opening hours may be set per business or overridden per resource. Multiple windows per weekday are allowed (several rows). Overnight windows use `close_day_offset = 1`.
- **FR-4** Five setup templates ship as seed data (court, clinic, salon, hall, study room), plus a blank one; the wizard pre-fills from one and everything remains editable. Templates are TypeScript constants (`src/lib/venue/templates.ts`), not database rows. Prices are left blank for the owner to set, and no template turns on approval mode (the owner can switch it on in the wizard or settings). The wizard shows a live calendar preview computed from the unsaved draft with the same `computeSlots` function the public calendar uses.

### 7.2 Availability and booking
- **Configuration limits (as built, `validateVenueConfig`):** name 2 to 80 characters; web address 3 to 40; 1 to 20 resources; up to 20 services; slot 5 to 480 minutes; booking length 5 to 1440; notice 0 to 10080 minutes; advance 1 to 365 days; cancel cutoff 0 to 720 hours; turnover 0 to 240 minutes; active bookings per email 1 to 20; pending hold 1 to 72 hours; reminder 0 to 1440 minutes.
- **Changes that touch upcoming bookings (as built):** adding a closure, changing hours, or removing a resource does not check for, cancel or notify bookings already made. They stay confirmed; staff must cancel them by hand.

- **FR-5** Availability is computed on the server by a pure function (`computeSlots`) from opening windows, blackout ranges, held booking ranges, business rules and the current time. It is unit-tested without a database. Slots are laid out from each window's opening time in steps of `slot_minutes` (so a venue opening at 08:30 gets 08:30, 09:30, ...), windows that touch or overlap are merged so a booking can cross a split-shift boundary, and only slots inside opening hours are emitted: the calendar paints the gaps as "Closed". A companion pure function, `validateBookingRange`, applies the FR-8 rule checks (alignment, duration, hours, blackouts, lead time, max advance); overlap with other bookings is left to the database.
- **FR-6** Each booking stores `during` (what the customer booked), `buffer_minutes` (snapshot of the rule at booking time) and `held` (`during` plus the buffer after it, set by a trigger). The exclusion constraint operates on `held`, so a turnover gap is enforced by the database.
- **FR-7** Booking creation is one atomic insert. Constraint violation `23P01` maps to `409 SLOT_TAKEN` and returns up to 3 alternatives. It must never surface as a 500.
- **FR-8** Server-side validation, in order: authentication path, rate limits, input shape, slot alignment, duration, opening hours, blackouts, lead time (customer path only), max advance, per-email active limit (customer path only), then insert.
- **FR-9** If a service is selected, duration equals the service duration. Otherwise duration is a multiple of `slot_minutes` between the min and max.
- **FR-10** Every booking gets a unique 8-character `code` (Crockford base32: no I, L, O or U) generated server-side from a secure random source.
- **FR-11** `POST /api/bookings` accepts an `Idempotency-Key`; a replay returns the original booking instead of a conflict.
- **FR-12** Staff path: a valid session with `is_member(business_id)` skips lead time, the per-email limit and spam checks, may book a slot that has started but not ended, and does not require an email (name plus phone or email is required). Status is `confirmed` even when approval mode is on.

#### 7.2.1 Booking state machine

```
pending ──approve──> confirmed ──scan──> checked_in ──end──> completed
   │                     │
   ├──decline──> declined│
   ├──expire───> cancelled
                         ├──customer cancel (before cutoff)──> cancelled
                         ├──staff cancel (any time)──────────> cancelled
                         ├──staff mark (after the slot)──────> no_show
                         └──end + 24 h, still unmarked───────> completed
```

| From | To | Actor | Conditions |
|---|---|---|---|
| pending | confirmed | Owner or staff | Approval mode only |
| pending | declined | Owner or staff | Approval mode only |
| pending | cancelled | System | Past `expires_at` (reason `expired`) |
| pending, confirmed | cancelled | Customer | Before `cancel_cutoff_hours`; manage token required |
| pending, confirmed | cancelled | Owner or staff | Any time |
| confirmed | checked_in | Owner or staff | Within the check-in window (section 12) |
| confirmed | no_show | Owner or staff | After the slot ends |
| checked_in | completed | System | At `upper(during)` |
| confirmed | completed | System | 24 hours after the slot ends, if not marked `no_show` |

**Invariants:** the terminal states `cancelled`, `declined` and `no_show` release the slot; all other states hold it. Illegal transitions return `INVALID_TRANSITION`. Every cancellation records `cancelled_at`, `cancelled_by` and `cancel_reason`.

#### 7.2.2 Pending semantics (approval mode)
A `pending` booking **holds the slot** and participates in the exclusion constraint, so only one pending request can exist per slot. It expires to `cancelled` after `pending_hold_hours` (default 4), freeing the slot and notifying the customer. Pending requests are shown at the top of the day view.

### 7.3 Calendar UI
- **FR-13** Week and day views with hourly rows; mobile defaults to day view. A window that crosses midnight continues in the next day's column.
- **FR-14** Slot states, none relying on color alone:

| State | Look | Label |
|---|---|---|
| Available | Green | (time) |
| Reserved | Red with lock icon | "Taken" |
| Turnover (buffer) | Light red diagonal stripes | "Turnover" |
| Closed | Grey | "Closed" |
| Blocked | Grey with crosshatch | "Blocked" |
| Past / too soon / too far ahead | Grey, muted | "Unavailable" |
| Selected | Outlined | |
| Your booking | Blue | "Yours" |

- **FR-15** Selecting a range of adjacent available slots creates one booking; the UI prevents selecting across unavailable slots. With a service selected, one tap picks the start and the length is the service length. Without services, the first tap picks the minimum length, a later tap on the same run extends or trims it up to the maximum, and any other tap starts over. A selection never crosses a reserved, turnover, blocked or closed slot.
- **FR-16** Staff quick-add: tapping a free slot in the dashboard opens a short form (name, phone, optional email, service).

### 7.4 Notifications
- **FR-17** All notifications go through one `NotificationChannel` interface (section 10).
- **FR-18** MVP ships an **email adapter**; an **SMS adapter** can be added without changes to booking code.
- **FR-19** Every attempt is recorded in `notification_log` (with `business_id`), including status and provider response. A failed notification never fails a booking.
- **FR-20** Templates: booking confirmed (with `.ics`), booking cancelled, booking recovery, reminder, and (v1) request received, approved, declined and expired.
- **FR-21** The `.ics` attachment contains the booking time, venue name and address, a UID equal to the booking ID, and no personal data.
- **FR-22** No notification is attempted when the booking has no email.

### 7.5 (Removed in v0.2)
AI-assisted booking was descoped. See section 11.

### 7.6 QR check-in (v1)
See section 12.

### 7.7 Map (v1)
- **FR-23** Baseline: the venue page shows the address and a "Get directions" link. As built, the link opens Google Maps with the venue name and address as the search (no API key, no coordinates), is at least 44 px tall, and says it opens in a new tab.
- **FR-24** Upgrade: a Leaflet map with a pin from the business's `lat` and `lng`; the owner sets the location by clicking the map. A "near me" feature uses the browser Geolocation API and stores no location without consent.

### 7.8 Scheduled jobs

| Job | Schedule | Mechanism | Action |
|---|---|---|---|
| Reminders (v1) | Every 15 min | `pg_cron` → `pg_net` → `/api/cron/reminders` | Send a reminder for `confirmed` bookings with an email where `reminder_sent_at` is null, start is in the future and start is within `reminder_minutes`. The query is idempotent and tolerant of missed runs |
| Expire pending (v1) | Every 15 min | `pg_cron` → `pg_net` → `/api/cron/expire-pending` | Cancel pending bookings past `expires_at` and notify |
| Auto-complete (v1) | Every 15 min | `pg_cron` (SQL only) | Apply the completion rules in 7.2.1 |
| Rate-limit sweep | Hourly | `pg_cron` (SQL only) | Delete `rate_limits` rows older than one day |
| Retention (v1.1) | Daily | `pg_cron` (SQL only) | Anonymize and purge per section 14.2 |
| Keep-alive | Daily | GitHub Actions → `/api/health` | Trivial database query so the free project is not paused for inactivity (verify current rules) |

Cron routes require a shared secret header and are safe to run more than once.

**As built (v0.14).** `GET /api/cron/reminders` and `GET /api/cron/expire-pending` need the `x-cron-secret` header to equal `CRON_SECRET` (503 if it is unset, 401 if wrong). A reminder is claimed by setting `reminder_sent_at` where it is still null, so overlapping runs cannot both send; if the email is not accepted the claim is released and the next run retries until the booking starts. Expire-pending cancels with reason `expired` only `where status = 'pending'`, so an approval at the same moment wins. Auto-complete and the rate-limit sweep are the SQL functions `takda_auto_complete()` and `takda_sweep_rate_limits()` (migration `20261202000000`, executable by the service role only). The schedules were created by hand in the Supabase SQL editor with pg_cron and pg_net, because they need the deployed address and the secret; they live in the database (`cron.job`), and the script that made them is in git history (commit 6a4100f). Keep-alive is `.github/workflows/keep-alive.yml`, which pings `/api/health` daily and needs an `APP_URL` repository secret. Retention (v1.1) is not built.

---

## 8. System Architecture

### 8.1 Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend and API | **Next.js 16** (App Router, TypeScript, `src/` layout) on **Vercel** | API routes keep secrets server-side. Next 16 renames middleware to `proxy.ts`. Cache Components are turned off because availability must always be live. Choose the Singapore function region if available |
| Database and Auth | **Supabase** (Postgres, Auth, RLS) | Choose the Singapore region; hosted DB, so no local database needed |
| Email | **Brevo** (free tier) | No custom domain required; verify attachment support on the free plan |
| Maps (v1) | **Leaflet** + OpenStreetMap tiles | Follow the tile usage policy; avoid heavy use |
| QR (v1) | `qrcode` (generate), `html5-qrcode` (scan) | No API or cost |
| Scheduling | Supabase `pg_cron` + `pg_net`; GitHub Actions for keep-alive | Vercel's free-plan cron is too coarse for 15-minute jobs (verify) |
| Rate limiting | Postgres `rate_limits` table and function (section 9.4) | Optional upgrade: Upstash Redis |
| Testing | Vitest (unit, integration); Playwright optional | Playwright is optional on a low-spec laptop; a manual end-to-end checklist is an acceptable fallback |
| Source control | Git + GitHub | Feature branches per module |

### 8.2 Key API routes

| Route | Purpose |
|---|---|
| `GET /api/availability?resourceId=&from=` | Slots with state for a week |
| `GET /api/booking-form-token` | Signed timestamp issued when the booking form opens (spam control, 8.3) |
| `POST /api/bookings` | Create a booking (customer or staff path) |
| `GET /api/bookings/[code]/public` | Minimal public status (no personal data) |
| `POST /api/bookings/[code]/cancel` | Cancel with a manage token |
| `POST /api/bookings/recover` | Re-issue manage links by email |
| `POST /api/dashboard/venues` | Create a venue (owners and approved accounts only) |
| `PUT /api/dashboard/venues/[slug]` | Owner saves the venue configuration |
| `POST`, `DELETE /api/dashboard/blackouts` | Owner adds or removes a closure |
| `POST`, `DELETE /api/dashboard/staff` | Owner invites or revokes staff |
| `POST /auth/verify` | Exchange an emailed one-time token for a session |
| `PUT /api/dashboard/venues/[slug]/payment` | Owner saves payment details |
| `POST /api/auth/forgot` | Email a one-time password-reset link (always 200 for a valid address) |
| `POST /api/bookings/[code]/transition` | Staff actions: approve, decline, cancel, no_show (keyed by booking code) |
| `POST /api/checkin` | Staff scan check-in (v1) |
| `GET /api/bookings/[code]/qr.png` | QR image for the email (v1) |
| `GET /api/cron/*` | Scheduled jobs (secret header) |
| `GET /api/health` | Keep-alive |

#### 8.2.1 API contracts and error codes

```
GET /api/availability?resourceId=<uuid>&from=<YYYY-MM-DD>
200 → { timezone, slots: [{ start, end, state }], open: [{ start, end }] }
      state ∈ available | reserved | turnover | closed | blocked | unavailable
      (computeSlots never emits closed; hours outside `open` are painted closed by the UI)

POST /api/bookings
Headers: Idempotency-Key: <uuid>
Body: { businessSlug, resourceId, serviceId?, start, durationMinutes?,
        customerName, customerEmail?, customerPhone?, notes?, honeypot: "",
        formToken }   (formToken: customer path only; staff path does not send one)
201 → { code, during: { start, end }, status, manageUrl? }   (manageUrl only if an email exists)
200 → existing booking (idempotent replay; no manageUrl, because only the token's hash is stored)
409 → { error: "SLOT_TAKEN", message, alternatives: [{ start, end }] }   (up to 3)
422 → { error: "<RULE CODE>", field, message }
429 → { error: "RATE_LIMITED", retryAfter }

GET /api/bookings/[code]/public
200 → { businessName, resourceName, timezone, start, end, status }   (nothing else, ever)

POST /api/bookings/[code]/cancel      Body: { manageToken }
POST /api/bookings/recover            Body: { businessSlug, email } → 200, empty body, whether or not bookings exist (429 when rate limited)
POST /api/bookings/[code]/transition  Body: { action }   (staff session required)
POST /api/checkin                     Body: { code }     (staff session required)
```

| Code | HTTP | Meaning |
|---|---|---|
| `SLOT_TAKEN` | 409 | Exclusion constraint violated |
| `INVALID_START` | 422 | Start not aligned to the slot grid |
| `LEAD_TIME` | 422 | Too close to now (customer path) |
| `BEYOND_MAX_ADVANCE` | 422 | Too far in the future |
| `DURATION_INVALID` | 422 | Outside min/max or not a slot multiple |
| `OUTSIDE_HOURS` | 422 | Range not within opening hours |
| `BLACKOUT` | 422 | Overlaps a blackout range |
| `PAST_SLOT` | 422 | Slot already ended |
| `LIMIT_ACTIVE_BOOKINGS` | 422 | Too many active bookings for this email |
| `CANCEL_CUTOFF_PASSED` | 422 | Cancellation window closed |
| `INVALID_TRANSITION` | 409 | State machine forbids the action. Check-in refusals also carry `reason` (`already_checked_in`, `cancelled`, `not_confirmed`, `too_early`, `ended`) and, for `too_early`, `opensAt` |
| `UNAUTHENTICATED` | 401 | Staff route without a session |
| `FORBIDDEN_NOT_MEMBER` | 403 | Session is not a member of this business |
| `FORBIDDEN_NOT_OWNER` | 403 | Owner-only action, or an account not approved to create venues |
| `SLUG_TAKEN` | 409 | The venue web address is already used |
| `ALREADY_MEMBER` | 409 | The invited email is already on the staff |
| `NOT_CONFIGURED` | 503 | Cron route called while `CRON_SECRET` is unset or shorter than 16 characters |
| `NOT_FOUND` | 404 | Unknown code or token |
| `RATE_LIMITED` | 429 | Bucket exhausted |
| `FORM_EXPIRED` | 422 | Form token missing, invalid or older than 2 hours; the client fetches a new token |
| `TOO_FAST` | 422 | Form token younger than 3 seconds; the client waits at least 3.2 seconds before submitting, so a person never sees this |
| `INVALID_INPUT` | 422 | Malformed field (name, email, phone, ids, timestamp, unknown resource or service); includes `field` |
| `INVALID_BODY` | 400 | Request body is not valid JSON |
| `INTERNAL` | 500 | Unexpected failure; never used for a slot conflict |

**Alternatives on conflict:** up to 3 nearest free start times for the same duration, on the same resource and day, falling back to other resources. An alternative on a different resource also carries `resourceId` and `resourceName`. A filled honeypot returns a fake `201` (with `during: null`) and stores nothing.

### 8.3 Security basics
- Row Level Security on every table; the policy matrix is in section 9.3.
- Customers act only through the `code` and `manage_token`. The manage token is 32 random bytes, emailed only, stored as a SHA-256 hash, and cleared when the booking ends. It never appears in a QR code. The emailed link carries it in the URL fragment (`/manage/{code}#token=...`), which browsers do not send to servers, so it stays out of access logs and referrers.
- API keys (Brevo, Supabase service role, cron secret) live in server-side environment variables only.
- **Rate limits** (fixed window, per hashed key):

| Bucket | Key | Limit | Window |
|---|---|---|---|
| `book:ip` | IP hash | 5 | 10 min |
| `book:business` | business ID | 20 | 1 min |
| `public:ip` | IP hash | 60 | 1 min |
| `checkin:code` | booking code | 10 | 1 min |
| `recover:email` | email hash | 3 | 60 min |
| `forgot:email` | email hash | 3 | 60 min |
| `forgot:ip` | IP hash | 10 | 10 min |
| `invite:email` | email hash | 3 | 60 min |

- **Spam control on guest booking** (all free): a hidden honeypot field (a filled value gets a fake success and no insert), a minimum time-to-submit of 3 seconds (signed timestamp), the rate limits above, and a cap on active future bookings per email (default 3). A CAPTCHA such as Cloudflare Turnstile is deferred. The minimum time-to-submit check uses a signed token (`<issuedAtMs>.<HMAC-SHA256>`, secret in `FORM_TOKEN_SECRET`) issued by `GET /api/booking-form-token` when the booking dialog opens: under 3 seconds returns `TOO_FAST`, over 2 hours or invalid returns `FORM_EXPIRED`. The token proves elapsed time only and is not authority for anything else. The rate limiter fails open if its own database call errors, and a development-only switch (`RATE_LIMIT_DISABLED=true`, ignored in production) turns off the rate limits and the form-token check for the concurrency test.

---

## 9. Data Model

Tables: `businesses`, `business_members`, `staff_invites`, `resources`, `services`, `opening_hours`, `blackout_dates`, `bookings`, `notification_log`, `rate_limits`.

### 9.1 Schema

```sql
create extension if not exists btree_gist;

create table businesses (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id),
  name text not null,
  slug text unique not null,
  category text,
  description text,
  address text,
  lat double precision,
  lng double precision,
  timezone text not null default 'Asia/Manila',
  slot_minutes int not null default 60 check (slot_minutes between 5 and 480),
  min_duration_minutes int not null default 60,
  max_duration_minutes int not null default 240,
  lead_minutes int not null default 60,
  max_advance_days int not null default 30,
  cancel_cutoff_hours int not null default 12,
  buffer_minutes int not null default 0 check (buffer_minutes between 0 and 240),
  max_active_per_email int not null default 3,
  require_approval boolean not null default false,
  pending_hold_hours int not null default 4 check (pending_hold_hours between 1 and 72),
  reminder_minutes int not null default 60 check (reminder_minutes between 0 and 1440),
  contact_email text,             -- not used by the app yet
  payment_methods jsonb not null default '[]'::jsonb
    check (jsonb_typeof(payment_methods) = 'array' and jsonb_array_length(payment_methods) <= 5),
  payment_notes text check (payment_notes is null or char_length(payment_notes) <= 500),
  created_at timestamptz not null default now(),
  check (min_duration_minutes <= max_duration_minutes)
);

create table business_members (
  business_id uuid not null references businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','staff')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create table staff_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  email text not null,
  invited_by uuid not null references auth.users(id),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id, email)
);

create table resources (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  active boolean not null default true,
  unique (id, business_id)
);

create table services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  duration_minutes int not null check (duration_minutes > 0),
  price_php numeric(10,2),
  active boolean not null default true
);

create table opening_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  resource_id uuid references resources(id) on delete cascade, -- null = whole business
  weekday smallint not null check (weekday between 0 and 6),
  open_time time not null,
  close_time time not null,
  close_day_offset smallint not null default 0 check (close_day_offset in (0, 1)),
  check (close_day_offset = 1 or close_time > open_time)
);
-- Several rows per weekday are allowed (split shifts). 20:00-02:00 is
-- open_time 20:00, close_time 02:00, close_day_offset 1.

create table blackout_dates (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  resource_id uuid references resources(id) on delete cascade,
  during tstzrange not null,
  reason text
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  resource_id uuid not null,
  service_id uuid references services(id),
  customer_name text not null,
  customer_email text,            -- nullable: walk-ins, and anonymization after retention
  customer_phone text,
  during tstzrange not null check (not isempty(during)),
  buffer_minutes int not null default 0 check (buffer_minutes between 0 and 240),
  held tstzrange not null,        -- set by trigger: during plus the buffer after it
  status text not null default 'confirmed'
    check (status in ('pending','confirmed','checked_in','completed',
                      'cancelled','declined','no_show')),
  source text not null default 'web' check (source in ('web','staff')),
  code text unique not null,      -- 8-char Crockford base32; low-risk identifier
  manage_token_hash text,         -- SHA-256 of the emailed token; cleared when terminal
  idempotency_key text,
  notes text,
  expires_at timestamptz,         -- pending holds only
  reminder_sent_at timestamptz,
  checked_in_at timestamptz,
  checked_in_by uuid references auth.users(id),
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id),   -- null = customer or system
  cancel_reason text check (cancel_reason in ('customer','staff','expired')),
  created_by uuid references auth.users(id),     -- staff user when source = 'staff'
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (resource_id, business_id) references resources(id, business_id),
  unique (business_id, idempotency_key),
  constraint bookings_no_overlap
    exclude using gist (resource_id with =, held with &&)
    where (status not in ('cancelled','declined','no_show'))
);
create index bookings_business_start on bookings (business_id, (lower(during)));

create table notification_log (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  booking_id uuid references bookings(id) on delete set null,
  channel text not null,          -- 'email' | 'sms'
  template text not null,
  to_address text not null,
  status text not null,           -- 'sent' | 'failed'
  provider_message_id text,
  error text,
  created_at timestamptz not null default now()
);
create index on notification_log (business_id, created_at desc);

create table rate_limits (
  bucket text not null,
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (bucket, key, window_start)
);
```

**Why `held` is a trigger-set column:** adding an interval to a `timestamptz` is a `STABLE` (not `IMMUTABLE`) expression in Postgres, so it cannot be used in a generated column.
**Why the buffer is applied after the booking only:** with a buffer on both sides, two adjacent bookings would need twice the intended gap. Applying it after each booking gives exactly one buffer between any two consecutive bookings, in either order.

### 9.2 Functions and triggers

```sql
create function set_booking_held() returns trigger language plpgsql as $$
begin
  new.held := tstzrange(lower(new.during),
                        upper(new.during) + make_interval(mins => new.buffer_minutes),
                        '[)');
  return new;
end $$;
create trigger trg_booking_held
  before insert or update of during, buffer_minutes on bookings
  for each row execute function set_booking_held();

create function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger trg_bookings_updated before update on bookings
  for each row execute function set_updated_at();

create function add_owner_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into business_members (business_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end $$;
create trigger trg_business_owner after insert on businesses
  for each row execute function add_owner_member();

-- One predicate reused by every RLS policy
create function is_member(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from business_members
                  where business_id = b and user_id = auth.uid());
$$;
create function is_owner(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from business_members
                  where business_id = b and user_id = auth.uid() and role = 'owner');
$$;
```

### 9.3 RLS policy matrix

Public (customer) access goes through server routes that use the service role after validating input. Bookings are only ever inserted by server routes.

| Table | anon | staff | owner | service role (server routes) |
|---|---|---|---|---|
| `businesses` | None (public fields are served by server routes) | Read | Read, update (creating a venue is server-only) | All, including insert |
| `business_members` | None | Read own row | Read, insert, delete | All |
| `staff_invites` | None | None | Create, read, delete | All |
| `resources`, `services`, `opening_hours` | Read active rows | Read | Create, read, update, delete | All |
| `blackout_dates` | None (availability API only) | Read | Create, read, update, delete | All |
| `bookings` | None | Read, update (own business) | Read, update | All, including insert |
| `notification_log` | None | Read | Read | Insert |
| `rate_limits` | None | None | None | All |

Example policies:

```sql
alter table bookings enable row level security;
create policy bookings_member_read on bookings
  for select using (is_member(business_id));
create policy bookings_member_update on bookings
  for update using (is_member(business_id)) with check (is_member(business_id));
create policy resources_owner_write on resources
  for all using (is_owner(business_id)) with check (is_owner(business_id));
create policy resources_public_read on resources
  for select using (active);
```

### 9.4 Rate limiter

```sql
create function rate_limit_hit(p_bucket text, p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds)
                                 * p_window_seconds);
  c int;
begin
  insert into rate_limits (bucket, key, window_start, count)
  values (p_bucket, p_key, w, 1)
  on conflict (bucket, key, window_start)
  do update set count = rate_limits.count + 1
  returning count into c;
  return c <= p_limit;
end $$;
```

Keys are hashes (IP, email), never raw values. The function is called only from server routes with the service role.

### 9.5 Table privileges (Data API grants)

Row Level Security decides which rows a role may touch; table privileges decide whether it may touch the table at all, and both are required. Supabase does not auto-grant privileges to its API roles on tables created through SQL, so without explicit grants even the service role fails with `42501 permission denied`. Migration `20261126000100_grants.sql` grants: the service role everything; `authenticated` read and write on the configuration tables, read and update (not insert) on `bookings`, read on `notification_log`; `anon` read on `resources`, `services` and `opening_hours` only; `rate_limit_hit()` to the service role only. Migration `20261126000200_...` revokes `TRUNCATE`, `TRIGGER` and `REFERENCES` from `anon` and `authenticated` (TRUNCATE ignores RLS). **Every future table needs its grants in the same migration.**

---

## 10. Notification Design

```ts
interface NotificationChannel {
  send(input: {
    to: string;
    template: 'booking_confirmed' | 'booking_cancelled' | 'reminder' |
              'booking_recovery' | 'staff_invite' | 'password_reset' |
              'request_received' | 'request_approved' | 'request_declined' | 'request_expired';
    data: Record<string, unknown>;
    attachments?: { filename: string; contentType: string; content: string }[];
  }): Promise<{ ok: boolean; providerId?: string; error?: string }>;
}
// emailChannel (Brevo) ships in MVP; smsChannel (a PH SMS provider) plugs in later.
```

- A `notify()` helper sends through one channel (email; there is no per-business channel setting yet), skips when no address exists, and logs every attempt with the `business_id`. `password_reset` is the exception: it belongs to no venue and is not logged.
- A failed email never fails the booking; it is logged and can be retried.
- Free-tier caution: Brevo's free plan adds its own footer and has a daily send cap; check both and attachment support before the demo.

---

## 11. Deferred: AI Features (removed in v0.2)

AI integration was removed from the scope of this capstone. It was not essential to the core problem (double bookings and chat-based booking), the calendar already lets a customer book in under a minute, and removing it lowers delivery risk. This section number is kept so cross-references stay stable.

### 11.1 Future options (not committed)
- **Natural-language booking box:** a customer types a request and the form is pre-filled for confirmation.
- **Owner setup assistant:** the owner describes the business in a sentence and gets an editable draft of resources, services, hours and rules.
- **Design rule if ever added:** the AI only drafts; the server validates every field and the human confirms. The booking core would not change, because the AI would feed the same validated booking form and endpoints.

---

## 12. QR Check-in (v1)

- **QR-1** Each booking has an 8-character `code` (about 40 bits). The QR encodes `{BASE_URL}/checkin/{code}`. The image is served from `/api/bookings/[code]/qr.png` and embedded in the email; the code is also printed as text in case the client blocks images.
- **QR-2** Opening `/checkin/{code}` logged out shows **business name, resource name, start and end time, and status only**. It never returns customer name, email, phone or notes.
- **QR-3** Logged in as a member of the booking's business, the same page adds the customer name and a **Check in** button. The QR is an identifier, not an authorization: check-in always requires `is_member(business_id)`.
- **QR-4** Check-in rules: only `confirmed` bookings; only from 30 minutes before the start until the end; repeated scans return "already checked in".
- **QR-5** Every check-in records `checked_in_at` and `checked_in_by`.
- **QR-6** The scanner page uses the phone camera via `html5-qrcode`; no hardware is needed. The `checkin:code` rate limit applies.

**As built (v0.13).** The QR image is `GET /api/bookings/[code]/qr.png`: it encodes `{BASE_URL}/checkin/{code}`, needs no database lookup and is cached for a year. The confirmation email embeds it as a remote image from `NEXT_PUBLIC_BASE_URL` and also prints the code, so it only shows in a real inbox when that URL is public. `/checkin/[code]` shows venue, resource, time and status to anyone, and adds the customer name and the Check in button for a signed-in member of that venue (a member who cannot check in yet sees why instead). `POST /api/checkin` is the only way to check in: it needs a session and membership, applies the QR-4 window through the pure `checkInCheck`, and updates with `where status = 'confirmed'`, so two scans at once give one success and one `already_checked_in`. The staff scanner is `/dashboard/checkin`, with a typed-code form for a damaged QR or a blocked camera. The day list has Check in and No-show buttons that call the same routes. The camera needs https or localhost, so a phone on a plain `http://192.168.x.x` address cannot scan; use the deployed site.

---

## 13. UX Requirements

- **UX-1** Mobile-first; the booking flow works one-handed on a 360px-wide screen.
- **UX-2** The red "reserved" state also has an icon, a text label and a pattern, so it is distinguishable for color-blind users and in grayscale. Turnover time is visibly different from a booking.
- **UX-3** Contrast meets WCAG 2.1 AA; all controls are keyboard operable; calendar slots have descriptive `aria-label`s such as "4 to 5 PM, Court 2, reserved".
- **UX-4** Conflict, validation and email-failure states have friendly, specific messages; a conflict offers alternative times.
- **UX-5** Owner setup uses a short wizard that starts from a template and previews the customer calendar.
- **UX-6** Language: simple English with local-friendly copy; times shown in 12-hour format with the business timezone.
- **UX-7** The staff quick-add form needs only name, phone and a slot, so a phone booking takes under 15 seconds.
- **UX-8** The printable day sheet uses print-only CSS and fits one page for a typical day.
- **UX-9** The booking form shows a one-line privacy notice linking to a static `/privacy` page.

### 13.1 Key storyboard (speculative)
Jun scans a QR poster at the venue, opens the calendar, sees 4-5pm already red, picks 5-7pm, confirms, gets an email with a calendar file, and is checked in by Kuya Ben at the door. The key moment is seeing availability at a glance without messaging the owner. A second storyboard covers Kuya Ben recording a phone booking in 15 seconds so the calendar stays truthful.

---

## 14. Non-Functional Requirements

| Area | Requirement |
|---|---|
| Performance | Availability response p95 under 300 ms server time for a week view across 3 resources (calibrate after the first measurement); booking under 2 s |
| Reliability | Double-booking probability is zero by construction; constraint errors never become 500s; email failures do not break bookings |
| Security | RLS on all tables; secrets server-side; hashed manage tokens; rate limits; constrained public payloads |
| Privacy | See 14.2 |
| Accessibility | WCAG 2.1 AA target; automated check plus manual keyboard test |
| Cost | Entire stack on free tiers |
| Maintainability | Modules (QR, map, SMS, reminders) are isolated and can be removed without touching booking core |

### 14.1 Free-tier constraints to verify before the demo

| Service | Constraint to check |
|---|---|
| Brevo | Daily email cap, mandatory footer, attachment support |
| Supabase | Free-project inactivity pausing, database size, `pg_cron` and `pg_net` availability |
| Vercel | Hobby plan limits and terms (as far as I know it is for non-commercial use, so a real business adopting Takda would need a different plan) |
| GitHub Actions | Scheduled-workflow rules (scheduled runs can be disabled after long repository inactivity) |
| OpenStreetMap tiles / Nominatim | Fair-use policies; cache and avoid bulk use |

### 14.2 Privacy and retention

Collect only name, email and optional phone. Consider obligations under the Philippine Data Privacy Act of 2012 (RA 10173) and confirm requirements with your adviser.

| Data | Retention | Mechanism |
|---|---|---|
| Booking records | 12 months after the booking, then anonymize | Daily SQL job sets name to "(deleted)" and clears email and phone; keeps the time range for reporting (v1.1; manual runbook in the MVP) |
| `notification_log` | 90 days | Daily SQL delete |
| Manage tokens | Hashed; cleared when the booking ends | Set `manage_token_hash` to null on terminal states |
| Rate-limit rows | 1 day | Hourly sweep |
| Deletion requests | Handled within 7 days | Manual runbook in the MVP |

**As built (v0.17).** Only the rate-limit sweep and token clearing are automated. There is no job that anonymizes bookings or purges `notification_log`, and no written deletion runbook, although the public `/privacy` page states these periods. Both are due before real customer data (CLAUDE.md, Phase 2).

---

## 15. Success Metrics (capstone-evaluable)

| Metric | Target | How measured |
|---|---|---|
| Double-booking integrity | Exactly 1 success out of 50 simultaneous requests for one slot | Scripted concurrency test (`npm run test:db` and `npm run test:api`). **Result 2026-11-27: passed in both modes (1 success, 49 conflicts, 0 errors)** |
| Buffer integrity | Adjacent bookings closer than the buffer are rejected | Scripted test (same script). **Result 2026-11-27: passed in both modes** |
| Availability latency | p95 under 300 ms, week view, 3 resources | Load test with a region-matched deployment |
| Booking speed | Median under 60 s | Timed usability test with 5 to 8 classmates |
| Staff-created booking | Under 15 s | Timed task |
| Owner setup | Under 10 min using a template | Timed task |
| Constraint errors | 0 surfacing as 500 | Every `23P01` maps to `409 SLOT_TAKEN` |
| Email delivery | 95% received within 10 s in testing | `notification_log` vs inbox timestamps |
| Usability | SUS of 70 or higher | SUS questionnaire after the test |
| Accessibility | Lighthouse 90 or higher; keyboard-only booking possible | Lighthouse and manual test |
| Booking source mix (descriptive) | Report the share of `web` vs `staff` bookings in the demo data | `bookings.source` |

---

## 16. Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Scope growth after the review | Missed deadline | Must items only in the MVP; cut order in 5.4; weekly milestones |
| No real user validation | Weak evidence for the paper | Secondary-research protocol, classmate usability tests, clear limitations section |
| Free-tier limits or project pausing during the demo | Demo failure | Keep-alive ping, wake the project the day before, recorded demo video |
| Time-range and timezone bugs | Wrong availability | `timestamptz` ranges, pure `computeSlots` function, boundary tests (midnight, overnight) |
| Slot squatting with fake emails | Owner calendars blocked | Active-booking cap per email, rate limits, honeypot; email verification is a possible later feature |
| Email lands in spam | Missed confirmations | Confirmation also shown on screen; `.ics` attachment; log delivery |
| Public booking page abused | Spam and cost | Rate limits, honeypot, minimum submit time, optional Turnstile later |
| Solo developer burnout | Delay | Demoable MVP by week 6; modules independently cut-able |

---

## 17. Timeline (about 12 weeks, solo)

> **Superseded 2026-12-04.** Weeks 1 to 10 were built as planned. Weeks 11 and 12 were written for a college capstone and no longer apply; the remaining work is the four phases in `CLAUDE.md` (Plan). The table below is kept as the original plan.

| Weeks | Focus | Output |
|---|---|---|
| 1-2 | Discover and Define | Assumption log, 10-venue research, this PRD, wireframes, decisions log |
| 3 | Schema | One migration with all tables, RLS helpers, triggers, exclusion constraint; template seed data; regions chosen |
| 4 | Core engine | `computeSlots`, booking API (customer and staff paths), error mapping, idempotency, concurrency test |
| 5 | Calendar UI | Hourly calendar with all slot states, customer booking flow |
| 6 | Email and recovery | Confirmation with `.ics`, manage link, cancel, recover endpoint, rate limits. **Demoable MVP by end of week 6** |
| 7 | Owner tools | Auth, setup wizard with templates, day view, staff quick-add, print day sheet, staff invites |
| 8 | QR and check-in | QR in email, public status page, staff scanner, no-show marking |
| 9 | Jobs and approval mode | Reminders, expire-pending, auto-complete, keep-alive, approval flow |
| 10 | Map and polish | Address plus directions link, Leaflet if time allows, UX and accessibility fixes |
| 11 | Validation | Usability tests, SUS, performance and concurrency tests, 10-venue tabulation |
| 12 | Delivery | Bug fixes, documentation, seed demo data, **recorded demo video**, final paper |

**Progress (2026-12-03):** weeks 1 to 7 are built and checked in the browser. Weeks 8, 9 and 10 are written, tested by script and deployed to Vercel, and still need a hand walkthrough in the browser. The Leaflet map is not built. Next is week 11 (validation).

---

## 18. Testing and Validation Plan

### 18.1 Test matrix

| Level | What to test |
|---|---|
| Unit (`computeSlots`) | Overnight window, midnight-spanning booking, split shifts, buffer after booking, lead time, max advance, blackout overlap, slot alignment, timezone boundaries |
| Integration (`scripts/lifecycle-test.mjs`, `npm run test:lifecycle`) | Booking → email logged → cancel → slot freed; staff path bypasses lead time but not overlap; idempotent replay returns the original; `23P01` → 409 with alternatives; rate limit returns 429; recover always returns 200; public endpoint returns only the allowed fields |
| Integration (`scripts/checkin-test.mjs`, `npm run test:checkin`) | Access (401, 403, 404, 422); check-in window (too early, inside, already started, ended); repeat and simultaneous scans; cancelled and pending refusals; public check-in page hides personal data and staff see it; QR image is a PNG; scanner page; no-show after the slot and refused before |
| Integration (`scripts/jobs-test.mjs`, `npm run test:jobs`) | Cron routes refuse a missing or wrong secret; reminders go only to confirmed bookings with an email that start inside the window, never twice; expire-pending cancels an overdue request as `expired` and leaves a fresh one; approval mode turns an online booking into a pending request with `request_received`; approve confirms with `request_approved` and a second approve is refused; decline releases with `request_declined` |
| Concurrency | 50 simultaneous bookings on one slot (exactly 1 succeeds); adjacent bookings inside the buffer (rejected). `scripts/concurrency-test.mjs`, run in `db` mode (straight at Postgres) and `api` mode (through `POST /api/bookings`) |
| End-to-end | Customer books and cancels; staff creates a phone booking; staff checks in with a QR (Playwright if feasible, otherwise a manual checklist) |
| Accessibility | Lighthouse, keyboard-only booking, grayscale check of the calendar |
| Usability | 5 to 8 classmates with timed tasks and SUS |

### 18.2 Verification log

| Check | Result | Stage |
|---|---|---|
| Unit tests (`npm test`) | 12 files, 115 tests passing | Weeks 3 to 7 |
| `npm run test:db` and `test:api` (50 simultaneous bookings, buffer) | Passed in both modes: 1 success, 49 conflicts, 0 errors | Week 4 (2026-11-27) |
| `npm run test:lifecycle` (book, email logged, cancel, slot freed, recover, cutoff) | 16 of 16 passed | Week 6 |
| `npm run test:staff` (staff booking without email, access control, cancel and audit) | 11 of 11 passed | Week 7a |
| `npm run test:owner` (create and edit venue, closures, staff invite, claim, revoke) | 30 of 32 on the first run. The 2 failures were an invalid phone number in the test data, not the app; the script is corrected | Week 7b |
| Manual browser checks by the author: booking flow, confirmation email with calendar file, manage link and cancel, dashboard, setup wizard and preview, closures, staff invite | Working | Weeks 5 to 7 (2026-12-01) |
| Timed usability tests, SUS, Lighthouse, load test | Not done yet | Week 11 |
| Live database check: schema matches the migrations, RLS on every table, four cron jobs succeeding, recent HTTP runs all 200 | Passed | 2026-12-13 |

---

## 19. Tailoring Guide (how Takda adapts without code changes)

| Business | Resources | Services | Key settings |
|---|---|---|---|
| Pickleball court | Court 1-3 | None (the customer chooses the length) | 60-min slots, evening peak, rain blackouts |
| Dental or vet clinic | Dentist or chair | Cleaning (30 min), extraction (60 min) | 10-min buffer, reminder emails; approval mode once it exists |
| Salon or barbershop | Stylists | Haircut, color, treatment | Variable durations, per-stylist hours |
| Function hall or resort | Hall or cottage | Half-day, overnight | Overnight window (`close_day_offset = 1`), long advance window, deposit later |
| Study room | Rooms | 1-2 hour blocks | Short lead time, no approval |

---

## 20. Open Questions

1. Which demo business will seed the data? Suggested: a pickleball court plus a salon to prove tailoring.
2. Will the demo include an overnight venue (a hall)? It exercises the overnight-window path.
3. Is approval mode required for the paper, or can it be the first thing cut after the map and reminders?
4. Will the demo be hosted publicly or shown locally?
5. How will the adviser expect validation evidence without stakeholder interviews?
6. Which SMS provider, if any, to demonstrate with trial credits?
7. When a business defines services, should a customer still be able to book a longer custom length? The public page offers a custom length only when the business has no services (the court template has none for this reason). Allowing both needs a per-business setting (a schema change). Staff always have a custom length in quick-add.

---

## 21. Appendix

### A. Glossary
- **Slot:** the smallest bookable unit of time (for example 60 minutes).
- **Resource:** the thing being booked (court, chair, room).
- **Service:** what the customer buys, with a fixed duration (haircut, 1-hour rental).
- **Buffer:** turnover time after a booking during which the resource cannot be booked.
- **RLS:** Row Level Security, Postgres rules that restrict which rows a user can see or change.
- **tstzrange:** a Postgres range of timestamps with time zone.

### B. Triage of the external review

| ID | Decision | Note |
|---|---|---|
| P1 Positioning | Adopted | Section 1.2; competitor cells marked unverified; the AI wedge was dropped with the AI feature |
| D1 Staff data model | Adopted | `business_members`, plus `staff_invites` so the invite flow knows which business |
| D2 Owner-created bookings | Adopted | O7, FR-12; email optional, so `customer_email` is nullable |
| D3 Overnight hours | Adopted | `close_day_offset` |
| D4 Buffers | Modified | Applied after the booking only, to avoid doubling the gap |
| D5 QR as PII token | Adopted | Section 12 |
| D6 Rate limiting | Modified | Postgres limiter first; Upstash left as an optional upgrade |
| D7 Cron limits | Modified | `pg_cron` and `pg_net`; keep-alive moved to an external GitHub Actions ping because an in-database job cannot wake a paused project |
| D8 Tenant key on log | Adopted | In the original `CREATE TABLE` |
| D9 Pending semantics | Adopted | Section 7.2.2 |
| D10 Recovery | Adopted | C7 |
| D11 Idempotency | Adopted | FR-11 |
| D12 Audit fields | Adopted | Cancellation, source, updated_at |
| D13 Per-resource slot length | Deferred | Listed under Later |
| D14 Spam control | Adopted (partial) | Honeypot, minimum submit time, rate limits, per-email cap; Turnstile deferred |
| D15 Retention | Adopted (partial) | Policy documented; automation may slip to v1.1 |
| M1 Print day sheet | Adopted | O8 |
| M2 `.ics` attachment | Adopted | FR-21 |
| M3 Auto-complete | Modified | v1; `confirmed` completes 24 h after the slot, so no-shows can be marked first |
| M4 Pending expiry | Adopted | v1, with approval mode |
| M5 Templates | Adopted | FR-4 |
| M6 Phone in day view | Adopted | O5 |
| M7 Source field | Adopted | `bookings.source` |
| S1 State machine | Adopted | Section 7.2.1 |
| S2 SQL availability | Deferred | Pure TypeScript function kept; SQL multirange approach is an optimization if the p95 target is missed |
| S3 API contracts | Adopted | Section 8.2.1 |
| S4 AI contract | Not applicable | AI removed |
| Reminder window | Corrected | A 10-minute window with a 15-minute job could miss bookings; the query now catches everything within `reminder_minutes` and relies on `reminder_sent_at` |

---

## 22. Decisions Log

| Date | Decision | Reason |
|---|---|---|
| 2026-11-23 | Chose the idea: configurable booking platform | Covers calendar logic, notifications, QR and maps; adaptable to any local business |
| 2026-11-23 | Named the project **Takda** | Short, local, not tied to one industry |
| 2026-11-23 | Removed AI integration (v0.2) | Not essential to the core problem; lowers delivery risk |
| 2026-11-23 | Added `business_members` and `staff_invites` | The staff role was unimplementable without them |
| 2026-11-23 | Added staff-created bookings | Phone and walk-in bookings must reach the calendar or it drifts from reality |
| 2026-11-23 | Buffer applied after the booking only | Prevents a doubled turnover gap |
| 2026-11-23 | Postgres rate limiter before Upstash | One fewer service for a solo developer |
| 2026-11-23 | Cut order: map, reminders, approval mode | Lowest value first; MVP protected |
| 2026-11-23 | Kept availability in TypeScript | Easier to unit-test; SQL multirange remains an option |
| 2026-11-26 | Next.js 16 with Cache Components off; middleware is `proxy.ts` | Availability must always be live; the stricter caching rules add friction without benefit |
| 2026-11-26 | Added explicit table grants (9.5) and revoked TRUNCATE, TRIGGER, REFERENCES from public roles | Supabase does not auto-grant to API roles for SQL-created tables; the service role got `42501` until grants were added |
| 2026-11-26 | Public reads go through server routes (service role); `anon` has no direct access to `businesses`, `blackout_dates` or `bookings` | Avoids exposing columns such as `contact_email`; deviates from the original matrix row for `businesses` |
| 2026-11-26 | Slot grid anchored to each window's opening time; touching windows merged | Supports venues opening at :30 and bookings across split-shift boundaries |
| 2026-11-26 | `computeSlots` emits in-hours slots only; UI paints gaps as closed | A full-day grid would mix incompatible grids for windows that open off the hour |
| 2026-11-26 | A slot just before a booking shows "turnover" when a buffer is set | Booking it would put its own buffer on top of the next booking |
| 2026-11-27 | Idempotent replay returns the booking without `manageUrl` | Only the token's hash is stored, so it cannot be re-issued |
| 2026-11-27 | Rate limiter fails open; dev-only `RATE_LIMIT_DISABLED` flag for the concurrency test | A database error should not become a self-inflicted booking block; the flag is ignored in production |
| 2026-11-27 | Minimum time-to-submit spam check deferred to the booking form | Needs a signed timestamp issued by the page |
| 2026-11-27 | Vitest installed together with `@types/node@24` | The generated `@types/node@20` conflicted with Vitest's peer dependency |
| 2026-11-27 | Public venue page lives at `/v/[slug]`; light theme only for now | Avoids clashing with future top-level routes (`/login`, `/dashboard`); slot colors were chosen and checked for light backgrounds only |
| 2026-11-27 | Minimum time-to-submit enforced with a signed token from `GET /api/booking-form-token`; `TOO_FAST` is an honest 422, not a fake success | A real person with autofill could submit in under 3 seconds; a silent fake success would lose their booking. The client waits 3.2 s so it never triggers |
| 2026-11-27 | The 201 response's `manageUrl` is not shown on screen; the success panel shows the booking code only | The manage token is emailed only (8.3). Until the email step exists in week 6, the token is not retrievable |
| 2026-11-27 | Calendar paints closed hours from the gaps between emitted slots, not from `open` | Same result for the grid, and keeps the layout code pure and testable; `open` stays in the response for other consumers |
| 2026-11-27 | Availability refetches every 60 s while the tab is visible | Another customer's booking shows up without a reload; stays well under the `public:ip` limit |
| 2026-11-27 | Added `INVALID_INPUT`, `INVALID_BODY`, `INTERNAL`; added `open` to the availability response; alternatives may carry `resourceId` and `resourceName` | The original contract had no code for malformed input; the calendar needs the open intervals to paint closed hours |
| 2026-11-29 | The Tailwind Turbopack loader is registered in `next.config.ts` | It was installed but never wired, so no utility class was generated. The `Unknown at rule: @theme` warning is the symptom |
| 2026-11-29 | The manage token travels in the URL fragment, not the query string | A fragment is never sent to the server, so the token stays out of logs; the manage page reads it in the browser |
| 2026-11-29 | Recovery issues a new manage token per upcoming booking and emails the new links | Only the hash is stored, so the old token cannot be re-sent; replacing it also invalidates a leaked link |
| 2026-11-29 | Emails, cancellation notices and the recovery lookup run in `after()` | The response is not delayed by Brevo, and recovery timing does not reveal whether an address has bookings |
| 2026-11-29 | Public status response gains `timezone` | The manage page must show the venue's local time; a timezone is not personal data |
| 2026-11-29 | Pending (approval mode) bookings send no email yet | The `request_received` template belongs to the approval-mode step in week 9; approval mode is off by default |
| 2026-11-29 | The staff transition route is `/api/bookings/[code]/transition`, not `[id]` | Next requires one dynamic segment name per path level and the public and cancel routes already use `[code]`; the code is unique |
| 2026-11-29 | Dashboard auth is checked in a data access layer (`loadDashboard`) called by each page, with `proxy.ts` as an optimistic redirect only | Next's guidance: layouts do not re-run on navigation, so the real check must sit next to the data; RLS is the last line |
| 2026-11-29 | Dashboard reads use the session client (RLS applies); writes go through server routes after a membership check | Exercises the policy matrix on reads and keeps one audited path for changes |
| 2026-11-29 | Staff quick-add reuses `POST /api/bookings`, with a custom length always offered to staff even when services exist | One booking path for every channel (wedge 2); staff need flexibility the public flow does not give (open question 7) |
| 2026-11-29 | Print day sheet is `/dashboard/day?print=1`, omitting cancelled and declined bookings | A paper sheet is for who is expected; released slots would only clutter it |
| 2026-11-30 | Templates are TypeScript constants; the court template has no services | One place to edit, unit-tested for validity; with no services the customer chooses the length, which answers open question 7 for courts |
| 2026-11-30 | No template enables approval mode, and the wizard does not offer it | Approve and decline buttons and the request emails arrive in week 9; a pending booking now would be stuck |
| 2026-11-30 | The wizard previews the draft with `computeSlots` in the browser | Satisfies UX-5 without saving anything; the preview and the public calendar cannot disagree |
| 2026-11-30 | Removing a resource or service deactivates it instead of deleting it | Past bookings reference them; public reads already show active rows only |
| 2026-11-30 | New opening hours are inserted before the old rows are deleted | A failure mid-save never leaves a venue with no hours |
| 2026-11-30 | The venue web address (`slug`) cannot be edited after creation | Shared links and QR posters keep working |
| 2026-11-30 | Staff invites are emailed by Takda (Brevo) and membership is created when the invitee next loads the dashboard | Supabase's default mailer is heavily limited on the free plan; claiming at load time means a typo gives nobody access |
| 2026-11-30 | The emailed invite link opens a confirm page with a button before using the token | Mail scanners open links and would consume a one-time token |
| 2026-11-30 | Any signed-in user may create a venue; public sign-ups must stay disabled in Supabase | There is no sign-up page, so accounts are created by an admin or by invite; leaving sign-ups on would let anyone create venues |
| 2026-11-30 | Only owners see Settings, Closures and Staff; every matching API route checks the owner role | Matches the permission table in 4.1 |
| 2026-12-01 | Palette tokens live in `globals.css` as Tailwind theme colors; page background is paper; marigold is an accent only and never text on light | Contrast checks in Site Needs 2.2: marigold as text on paper is 1.75:1 |
| 2026-12-01 | Outline buttons and form fields use `border-input` (`#64748B`, 4.76:1) instead of slate-400; the Blocked slot swatches keep slate-400 | Meets the 3:1 non-text contrast rule; slot colors stay as verified |
| 2026-12-01 | Dashboard shell is a server `Shell` that loads the data Add booking needs, plus a client `ShellFrame` for the sidebar, phone pill and menu sheet; Add booking works from any dashboard page | One booking path for every channel, without a second quick-add copy per page |
| 2026-12-01 | The venue switcher is always shown to owners (so "New venue" is reachable); staff with one venue see the venue name only | Site Needs hides it with one venue, which would strand an owner with no way to add a second |
| 2026-12-01 | The settings save bar is sticky inside the content column instead of fixed across the viewport | A fixed full-width bar would sit under the sidebar |
| 2026-12-01 | Forgot password is server-generated: `generateLink` (recovery) plus Takda's own email channel, template `password_reset`, same confirm-button page as invites | Supabase's default mailer is heavily limited; mail scanners must not consume the one-time token |
| 2026-12-01 | Password-reset emails are not written to `notification_log`; unknown addresses get the same response and no email | `notification_log` is per venue and a reset belongs to no venue; no account enumeration |
| 2026-12-01 | Landing page call to action opens an email to `NEXT_PUBLIC_CONTACT_EMAIL` (falls back to `/login`); "See a live demo" appears only when `NEXT_PUBLIC_DEMO_SLUG` is set | Owner registration is still an open question (Site Needs 9.2) and the demo venue is not chosen |
| 2026-12-01 | Creating a venue needs an account that already owns a venue or has `can_create_venue: true` in app_metadata; the check runs in `POST /api/dashboard/venues` from service-role data and again when rendering links and `/dashboard/new` | Self-serve registration is for customers, so "signed in" can no longer mean "may create a venue". app_metadata is writable only with the service role |
| 2026-12-01 | Dropped the `businesses_create` policy and revoked INSERT on `businesses` from `authenticated` | The policy let any signed-in user insert a venue straight through the Data API, bypassing the server check. Venue creation already uses the service role |
| 2026-12-01 | Owner gets approved with `npm run grant-owner -- email` (a service-role script), not a UI | No request-access flow exists yet (Site Needs 9.2); one command is enough for a solo demo |
| 2026-12-01 | Payment details are columns on `businesses` (`payment_methods` jsonb up to 5 entries, `payment_notes` up to 500 characters), not a new table | One small owner-edited record per venue; no new grants needed. Staff can read it through RLS to verify payments; anon has no access and public routes select named columns |
| 2026-12-01 | Payment methods: GCash, Maya, bank transfer (with bank name) and other; the payment window is not a setting yet | Answers open question 4 only for what is stored; the 30-minute window and bank-transfer timing are decided with the request flow |
| 2026-12-02 | Parked the reservation request flow (customer accounts, payments, proof upload); the redesign stops after step 4 and the plan resumes at week 8 | Scope creep: the flow is larger than any single planned week and is not needed for the MVP or the capstone demo. The design is kept in docs/Takda_Requests_Design.md |
| 2026-12-02 | The QR image route does no database lookup and has no rate limit; it only validates the code format | The image encodes a URL and reveals nothing about any booking; a lookup would turn it into a way to test which codes exist |
| 2026-12-02 | The email embeds the QR as a remote image from `NEXT_PUBLIC_BASE_URL` and prints the code beside it; no QR block when the base URL is unset | Brevo's free plan has no inline images and data URIs are blocked by common mail clients; the printed code covers blocked images |
| 2026-12-02 | Check-in refusals are `409 INVALID_TRANSITION` with a `reason` field, not new error codes | The contract already has the code; the scanner needs the reason to show a specific warning, and the booking summary comes back with it |
| 2026-12-02 | The scanner is a dashboard page (`/dashboard/checkin`) with a typed-code fallback, and Check in is also a button in the day list | A camera can be denied or unavailable (it needs https), a QR can be damaged, and a customer's phone can be dead. All paths use the one `POST /api/checkin` |
| 2026-12-02 | The login page accepts `next` for `/dashboard` and `/checkin/` paths only | A staff member who scans a QR while signed out returns to that booking after signing in; anything else is ignored to avoid open redirects |
| 2026-12-02 | Approval mode is a venue rule (`requireApproval`, `pendingHoldHours`) in the settings page and wizard; no template turns it on; older payloads without the fields get the defaults | The columns already existed; the wizard now offers the switch because Approve, Decline and the request emails exist. Defaults keep older callers and scripts working |
| 2026-12-02 | In the day list a pending request is answered with Approve or Decline; Cancel is only for confirmed bookings | Decline is the right word and email for a request; pending requests are grouped at the top of the day view, and requests on other days appear as links, because the separate requests page is parked |
| 2026-12-02 | `request_received` carries the manage link; `request_approved` and `reminder` do not | Only the token's hash is stored, so a later email cannot re-issue it. Approval keeps the token, so the link in the first email still works |
| 2026-12-02 | A reminder is claimed before it is sent and released if the email is not accepted | Two overlapping runs cannot both send, and a failed send is retried by the next run instead of being lost |
| 2026-12-02 | Expiry is a 15-minute sweep, with no lazy check at booking time | A pending hold defaults to 4 hours, so a hold outliving its expiry by up to 15 minutes does not matter here. The payment flow, if it is ever built, needs the lazy check (docs/Takda_Requests_Design.md) |
| 2026-12-02 | The SQL jobs are functions in a migration; the pg_cron schedules are an example file run by hand | The schedules need the deployed address and the cron secret, which must not be committed; the functions must not be callable through the Data API, so execute is revoked from `anon` and `authenticated` |
| 2026-12-02 | Keep-alive is a daily GitHub Actions ping to `/api/health` | A job inside the database cannot wake a paused project (review item D7) |
| 2026-12-03 | The Leaflet map (FR-24) is not built; the baseline address and directions link from week 7 stays | It is first in the cut order, needs a coordinates field and a map picker in settings, and the directions link already answers "where is it". It can still be added in week 11 or 12 if time is left |
| 2026-12-03 | A global skip link, an `id="main"` on every page's main landmark, and a base-layer focus ring and reduced-motion rule in `globals.css` | Keyboard users skip the header and sidebar; the focus ring is in the base layer so every component's own focus style still wins; accessibility target is Lighthouse 90 or higher and a keyboard-only booking |
| 2026-12-03 | Interactive controls that were 40 px tall are 44 px | Site Needs section 7 sets 44 px for touch targets; the day-list actions are the most used on a phone |
| 2026-12-03 | Accessibility evidence is collected with `docs/Accessibility_Checklist.md` on the deployed site | Lighthouse, a keyboard-only run and a grayscale check cannot be done from the development tools here, and the results are what the paper needs |
| 2026-12-03 | Removed `supabase/cron.example.sql` from the repository | The four jobs are scheduled and verified in the database, and the script held only placeholders; it stays available in git history (commit 6a4100f) if the address or secret changes |
| 2026-12-04 | Takda is a personal project and the college capstone is over; weeks 11 and 12 are replaced by four phases (prove it by hand, make it safe for real customers, pilot with one real venue, build only what the pilot asks for) | There is no adviser, paper or class to test with. The remaining risk is real-world use, so the plan checks the live site by hand, settles hosting terms, email deliverability, retention and backups, and then tries one real venue. The old paper-only items (SUS, the 10-venue research, load test, demo video) are dropped; an owner conversation replaces the research now that it is possible |
| 2026-12-04 | Retention automation, previously v1.1, moves into Phase 2 (before any real customer data) | The PRD allowed it to slip only while the data was test data. Real customers' names, emails and phones make the 12-month and 90-day rules a prerequisite |
| 2026-12-04 | CLAUDE.md is the handoff between sessions; it carries the delivery conventions, deployment facts, status, known gaps and the plan | It lives in the repository with the code, so it cannot drift away from it the way a chat summary would |
