-- Scheduling for the Takda jobs (PRD 7.8). NOT a migration: it needs your
-- deployed address and secret, so run it by hand in the Supabase SQL editor
-- after the app is deployed and CRON_SECRET is set in Vercel.
--
-- 1. Replace YOUR-APP.vercel.app and YOUR_CRON_SECRET below. The secret must
--    be the same value as CRON_SECRET in Vercel (at least 16 characters, for
--    example the output of: node -e "console.log(require('crypto').randomBytes(24).toString('hex'))").
-- 2. Run the whole file once. Run it again to change the schedule: it removes
--    the old jobs first.
--
-- The secret is stored in the job definition and is visible to anyone with
-- database admin access, which is acceptable here. Check runs with:
--   select jobname, status, return_message, start_time
--   from cron.job_run_details join cron.job using (jobid)
--   order by start_time desc limit 20;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $$
declare j text;
begin
  foreach j in array array['takda-reminders','takda-expire-pending','takda-auto-complete','takda-rate-limit-sweep']
  loop
    perform cron.unschedule(jobid) from cron.job where jobname = j;
  end loop;
end $$;

-- Reminder emails, every 15 minutes.
select cron.schedule('takda-reminders', '*/15 * * * *', $$
  select net.http_get(
    url := 'https://YOUR-APP.vercel.app/api/cron/reminders',
    headers := jsonb_build_object('x-cron-secret', 'YOUR_CRON_SECRET'),
    timeout_milliseconds := 20000
  );
$$);

-- Expire unanswered requests (approval mode), every 15 minutes.
select cron.schedule('takda-expire-pending', '*/15 * * * *', $$
  select net.http_get(
    url := 'https://YOUR-APP.vercel.app/api/cron/expire-pending',
    headers := jsonb_build_object('x-cron-secret', 'YOUR_CRON_SECRET'),
    timeout_milliseconds := 20000
  );
$$);

-- Auto-complete, every 15 minutes. SQL only, no HTTP.
select cron.schedule('takda-auto-complete', '*/15 * * * *', $$ select takda_auto_complete(); $$);

-- Rate-limit sweep, hourly. SQL only.
select cron.schedule('takda-rate-limit-sweep', '7 * * * *', $$ select takda_sweep_rate_limits(); $$);
