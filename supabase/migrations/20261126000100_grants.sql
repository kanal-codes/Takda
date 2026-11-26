-- Table privileges for the Supabase API roles.
-- Newer Supabase projects do not auto-grant these on tables created via SQL,
-- so without them even the service role gets "permission denied" (42501).
-- Privileges are the first gate; Row Level Security (already enabled) is the second.

grant usage on schema public to anon, authenticated, service_role;

-- Server routes (service role bypasses RLS but still needs privileges)
grant all on all tables in schema public to service_role;
grant all on all functions in schema public to service_role;

-- Logged-in owners and staff (RLS decides which rows)
grant select, insert, update, delete on
  businesses, business_members, staff_invites, resources, services,
  opening_hours, blackout_dates
  to authenticated;
grant select, update on bookings to authenticated;   -- inserts are server-only
grant select on notification_log to authenticated;

-- Anonymous visitors: only what the public venue page may read directly
grant select on resources, services, opening_hours to anon;

-- RLS helper functions are called inside policies
grant execute on function is_member(uuid), is_owner(uuid)
  to anon, authenticated, service_role;

-- Rate limiter stays server-only
grant execute on function rate_limit_hit(text, text, int, int) to service_role;

-- Same rules for tables and functions created by later migrations
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on functions to service_role;
