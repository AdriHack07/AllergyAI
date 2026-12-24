-- AAI-140 (D60): limits for the open weather function, and hourly removal of what it keeps.
-- Buckets hold a keyed hash of the network address that changes every hour, or the day's
-- total. Service role only.
create table public.request_quota (
  bucket text primary key check (char_length(bucket) between 1 and 80),
  n integer not null check (n > 0),
  expires_at timestamptz not null
);
create index request_quota_expires_at on public.request_quota (expires_at);
create index provider_cache_expires_at on public.provider_cache (expires_at);

alter table public.request_quota enable row level security;
revoke all on public.request_quota from anon, authenticated;
grant select, insert, update, delete on public.request_quota, public.provider_cache to service_role;

-- Counts one use. True while the bucket is within its limit.
create function public.take_quota(p_bucket text, p_max integer, p_ttl_seconds integer) returns boolean
language sql
set search_path = ''
as $$
  insert into public.request_quota as q (bucket, n, expires_at)
    values (p_bucket, 1, now() + make_interval(secs => p_ttl_seconds))
    on conflict (bucket) do update set
      n = case when q.expires_at <= now() then 1 else least(q.n, p_max) + 1 end,
      expires_at = case when q.expires_at <= now() then excluded.expires_at else q.expires_at end
    returning n <= p_max;
$$;

revoke all on function public.take_quota(text, integer, integer) from public, anon, authenticated;
grant execute on function public.take_quota(text, integer, integer) to service_role;

-- Expired rows go every hour, also when nobody uses the app.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('purge-expired', '7 * * * *', $$
  delete from public.request_quota where expires_at <= now();
  delete from public.provider_cache where expires_at <= now();
$$);
