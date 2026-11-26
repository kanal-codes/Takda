-- Takda initial schema (PRD v0.3, section 9). Run once in the Supabase SQL editor.

create extension if not exists btree_gist;

-- ---------- Tables ----------

create table businesses (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id),
  name text not null,
  slug text unique not null,
  category text,
  description text,
  address text,
  lat double precision,
  lng double precision,
  timezone text not null default 'Asia/Manila',
  slot_minutes int not null default 60 check (slot_minutes between 5 and 480),
  min_duration_minutes int not null default 60,
  max_duration_minutes int not null default 240,
  lead_minutes int not null default 60,
  max_advance_days int not null default 30,
  cancel_cutoff_hours int not null default 12,
  buffer_minutes int not null default 0 check (buffer_minutes between 0 and 240),
  max_active_per_email int not null default 3,
  require_approval boolean not null default false,
  pending_hold_hours int not null default 4 check (pending_hold_hours between 1 and 72),
  reminder_minutes int not null default 60 check (reminder_minutes between 0 and 1440),
  contact_email text,
  created_at timestamptz not null default now(),
  check (min_duration_minutes <= max_duration_minutes)
);

create table business_members (
  business_id uuid not null references businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','staff')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create table staff_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  email text not null,
  invited_by uuid not null references auth.users(id),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id, email)
);

create table resources (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  active boolean not null default true,
  unique (id, business_id)
);

create table services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  duration_minutes int not null check (duration_minutes > 0),
  price_php numeric(10,2),
  active boolean not null default true
);

create table opening_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  resource_id uuid references resources(id) on delete cascade, -- null = whole business
  weekday smallint not null check (weekday between 0 and 6),
  open_time time not null,
  close_time time not null,
  close_day_offset smallint not null default 0 check (close_day_offset in (0, 1)),
  check (close_day_offset = 1 or close_time > open_time)
);

create table blackout_dates (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  resource_id uuid references resources(id) on delete cascade,
  during tstzrange not null,
  reason text
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  resource_id uuid not null,
  service_id uuid references services(id),
  customer_name text not null,
  customer_email text,
  customer_phone text,
  during tstzrange not null check (not isempty(during)),
  buffer_minutes int not null default 0 check (buffer_minutes between 0 and 240),
  held tstzrange not null,
  status text not null default 'confirmed'
    check (status in ('pending','confirmed','checked_in','completed',
                      'cancelled','declined','no_show')),
  source text not null default 'web' check (source in ('web','staff')),
  code text unique not null,
  manage_token_hash text,
  idempotency_key text,
  notes text,
  expires_at timestamptz,
  reminder_sent_at timestamptz,
  checked_in_at timestamptz,
  checked_in_by uuid references auth.users(id),
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id),
  cancel_reason text check (cancel_reason in ('customer','staff','expired')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (resource_id, business_id) references resources(id, business_id),
  unique (business_id, idempotency_key),
  constraint bookings_no_overlap
    exclude using gist (resource_id with =, held with &&)
    where (status not in ('cancelled','declined','no_show'))
);
create index bookings_business_start on bookings (business_id, (lower(during)));

create table notification_log (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  booking_id uuid references bookings(id) on delete set null,
  channel text not null,
  template text not null,
  to_address text not null,
  status text not null,
  provider_message_id text,
  error text,
  created_at timestamptz not null default now()
);
create index on notification_log (business_id, created_at desc);

create table rate_limits (
  bucket text not null,
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (bucket, key, window_start)
);

-- ---------- Functions and triggers ----------

create function set_booking_held() returns trigger language plpgsql as $$
begin
  new.held := tstzrange(lower(new.during),
                        upper(new.during) + make_interval(mins => new.buffer_minutes),
                        '[)');
  return new;
end $$;
create trigger trg_booking_held
  before insert or update of during, buffer_minutes on bookings
  for each row execute function set_booking_held();

create function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger trg_bookings_updated before update on bookings
  for each row execute function set_updated_at();

create function add_owner_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into business_members (business_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end $$;
create trigger trg_business_owner after insert on businesses
  for each row execute function add_owner_member();

create function is_member(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from business_members
                  where business_id = b and user_id = auth.uid());
$$;
create function is_owner(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from business_members
                  where business_id = b and user_id = auth.uid() and role = 'owner');
$$;

create function rate_limit_hit(p_bucket text, p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds)
                                 * p_window_seconds);
  c int;
begin
  insert into rate_limits (bucket, key, window_start, count)
  values (p_bucket, p_key, w, 1)
  on conflict (bucket, key, window_start)
  do update set count = rate_limits.count + 1
  returning count into c;
  return c <= p_limit;
end $$;
-- Server routes only (service role)
revoke execute on function rate_limit_hit(text, text, int, int) from public, anon, authenticated;

-- ---------- Row Level Security ----------
-- Public (customer) reads go through server routes using the service role,
-- so anon gets no direct policy on businesses, blackout_dates or bookings.

alter table businesses enable row level security;
alter table business_members enable row level security;
alter table staff_invites enable row level security;
alter table resources enable row level security;
alter table services enable row level security;
alter table opening_hours enable row level security;
alter table blackout_dates enable row level security;
alter table bookings enable row level security;
alter table notification_log enable row level security;
alter table rate_limits enable row level security;  -- no policies: service role only

-- businesses
create policy businesses_member_read on businesses
  for select using (is_member(id));
create policy businesses_create on businesses
  for insert to authenticated with check (created_by = auth.uid());
create policy businesses_owner_update on businesses
  for update using (is_owner(id)) with check (is_owner(id));

-- business_members (staff rows are inserted by the server on invite acceptance)
create policy members_read on business_members
  for select using (user_id = auth.uid() or is_owner(business_id));
create policy members_owner_insert on business_members
  for insert with check (is_owner(business_id));
create policy members_owner_delete on business_members
  for delete using (is_owner(business_id));

-- staff_invites
create policy invites_owner_all on staff_invites
  for all using (is_owner(business_id)) with check (is_owner(business_id));

-- resources, services, opening_hours
create policy resources_public_read on resources for select using (active);
create policy resources_member_read on resources for select using (is_member(business_id));
create policy resources_owner_write on resources
  for all using (is_owner(business_id)) with check (is_owner(business_id));

create policy services_public_read on services for select using (active);
create policy services_member_read on services for select using (is_member(business_id));
create policy services_owner_write on services
  for all using (is_owner(business_id)) with check (is_owner(business_id));

create policy hours_public_read on opening_hours for select using (true);
create policy hours_owner_write on opening_hours
  for all using (is_owner(business_id)) with check (is_owner(business_id));

-- blackout_dates
create policy blackout_member_read on blackout_dates
  for select using (is_member(business_id));
create policy blackout_owner_write on blackout_dates
  for all using (is_owner(business_id)) with check (is_owner(business_id));

-- bookings (inserts happen only in server routes via the service role)
create policy bookings_member_read on bookings
  for select using (is_member(business_id));
create policy bookings_member_update on bookings
  for update using (is_member(business_id)) with check (is_member(business_id));

-- notification_log (inserts via service role)
create policy notif_member_read on notification_log
  for select using (is_member(business_id));
