/*
 * Demo venues for trying the customer booking flow (PRD open question 1).
 * Run in the Supabase SQL editor. Safe to run more than once.
 * Needs at least one user under Authentication > Users; the first one
 * becomes the owner of both venues.
 *
 *   /v/demo-court   3 courts, no services (customer picks the length)
 *   /v/demo-salon   2 stylists, 3 services, split shifts, 10 min turnover
 */
do $$
declare
  owner_id uuid;
  court_id uuid;
  salon_id uuid;
begin
  select id into owner_id from auth.users order by created_at limit 1;
  if owner_id is null then
    raise exception 'Create a user in Authentication > Users first.';
  end if;

  insert into businesses (created_by, name, slug, category, description, address,
                          slot_minutes, min_duration_minutes, max_duration_minutes,
                          lead_minutes, max_advance_days, buffer_minutes)
  values (owner_id, 'Demo Pickleball Court', 'demo-court', 'court',
          'Three covered courts. Paddles can be rented at the counter.',
          'Poblacion, Makilala, Cotabato', 60, 60, 240, 60, 30, 0)
  on conflict (slug) do nothing;

  select id into court_id from businesses where slug = 'demo-court';
  if not exists (select 1 from resources where business_id = court_id) then
    insert into resources (business_id, name)
    values (court_id, 'Court 1'), (court_id, 'Court 2'), (court_id, 'Court 3');
    insert into opening_hours (business_id, weekday, open_time, close_time)
    select court_id, d, '08:00', '22:00' from generate_series(0, 6) d;
  end if;

  insert into businesses (created_by, name, slug, category, description, address,
                          slot_minutes, min_duration_minutes, max_duration_minutes,
                          lead_minutes, max_advance_days, buffer_minutes)
  values (owner_id, 'Demo Salon', 'demo-salon', 'salon',
          'Haircuts, color and treatments by appointment.',
          'Kidapawan City, Cotabato', 30, 30, 120, 60, 30, 10)
  on conflict (slug) do nothing;

  select id into salon_id from businesses where slug = 'demo-salon';
  if not exists (select 1 from resources where business_id = salon_id) then
    insert into resources (business_id, name)
    values (salon_id, 'Ana'), (salon_id, 'Ben');
    insert into services (business_id, name, duration_minutes, price_php)
    values (salon_id, 'Haircut', 30, 150),
           (salon_id, 'Treatment', 60, 500),
           (salon_id, 'Color', 120, 1200);
    insert into opening_hours (business_id, weekday, open_time, close_time)
    select salon_id, d, t.o, t.c
    from generate_series(2, 6) d,
         (values ('09:00'::time, '12:00'::time), ('13:00'::time, '18:00'::time)) as t(o, c);
  end if;
end $$;
