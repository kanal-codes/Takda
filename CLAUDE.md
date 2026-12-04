# Takda: working notes for Claude

Takda is a configurable time-slot reservation platform (courts, clinics, salons, halls) with QR check-in and swappable email/SMS notifications. It is a solo college capstone for small private venues in Makilala and Kidapawan, Cotabato.

**Source of truth for requirements: `docs/Takda_PRD.md` (v0.9).** This file holds conventions and status only. If they disagree, the PRD wins; update the PRD, don't fork it.

## Stack
- Next.js 16 (App Router, TypeScript, Tailwind, `src/` layout, import alias `@/*`), npm, Node 24
- Supabase (Postgres, Auth, RLS). Project ref: `fzcmqbqwsqqomtyxirev`
- Vitest 5 for tests. Brevo (email), Leaflet and QR libraries come later
- Next 16 specifics: middleware is `src/proxy.ts`; Cache Components are OFF (`next.config.ts`); route handlers are plain `GET`/`POST`

## Environment and delivery
- Windows, PowerShell in the VS Code terminal. Project root `C:\Users\twili\Documents\Takda`
- Zips are saved to `C:\Users\twili\Desktop\Takda files\files`
- **Deliver code as a zip whose top-level folder is `Takda/` with files already at their project paths**, so it extracts straight over the project. Give the extract command:
  `Expand-Archive -Path "C:\Users\twili\Desktop\Takda files\files\<name>.zip" -DestinationPath "C:\Users\twili\Documents" -Force`
- Git: repo `kanal-codes/Takda`, branch `main`, repo-local identity "Kanal" (global identity is a different account). If a push returns 403, clear the cached `git:https://github.com` entry with `cmdkey /delete` and sign in as the right account
- Never ask the user to paste keys into chat. `.env.local` is gitignored; `.env.example` is committed

