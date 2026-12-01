/*
 * Gives a dashboard login access to the two demo venues as owner.
 * 1. Authentication > Users > Add user > Create new user (tick Auto Confirm).
 * 2. Put that user's email below and run this in the SQL editor.
 * Safe to run more than once.
 */
do $$
declare
  login_email text := 'marturillas497@gmail.com';
  uid uuid;
begin
  select id into uid from auth.users where email = login_email;
  if uid is null then
    raise exception 'No user with email %. Create it in Authentication > Users first.', login_email;
  end if;

  insert into business_members (business_id, user_id, role)
  select id, uid, 'owner' from businesses where slug in ('demo-court', 'demo-salon')
  on conflict do nothing;
end $$;
