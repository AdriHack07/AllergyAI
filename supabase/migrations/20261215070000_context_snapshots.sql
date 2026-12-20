-- AAI-023: weather/pollen/air-quality context per episode, written by the context-snapshot
-- service (service role) and readable by the episode's owner. Plus the provider cache.
create table public.context_snapshots (
  episode_id uuid primary key references public.episodes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null check (status in ('ok', 'partial', 'unavailable')),
  variables jsonb not null,
  reason text check (char_length(reason) <= 60),
  source text,
  attribution text,
  fetched_at timestamptz not null,
  provider_version text not null,
  request_hash text not null,
  created_at timestamptz not null default now()
);

create index context_snapshots_user_idx on public.context_snapshots (user_id);

alter table public.context_snapshots enable row level security;

create policy context_snapshots_owner_select on public.context_snapshots
  for select to authenticated using (user_id = (select auth.uid()));

-- Users only read; the service role (which bypasses RLS) writes.
revoke all on public.context_snapshots from anon, authenticated;
grant select on public.context_snapshots to authenticated;

-- Provider response cache, keyed by rounded coords + UTC hour + variable set (DECISIONS D5).
-- Holds no user data (no user id, no episode id). Service role only.
create table public.provider_cache (
  key text primary key check (char_length(key) <= 200),
  value jsonb not null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.provider_cache enable row level security;
revoke all on public.provider_cache from anon, authenticated;
