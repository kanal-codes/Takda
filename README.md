# Takda

A configurable time-slot reservation platform with QR check-in and swappable email/SMS notifications.
*Sakto ang oras.*

## Stack
Next.js (App Router, TypeScript) on Vercel, Supabase (Postgres, Auth, RLS), Brevo email.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the Supabase keys.
3. Run `supabase/migrations/20261126000000_initial_schema.sql` in the Supabase SQL editor.
4. `npm run dev`

## Rules
- `SUPABASE_SERVICE_ROLE_KEY` is server-only and must never be committed or exposed to the browser.
- Bookings are only ever inserted by server routes.
