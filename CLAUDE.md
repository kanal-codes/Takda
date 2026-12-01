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
- `src/app/api/dashboard/`: `venues`, `venues/[slug]`, `blackouts`, `staff`. All owner-checked. `src/app/auth/`: `confirm`, `verify`, `set-password` for staff invites
- `src/app/dashboard/`: `day`, `new` (wizard), `settings`, `blackouts`, `staff`. Owner-only pages render an Owners only notice for staff
- `src/app/login/`, `src/app/dashboard/day/` (list, quick-add, `?print=1` day sheet), `src/components/dashboard/`
- `src/app/manage/[code]/`: customer manage page. The token is read from the URL fragment (`#token=...`) so it never reaches server logs
- `src/app/v/[slug]/`: public venue page (server component, renders per request with `connection()`). `src/app/privacy/`: static privacy notice
- `supabase/seed/demo_venues.sql`: two demo venues (court and salon) for trying the UI; run in the SQL editor
- `supabase/migrations/`: timestamp-named, append-only SQL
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

## Status (2026-12-01)
Weeks 1 to 7 are built and working in the browser: Supabase schema, grants and RLS; availability engine; booking API (customer and staff paths, idempotency, alternatives, rate limits, honeypot, form token); public venue page `/v/[slug]` with calendar and booking dialog; Brevo confirmation email with `.ics` and manage link; manage, cancel and recover; sign-in and the dashboard (day view, quick-add, print day sheet, staff cancel); setup wizard with six templates and a live preview; settings; closures; staff invites and revocation. See PRD 18.1 for the verification log.

Test status: `npm test` 12 files, 115 tests. `test:db`, `test:api`, `test:lifecycle` and `test:staff` pass. `test:owner` was 30 of 32 on its first run; the 2 failures were a bad phone number inside the test (fixed), not the app.

Supabase setting to keep: public sign-ups OFF (Authentication > Sign In / Providers > "Allow new users to sign up"). Any signed-in user can create a venue, so open sign-ups would let strangers in.

Next (week 8): QR code in the confirmation email (`/api/bookings/[code]/qr.png`), `/checkin/[code]` public status page, staff scanner page with `html5-qrcode`, check-in, and a no-show button. Then week 9: scheduled jobs (reminders, expire pending, auto-complete, keep-alive) and approval mode, at which point the templates and wizard must offer the approval switch. Week 10: map and polish. Week 11: usability tests, SUS, Lighthouse, load test. Week 12: delivery and demo video.

Known gaps: pending (approval mode) bookings send no email and there are no approve or decline buttons (the endpoint supports them; week 9); no no-show button yet; resources and services removed in Settings cannot be restored from the UI; a resource override with no windows cannot mean "closed all week" (no rows falls back to venue hours); the minimum-submit-time and rate limits have only been exercised by scripts, not a load test.
