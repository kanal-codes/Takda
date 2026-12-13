# Takda: working notes for Claude

Takda is a configurable time-slot reservation platform (courts, clinics, salons, halls) with QR check-in and swappable email/SMS notifications, for small private venues around Makilala and Kidapawan, Cotabato. **It is a solo personal project** (it began as a college capstone, but the capstone is over: no adviser, no paper, no classmates to test with). The person working on it wants to be called "Arendiem 3".

**Read first:** this file, then `docs/Takda_PRD.md` (v0.17; requirements, API contracts, decisions log). The PRD wins if they disagree; update it, don't fork it. Its capstone framing (paper, SUS with classmates, the 10-venue research, the week 11 and 12 timeline) is superseded by the plan in this file.

## Stack
- Next.js 16 (App Router, TypeScript, Tailwind, `src/` layout, import alias `@/*`), npm, Node 24
- Supabase (Postgres, Auth, RLS). Project ref: `fzcmqbqwsqqomtyxirev`
- Vitest 5 for tests. Brevo (email), `qrcode` and `html5-qrcode` (check-in). Leaflet is not used
- Hosting: Vercel (https://takda-mu.vercel.app). GitHub Actions only for the keep-alive ping
- Next 16 specifics: middleware is `src/proxy.ts`; Cache Components are OFF (`next.config.ts`); route handlers are plain `GET`/`POST`

## Environment and delivery
- Windows, PowerShell in the VS Code terminal. Project root `C:\Users\twili\Documents\Takda`
- Zips are saved to `C:\Users\twili\Desktop\Takda files\files`
- **Deliver code as a zip whose top-level folder is `Takda/` with files already at their project paths**, so it extracts straight over the project. **Every time a new zip is delivered, show the extract command:**
  `Expand-Archive -Path "C:\Users\twili\Desktop\Takda files\files\<name>.zip" -DestinationPath "C:\Users\twili\Documents" -Force`
- **Never put `package.json` or `package-lock.json` in a zip** unless a dependency really changed (once it would have removed installed packages). Give `npm install ...` or `npm pkg set ...` commands instead. Check peer dependencies before adding packages; never use `--force`
- With each delivery also give the git lines (`git add -A`, a plain commit message, `git push origin main`). Do not end a sentence with a command: a stray full stop turned `main` into `main.` once
- The code is usually written where there is no `node_modules` and no network, so it is only syntax-checked there. The person runs `npm test`, `npm run build` and the script tests and reports the output; ask for it rather than assuming it works
- Git: repo `kanal-codes/Takda`, branch `main`, repo-local identity "Kanal" (global identity is a different account). If a push returns 403, clear the cached `git:https://github.com` entry with `cmdkey /delete` and sign in as the right account
- Never ask the user to paste keys into chat. `.env.local` is gitignored; `.env.example` is committed
- Ask at most one question at a time. The person has said scope creep is a problem: do not start parked or backlog work unless asked

## Commands
- `npm run dev` runs the app (http://localhost:3000); `/api/health` should return `{"ok":true}`
- `npm test` runs Vitest (15 files, 130 tests passing before weeks 9 and 10; run it for the current count). `npm run build` must stay clean
- `npm run test:db` and `npm run test:api` run the integrity tests (50 simultaneous bookings, buffer rules). API mode needs `RATE_LIMIT_DISABLED=true` in `.env.local` (this also skips the form-token check) and the dev server running; remove the flag afterwards
- `npm run test:lifecycle`, `test:staff`, `test:owner`, `test:checkin`, `test:jobs`: integration tests that need the dev server (`test:jobs` also needs `CRON_SECRET`; `test:owner` sends one Brevo email to a takda.test address; `test:lifecycle` has the same requirements as API mode). All passed when last run
- `npm run grant-owner -- email` lets an existing account create venues (`--revoke` takes it away). Needed for a new owner's first venue; staff and customers never get it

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
- `scripts/`: `concurrency-test.mjs`, `lifecycle-test.mjs`, `owner-test.mjs`, `staff-test.mjs`, `checkin-test.mjs`, `jobs-test.mjs`, `grant-owner.mjs`
- `docs/`: `Takda_PRD.md` (requirements and decisions log), `Takda_Site_Needs.md` (the redesign spec, steps 1 to 4 done), `Takda_Requests_Design.md` (PARKED proposal), `Accessibility_Checklist.md` and `Walkthrough_Checklist.md` (hands-on checks on the live site)

## Rules that matter
- The service-role client (`createAdminClient`) bypasses RLS: use it only in server routes, after validating input. Never expose it or prefix its key with `NEXT_PUBLIC_`
- Bookings are inserted only by server routes. The exclusion constraint (on `held`) is the real double-booking guard; `23P01` must map to `409 SLOT_TAKEN`, never a 500
- RLS and table grants are both required. **Every new table needs its grants in the same migration** (see PRD 9.5)
- Time-zone and slot logic stays in `src/lib/availability/` and stays pure and unit-tested. Booking buffer applies after a booking only
- Customers have no accounts: authority is the booking `code` (low risk) and the emailed `manage_token` (stored only as a SHA-256 hash). Public endpoints never return personal data
- Schema changes: write the migration file in the repo AND apply it (Supabase MCP or SQL editor) so the two never drift
- Parked, do not build unless asked: reservation requests with customer accounts, payment window and proof upload (`docs/Takda_Requests_Design.md`), the Leaflet map

## Env
`.env.local` and Vercel need: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `FORM_TOKEN_SECRET` (without it the booking form returns a 500), `NEXT_PUBLIC_BASE_URL` (the public address; puts the right links and the QR in emails), `CRON_SECRET` (16+ characters, the same value the pg_cron jobs send), `BREVO_API_KEY`, `EMAIL_FROM` (a sender verified in Brevo) and `EMAIL_FROM_NAME`. Without the email variables emails are logged as failed and bookings still succeed. Optional: `NEXT_PUBLIC_CONTACT_EMAIL` (landing page button and footer), `NEXT_PUBLIC_DEMO_SLUG` (the "See a live demo" link). `NEXT_PUBLIC_` values are baked in at build time: redeploy after changing them. Never set `RATE_LIMIT_DISABLED` on Vercel.

## Deployment
- Vercel project serves https://takda-mu.vercel.app from `main`. Supabase Auth: Site URL and Redirect URLs point at it; public sign-ups stay OFF
- Four pg_cron jobs live in the database (`cron.job`): reminders and expire-pending (HTTP to the app with the `x-cron-secret` header, every 15 minutes), auto-complete (every 15 minutes) and the rate-limit sweep (hourly). Verified running on 2026-12-03. Check with `select * from net._http_response order by created desc limit 10` and `cron.job_run_details`. If the address or `CRON_SECRET` changes, reschedule the two web jobs with `cron.unschedule` then `cron.schedule` (the original script: `git show 6a4100f:supabase/cron.example.sql`)
- GitHub Actions `keep-alive.yml` pings `/api/health` daily using the `APP_URL` repository secret

## Status (2026-12-04)
Built, in line with the PRD: everything in the MVP list (PRD 5.1) plus QR check-in (QR image and email block, public `/checkin/[code]`, staff scanner, check-in and no-show), approval mode with Approve and Decline and the request emails, reminders, expire-pending, auto-complete, keep-alive, the address and directions link, and the site redesign steps 1 to 4 (palette, shared header, dashboard shell with sidebar and phone pill, landing page, sign-in, forgot password, owner-only venue creation, owner Payment details). Week 10 polish (skip link, landmarks, 44 px controls, focus and reduced-motion rules) is delivered as `takda-week10-polish.zip`; if `git status` shows nothing for it, it still needs extracting, building and pushing. PRD 18.1 has the verification log.

What has been verified: unit tests, the integration scripts, the build, the deployment health check, and the cron jobs returning 200. What has NOT been done by hand in a browser: the customer flow on the live site end to end, the QR scanner on a phone, the approval flow, the dashboard shell on a phone, Lighthouse and keyboard checks. That is Phase 1 below.

Migrations applied: all of them, including `20261201000000_owner_gate_and_payment_details.sql` and `20261202000000_scheduled_job_functions.sql`. Supabase's migration history lists only the two grant migrations (the others were run in the SQL editor), so do not run `supabase db push` without repairing the history first. The demo venues are already seeded (checked 2026-12-13).

Supabase security advisors (2026-12-13) show warnings only: three functions without a fixed `search_path`, `btree_gist` in `public`, `SECURITY DEFINER` helpers callable by API roles, leaked-password protection off. Worth a cleanup migration in Phase 2.

Known gaps: resources and services removed in Settings cannot be restored from the UI; a resource override with no windows cannot mean "closed all week" (no rows falls back to venue hours); rate limits and the minimum-submit time have only been exercised by scripts, not a load test; a reminder or approval email has no manage link (only the first email has it); the QR in an email only shows when `NEXT_PUBLIC_BASE_URL` is a public address; pending requests on other days show only as links on the day view; payment details are stored but shown to nobody (the payment flow is parked); an expired pending request can hold a slot up to 15 minutes past its expiry; the pg_cron job definitions contain the cron secret (visible to database admins); the retention periods stated on `/privacy` are not automated, and that page still calls Takda a student project; adding a closure, changing hours or removing a resource leaves upcoming bookings confirmed and tells nobody; venues cannot change their timezone; `contact_email`, `lat` and `lng` are unused columns.

## Plan (replanned 2026-12-04 for a personal project)
Dropped from the old plan: the paper, adviser review, SUS with classmates, the 10-venue secondary research, a load test, and the recorded demo video (optional later, as a short screen recording for showing owners). Kept as cheap quality gates: Lighthouse, the keyboard and grayscale checks, the concurrency test on the live site.

**Phase 1: prove it works by hand (next).** Extract, build and push the week 10 zip. The demo venues are already on the live database; set `NEXT_PUBLIC_DEMO_SLUG` and `NEXT_PUBLIC_CONTACT_EMAIL` in Vercel and redeploy. Work through `docs/Walkthrough_Checklist.md` on the live site (laptop and phone), then `docs/Accessibility_Checklist.md`. Fix what breaks. Done when every box is ticked or has a logged bug.

**Phase 2: safe to put real customers on it.** Decide hosting: Vercel Hobby is for non-commercial use (verify the current terms), and a real business taking bookings is arguably commercial, so choose before the pilot between Vercel Pro, another host, or keeping the pilot clearly non-commercial. Check Brevo (daily cap, mandatory footer, a verified sender, and that mail lands in the inbox rather than spam at Gmail and Yahoo). Automate retention as pg_cron SQL (anonymize bookings 12 months after, purge `notification_log` after 90 days) and check the privacy notice says what the app does (RA 10173; a deletion-request runbook). Pick a backup routine (the free Supabase plan has no point-in-time recovery).

**Phase 3: pilot with one real venue.** Choose one venue near Makilala or Kidapawan. Talk to the owner for half an hour about how bookings work today, set up their real hours and rules with the wizard, give the front desk a short walkthrough of phone booking and the scanner, print a QR poster, and run two weeks. Decide success before starting (for example: no double bookings, a set number of online bookings, the owner says they would keep it). Keep a simple log of bookings by source, failed emails and questions.

**Phase 4: build only what the pilot asks for, one item at a time.** Likely candidates, in rough order of value: SMS adapter (many customers may have no email; PRD A9), reservation requests with payments (parked design), owner "request access" instead of `grant-owner`, the Leaflet map, per-resource slot length, recurring bookings, reports and exports, customer accounts. Nothing here starts without the owner of the project asking for it.
