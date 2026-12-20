-- AAI-016: episode data model. Mirrors packages/core/src/schemas.ts (Episode, Exposure).
-- Privacy (AGENTS.md): only rounded location (2 dp) is stored; RLS owner-only on every table.

create table public.episodes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  started_at timestamptz not null,
  timezone text not null check (char_length(timezone) between 1 and 64),
  duration_minutes integer check (duration_minutes between 0 and 20160),
  severity smallint not null check (severity between 0 and 3),
  onset_to_peak_minutes integer check (onset_to_peak_minutes >= 0),
  -- Plain numeric + scale check: an unrounded value is rejected, never silently rounded here.
  location_lat numeric check (location_lat between -90 and 90 and location_lat = round(location_lat, 2)),
  location_lon numeric check (location_lon between -180 and 180 and location_lon = round(location_lon, 2)),
  location_source text check (location_source in ('gps_rounded', 'manual_place', 'home')),
  notes text not null default '' check (char_length(notes) <= 2000),
  red_flag boolean not null default false,
  -- Room for later comparison with clinician-labelled or user-confirmed episodes; unused in MVP.
  label_source text check (label_source in ('user_confirmed', 'clinician')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_idempotency_key text check (char_length(client_idempotency_key) <= 100),
  constraint episodes_location_complete check (
    (location_lat is null and location_lon is null and location_source is null)
    or (location_lat is not null and location_lon is not null and location_source is not null)
  ),
  constraint episodes_idempotency_unique unique (user_id, client_idempotency_key)
);

create index episodes_user_started_idx on public.episodes (user_id, started_at desc);

create table public.episode_symptoms (
  episode_id uuid not null references public.episodes (id) on delete cascade,
  symptom_code text not null check (symptom_code ~ '^[a-z_]{1,40}$'),
  primary key (episode_id, symptom_code)
);

create table public.episode_exposures (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes (id) on delete cascade,
  category text not null check (
    category in ('food', 'animal', 'outdoors', 'household', 'cosmetics', 'activity', 'other')
  ),
  item text not null check (char_length(btrim(item)) between 1 and 80),
  free_text text check (char_length(free_text) <= 500)
);

create index episode_exposures_episode_idx on public.episode_exposures (episode_id);

-- updated_at maintenance
create function public.touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger episodes_touch_updated_at
before update on public.episodes
for each row execute function public.touch_updated_at();

-- Row Level Security: deny by default, owner-only.
alter table public.episodes enable row level security;
alter table public.episode_symptoms enable row level security;
alter table public.episode_exposures enable row level security;

create policy episodes_owner_select on public.episodes
  for select to authenticated using (user_id = (select auth.uid()));
create policy episodes_owner_insert on public.episodes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy episodes_owner_update on public.episodes
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy episodes_owner_delete on public.episodes
  for delete to authenticated using (user_id = (select auth.uid()));

-- Child rows belong to whoever owns the parent episode.
create function public.owns_episode(target uuid) returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.episodes e
    where e.id = target and e.user_id = (select auth.uid())
  );
$$;

create policy episode_symptoms_owner_all on public.episode_symptoms
  for all to authenticated
  using (public.owns_episode(episode_id))
  with check (public.owns_episode(episode_id));

create policy episode_exposures_owner_all on public.episode_exposures
  for all to authenticated
  using (public.owns_episode(episode_id))
  with check (public.owns_episode(episode_id));

revoke all on public.episodes, public.episode_symptoms, public.episode_exposures from anon;
grant select, insert, update, delete
  on public.episodes, public.episode_symptoms, public.episode_exposures to authenticated;
