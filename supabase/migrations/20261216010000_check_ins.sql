-- AAI-044 (DECISIONS D17): symptom-free check-ins ("I feel fine right now").
-- Owner-only, like episodes. Exposures and context are stored as validated JSON
-- (the app validates them with zod before insert; the server repeats the shape checks here).
create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  checked_at timestamptz not null,
  timezone text not null check (char_length(timezone) between 1 and 64),
  exposures jsonb not null default '[]'::jsonb check (jsonb_typeof(exposures) = 'array'),
  location_lat numeric check (location_lat between -90 and 90 and location_lat = round(location_lat, 2)),
  location_lon numeric check (location_lon between -180 and 180 and location_lon = round(location_lon, 2)),
  location_source text check (location_source in ('gps_rounded', 'manual_place', 'home')),
  context jsonb check (context is null or jsonb_typeof(context) = 'object'),
  created_at timestamptz not null default now(),
  constraint check_ins_location_complete check (
    (location_lat is null and location_lon is null and location_source is null)
    or (location_lat is not null and location_lon is not null and location_source is not null)
  )
);

create index check_ins_user_checked_at on public.check_ins (user_id, checked_at desc);

alter table public.check_ins enable row level security;

create policy check_ins_owner_select on public.check_ins
  for select to authenticated using (user_id = (select auth.uid()));
create policy check_ins_owner_insert on public.check_ins
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy check_ins_owner_delete on public.check_ins
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.check_ins from anon;
grant select, insert, delete on public.check_ins to authenticated;
