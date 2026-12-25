-- 100_weather_quota.sql (AAI-140): limits count up to the maximum, restart after they expire,
-- and are closed to app users.
begin;
select plan(9);

set local role service_role;
select ok(public.take_quota('t', 2, 60), 'first use is allowed');
select ok(public.take_quota('t', 2, 60), 'second use is allowed');
select ok(not public.take_quota('t', 2, 60), 'third use is over the limit');
select ok(public.take_quota('other', 2, 60), 'buckets are separate');
update public.request_quota set expires_at = now() - interval '1 second' where bucket = 't';
select ok(public.take_quota('t', 2, 60), 'an expired bucket starts again');
reset role;

set local role anon;
select throws_ok($$ select public.take_quota('t', 2, 60) $$, '42501', null, 'anon cannot use the counter');
select throws_ok($$ select * from public.request_quota $$, '42501', null, 'anon cannot read the counters');
reset role;
set local role authenticated;
select throws_ok($$ select * from public.request_quota $$, '42501', null, 'users cannot read the counters');
reset role;

select is((select count(*)::int from cron.job where jobname = 'purge-expired'), 1, 'expired rows are removed every hour');

select * from finish();
rollback;
