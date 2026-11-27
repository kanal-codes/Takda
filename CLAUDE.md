# Takda: working notes for Claude

Takda is a configurable time-slot reservation platform (courts, clinics, salons, halls) with QR check-in and swappable email/SMS notifications. It is a solo college capstone for small private venues in Makilala and Kidapawan, Cotabato.

**Source of truth for requirements: `docs/Takda_PRD.md` (v0.4).** This file holds conventions and status only. If they disagree, the PRD wins; update the PRD, don't fork it.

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
- `npm test` runs Vitest (currently 7 files, 57 tests, all passing)
- `npm run test:db` and `npm run test:api` run the integrity tests (50 simultaneous bookings, buffer rules). API mode needs `RATE_LIMIT_DISABLED=true` in `.env.local` and the dev server running; remove the flag afterwards
- Check peer dependencies before adding packages (Vitest needed `@types/node@24`); never use `--force`

## Layout
- `src/lib/availability/`: pure logic, no I/O. `computeSlots`, `validateBookingRange`, timezone helpers (`tz.ts`, Intl only), `getOpenIntervals`
- `src/lib/booking/`: server-side booking code. `createBooking.ts` (orchestrator), `schedule.ts` (DB loading), `alternatives.ts`, `input.ts` (validation), `rateLimit.ts`, `codes.ts`, `range.ts`, `session.ts`
- `src/lib/supabase/`: `client.ts` (browser), `server.ts` (session-aware), `admin.ts` (service role)
- `src/app/api/`: `bookings`, `availability`, `health`
- `supabase/migrations/`: timestamp-named, append-only SQL
- `scripts/concurrency-test.mjs`

## Rules that matter
- The service-role client (`createAdminClient`) bypasses RLS: use it only in server routes, after validating input. Never expose it or prefix its key with `NEXT_PUBLIC_`
- Bookings are inserted only by server routes. The exclusion constraint (on `held`) is the real double-booking guard; `23P01` must map to `409 SLOT_TAKEN`, never a 500
- RLS and table grants are both required. **Every new table needs its grants in the same migration** (see PRD 9.5)
- Time-zone and slot logic stays in `src/lib/availability/` and stays pure and unit-tested. Booking buffer applies after a booking only
- Customers have no accounts: authority is the booking `code` (low risk) and the emailed `manage_token` (stored only as a SHA-256 hash). Public endpoints never return personal data
- Schema changes: write the migration file in the repo AND apply it (Supabase MCP or SQL editor) so the two never drift
- Cut order if time slips: Leaflet map, then reminders, then approval mode. The MVP is never cut

## Status (2026-11-27)
Done: Supabase schema, grants and RLS; Next.js scaffold and Supabase clients; `/api/health`; availability engine; booking API (customer and staff paths, idempotency, alternatives, rate limits, honeypot); availability endpoint; integrity tests passing in db and api modes.

Next (PRD timeline): week 5 calendar UI and customer booking flow (including the signed minimum-submit-time token); week 6 email with `.ics`, manage link, cancel, recover. Demoable MVP by end of week 6. Then owner tools (auth, setup wizard, day view, staff quick-add, print sheet, staff invites), QR check-in, jobs, map.

Not built yet: any UI, emails, cancel and recover endpoints, staff transition endpoint, seed data for the five templates, `/login`, `/dashboard`.
