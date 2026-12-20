-- AAI-014: one profile row per user (language, units, timezone, home location rounded to 2 dp).
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  locale text not null default 'en' check (locale in ('en', 'de')),
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 64),
  units text not null default 'metric' check (units in ('metric', 'imperial')),
  home_lat numeric check (home_lat between -90 and 90 and home_lat = round(home_lat, 2)),
  home_lon numeric check (home_lon between -180 and 180 and home_lon = round(home_lon, 2)),
  home_place_name text check (char_length(home_place_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_home_complete check ((home_lat is null) = (home_lon is null))
);

create trigger profiles_touch_updated_at
before update on public.profiles
for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;

create policy profiles_owner_select on public.profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy profiles_owner_insert on public.profiles
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy profiles_owner_update on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy profiles_owner_delete on public.profiles
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.profiles from anon;
grant select, insert, update, delete on public.profiles to authenticated;
