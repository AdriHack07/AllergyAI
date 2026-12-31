-- AAI-112 (D32): daily usage counts. No user, device or install id, no IP, no time of day.
-- Only the usage function (service role) can touch these tables: RLS on, no policies, no grants.
create table public.usage_counts (
  day date not null,
  name text not null check (char_length(name) between 1 and 40),
  props jsonb not null check (jsonb_typeof(props) = 'object'),
  age text not null check (age in ('first_day', 'first_week', 'first_month', 'later')),
  app_version text not null check (char_length(app_version) <= 11),
  locale text not null check (locale in ('en', 'de')),
  platform text not null check (platform in ('ios', 'android', 'web')),
  n bigint not null check (n > 0),
  primary key (day, name, props, age, app_version, locale, platform)
);

-- Random ids of received batches, so a retry isn't counted twice. Not linked to the counts.
create table public.usage_batches (
  id uuid primary key,
  received_on date not null default current_date
);
create index usage_batches_received_on on public.usage_batches (received_on);

alter table public.usage_counts enable row level security;
alter table public.usage_batches enable row level security;
revoke all on public.usage_counts, public.usage_batches from anon, authenticated;
grant select, insert, update, delete on public.usage_counts, public.usage_batches to service_role;

-- Adds one checked batch. Returns 'ok', 'repeat' (already counted) or 'full' (daily limit).
create function public.record_usage(batch jsonb, per_day integer) returns text
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.usage_batches where received_on = current_date) >= per_day then
    return 'full';
  end if;
  insert into public.usage_batches (id) values ((batch ->> 'batch_id')::uuid)
    on conflict do nothing;
  if not found then
    return 'repeat';
  end if;
  insert into public.usage_counts as t (day, name, props, age, app_version, locale, platform, n)
    select (c ->> 'day')::date, c ->> 'name', c -> 'props', c ->> 'age',
           batch ->> 'app_version', batch ->> 'locale', batch ->> 'platform', sum((c ->> 'n')::bigint)
    from jsonb_array_elements(batch -> 'counts') c
    group by 1, 2, 3, 4
    order by 1, 2, 3, 4
    on conflict (day, name, props, age, app_version, locale, platform)
    do update set n = t.n + excluded.n;
  delete from public.usage_batches where received_on < current_date - 7;
  delete from public.usage_counts where day < current_date - interval '24 months';
  return 'ok';
end;
$$;

-- For the weekly readout: funnel steps and tests by day (12 weeks), everything else summed (4 weeks).
create function public.usage_readout() returns jsonb
language sql stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(r), '[]'::jsonb) from (
    select day, name, props, sum(n)::bigint as n from public.usage_counts
      where name in ('step', 'exp_seen', 'exp_goal') and day >= current_date - 84
      group by day, name, props
    union all
    select null, name, props, sum(n)::bigint from public.usage_counts
      where name not in ('step', 'exp_seen', 'exp_goal') and day >= current_date - 28
      group by name, props
  ) r;
$$;

revoke all on function public.record_usage(jsonb, integer) from public, anon, authenticated;
revoke all on function public.usage_readout() from public, anon, authenticated;
grant execute on function public.record_usage(jsonb, integer) to service_role;
grant execute on function public.usage_readout() to service_role;
