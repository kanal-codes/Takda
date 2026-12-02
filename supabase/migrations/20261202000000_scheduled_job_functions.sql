-- Week 9: the SQL-only scheduled jobs (PRD 7.8). They are plain functions so
-- the schedule itself (pg_cron) is set up separately; see supabase/cron.example.sql.

-- Auto-complete (PRD 7.2.1): a checked-in booking completes when it ends, and
-- a confirmed one that was never marked no-show completes 24 hours after it
-- ends. The manage token is cleared because the booking is over.
create or replace function takda_auto_complete() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update bookings
     set status = 'completed', manage_token_hash = null
   where (status = 'checked_in' and upper(during) <= now())
      or (status = 'confirmed' and upper(during) + interval '24 hours' <= now());
  get diagnostics n = row_count;
  return n;
end $$;

-- Rate-limit sweep (PRD 9.4): rows older than a day are of no use.
create or replace function takda_sweep_rate_limits() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from rate_limits where window_start < now() - interval '1 day';
  get diagnostics n = row_count;
  return n;
end $$;

-- These are security definer, so they must never be callable through the
-- Data API. Only the service role (and the database owner, which pg_cron
-- runs as) may run them.
revoke all on function takda_auto_complete() from public, anon, authenticated;
revoke all on function takda_sweep_rate_limits() from public, anon, authenticated;
grant execute on function takda_auto_complete() to service_role;
grant execute on function takda_sweep_rate_limits() to service_role;