## Commands
- `npm run dev` runs the app (http://localhost:3000); `/api/health` should return `{"ok":true}`
- `npm test` runs Vitest (currently 12 files, 115 tests, all passing)
- `npm run test:db` and `npm run test:api` run the integrity tests (50 simultaneous bookings, buffer rules). API mode needs `RATE_LIMIT_DISABLED=true` in `.env.local` (this also skips the form-token check) and the dev server running; remove the flag afterwards
- `npm run grant-owner -- email` lets an existing account create venues (`--revoke` takes it away). Needed for a new owner's first venue; staff and customers never get it
- `npm run test:jobs` runs the week 9 test (cron secret checks, reminders, expire-pending, approval mode approve and decline). Needs the dev server and `CRON_SECRET` in `.env.local`
- `npm run test:checkin` runs the QR check-in test (access, window rules, repeat and simultaneous scans, public page privacy, QR image, no-show). Needs only the dev server
- `npm run test:owner` runs the owner-tools test (create and edit a venue, closures, staff invite, claim and revoke). Needs the dev server; sends one Brevo email to a takda.test address
- `npm run test:staff` runs the staff-path test (staff booking without email or token, access control, cancel and audit). Needs only the dev server
- `npm run test:lifecycle` runs the booking lifecycle test (book, email logged, cancel, slot freed, recover, cutoff). Same requirements as API mode
- Check peer dependencies before adding packages (Vitest needed `@types/node@24`); never use `--force`

## Layout
- `src/lib/availability/`: pure logic, no I/O. `computeSlots`, `validateBookingRange`, timezone helpers (`tz.ts`, Intl only), `getOpenIntervals`
- `src/lib/booking/`: server-side booking code. `createBooking.ts` (orchestrator), `schedule.ts` (DB loading), `alternatives.ts`, `input.ts` (validation), `rateLimit.ts`, `codes.ts`, `range.ts`, `session.ts`
- `src/lib/supabase/`: `client.ts` (browser), `server.ts` (session-aware), `admin.ts` (service role)
- `src/lib/calendar/`: pure UI logic, no React. `week.ts` (day columns, closed gaps), `selection.ts` (tap rules for fixed and flexible lengths), `format.ts` (12-hour times in the business timezone)
- `src/components/venue/`: client components for the public booking flow (`BookingFlow`, `Calendar`, `BookingDialog`, `useAvailability`)
- `src/lib/notify/`: `types.ts` (`NotificationChannel`), `emailChannel.ts` (Brevo), `templates.ts`, `ics.ts`, `notify.ts` (logs every attempt, never throws), `bookingMail.ts`. Emails are sent with `after()` so they never delay or fail a booking
- `src/lib/booking/`: also `manageBooking.ts` (public status, cancel) and `recoverBookings.ts`
- `src/app/api/`: `bookings` (incl. `[code]/public`, `[code]/cancel`, `recover`), `availability`, `booking-form-token`, `health`
- `src/lib/dashboard/context.ts`: `loadDashboard()`, the auth and membership check every dashboard page calls (never rely on layouts or `proxy.ts` alone). `?b=<slug>` picks the venue
- `src/lib/booking/stateMachine.ts` (pure staff transitions) and `transitionBooking.ts` (`POST /api/bookings/[code]/transition`)
- `src/lib/venue/`: `config.ts` (types and `validateVenueConfig`, shared by form and server), `templates.ts`, `preview.ts`, `blackout.ts`, `save.ts` (create, update, load). `src/lib/staff/invites.ts` (invite, claim, revoke), `src/lib/dashboard/api.ts` (`requireOwner` for API routes)
- `src/lib/jobs/` (pure rules, `reminders.ts`, `expirePending.ts`, `cronAuth.ts`), routes in `src/app/api/cron/`, the pg_cron schedules (created by hand in the Supabase SQL editor; they live in the database as `cron.job`, and the script that made them is in git history), `.github/workflows/keep-alive.yml`. Approval mode: `createBooking.ts` makes `pending` requests, the transition route approves or declines and emails, `RowActions.tsx` has Approve and Decline
- `src/lib/booking/checkIn.ts` (`POST /api/checkin`, public view), `checkInCode.ts` (pure: normalize and extract codes), `stateMachine.ts` also holds `checkInCheck` (window rules). `src/app/api/bookings/[code]/qr.png` (QR image), `src/app/checkin/[code]` (public status page), `src/app/dashboard/checkin` (staff scanner, `Scanner.tsx` uses `html5-qrcode`)
- `src/app/api/dashboard/`: `venues` (create is gated by `src/lib/dashboard/venueAccess.ts`), `venues/[slug]`, `venues/[slug]/payment`, `blackouts`, `staff`. All owner-checked. `src/app/auth/`: `confirm`, `verify`, `set-password` for staff invites
- `src/app/dashboard/`: `day`, `new` (wizard), `settings`, `blackouts`, `staff`, `payment-details`. Owner-only pages render an Owners only notice for staff
- `src/app/login/`, `src/app/dashboard/day/` (list, quick-add, `?print=1` day sheet), `src/components/dashboard/`
- `src/app/manage/[code]/`: customer manage page. The token is read from the URL fragment (`#token=...`) so it never reaches server logs
- `src/app/v/[slug]/`: public venue page (server component, renders per request with `connection()`). `src/app/privacy/`: static privacy notice
- `supabase/seed/demo_venues.sql`: two demo venues (court and salon) for trying the UI; run in the SQL editor
- `supabase/migrations/`: timestamp-named, append-only SQL. `20261201000000_owner_gate_and_payment_details.sql` must be applied: it removes the direct-insert path for venues and adds `payment_methods` and `payment_notes` to `businesses`
- `scripts/concurrency-test.mjs`, `scripts/lifecycle-test.mjs`

## Rules that matter
- The service-role client (`createAdminClient`) bypasses RLS: use it only in server routes, after validating input. Never expose it or prefix its key with `NEXT_PUBLIC_`
- Bookings are inserted only by server routes. The exclusion constraint (on `held`) is the real double-booking guard; `23P01` must map to `409 SLOT_TAKEN`, never a 500
- RLS and table grants are both required. **Every new table needs its grants in the same migration** (see PRD 9.5)
- Time-zone and slot logic stays in `src/lib/availability/` and stays pure and unit-tested. Booking buffer applies after a booking only
- Customers have no accounts: authority is the booking `code` (low risk) and the emailed `manage_token` (stored only as a SHA-256 hash). Public endpoints never return personal data
- Schema changes: write the migration file in the repo AND apply it (Supabase MCP or SQL editor) so the two never drift
- Cut order if time slips: Leaflet map, then reminders, then approval mode. The MVP is never cut

## Env
`.env.local` needs `FORM_TOKEN_SECRET` (see `.env.example` for the generate command) in addition to the Supabase keys. Without it the booking form returns a 500. Email needs `BREVO_API_KEY` and `EMAIL_FROM` (a sender verified in Brevo); without them emails are logged as failed and bookings still succeed.

## Status (2026-12-02)
Weeks 1 to 7 are built and working in the browser: Supabase schema, grants and RLS; availability engine; booking API (customer and staff paths, idempotency, alternatives, rate limits, honeypot, form token); public venue page `/v/[slug]` with calendar and booking dialog; Brevo confirmation email with `.ics` and manage link; manage, cancel and recover; sign-in and the dashboard (day view, quick-add, print day sheet, staff cancel); setup wizard with six templates and a live preview; settings; closures; staff invites and revocation. See PRD 18.1 for the verification log.

Test status: `npm test` was 12 files, 115 tests before the redesign; it should now be 15 files (new: venueAccess, payment, sendPasswordReset) plus extra cases in notify. `test:db`, `test:api`, `test:lifecycle` and `test:staff` pass. `test:owner` was 30 of 32 on its first run; the 2 failures were a bad phone number inside the test (fixed), not the app.

Supabase setting to keep: public sign-ups OFF (Authentication > Sign In / Providers > "Allow new users to sign up"). Creating a venue is limited to accounts that already own a venue or carry `can_create_venue` in app_metadata (grant it with `npm run grant-owner -- email@example.com`). Keep sign-ups off until self-serve registration (customers only) is built.

Side track done (not part of the 12-week plan): the site redesign, steps 1 to 4 of `docs/Takda_Site_Needs.md` (Ink & Marigold tokens, shared public header, dashboard shell with sidebar and phone pill, landing page, restyled sign-in, forgot password, owner-only venue creation, owner Payment details). Migration `20261201000000_owner_gate_and_payment_details.sql` must be applied. The reservation request flow (customer accounts, payment window, proof upload) is PARKED: its design is in `docs/Takda_Requests_Design.md`, nothing from it is built, and it must not be started without the owner of the project asking. The plan resumes at week 8.

Week 8 (QR check-in) is written but has not been run against Supabase yet: install `qrcode`, `html5-qrcode` and `@types/qrcode`, run `npm test`, `npm run build`, `npm run test:checkin`, then try the scanner in the browser (localhost on the laptop, or the deployed https site on a phone; the camera does not work on a plain http LAN address). The confirmation email shows the QR only when `NEXT_PUBLIC_BASE_URL` is a public address.

Week 9 (approval mode, reminders, expire-pending, auto-complete, keep-alive) is written but has not been run yet: set `CRON_SECRET` in `.env.local` (and later in Vercel), apply migration `20261202000000_scheduled_job_functions.sql`, run `npm test`, `npm run build`, `npm run test:jobs`. The Vercel deployment is live at https://takda-mu.vercel.app and the four pg_cron jobs are scheduled and confirmed running (reminders and expire-pending return 200; check with `select * from net._http_response order by created desc limit 10` and `cron.job_run_details`). If the address or `CRON_SECRET` ever changes, the web jobs must be rescheduled with the new values (`cron.unschedule` then `cron.schedule`; the old script can be restored with `git show 6a4100f:supabase/cron.example.sql`). The `APP_URL` secret for the keep-alive workflow is set in GitHub.

Week 10 (map and polish) is written but not yet checked in a browser: the baseline address and directions link (already there) is now a 44 px named link; added a skip link, `id="main"` landmarks, 44 px controls, a base focus ring and reduced-motion rule, and wired the login error to its fields. The Leaflet map is NOT built (first in the cut order; it needs coordinates and a map picker) and must not be started unless asked. Use `docs/Accessibility_Checklist.md` on the deployed site to collect the Lighthouse, keyboard and grayscale evidence.

Next (week 11): usability tests with classmates (timed booking, staff booking and owner setup, then SUS), performance and concurrency runs against the deployed site, and the 10-venue secondary-research tabulation. Week 12: delivery and demo video.

Known gaps: pending (approval mode) bookings send no email and there are no approve or decline buttons (the endpoint supports them; week 9); no no-show button yet; resources and services removed in Settings cannot be restored from the UI; a resource override with no windows cannot mean "closed all week" (no rows falls back to venue hours); the minimum-submit-time and rate limits have only been exercised by scripts, not a load test.
