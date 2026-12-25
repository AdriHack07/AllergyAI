-- 090_usage_counts.sql (AAI-112): counts only, one count per batch, closed to app users.
begin;
select plan(14);

select ok((select bool_and(relrowsecurity) from pg_class
  where oid in ('public.usage_counts'::regclass, 'public.usage_batches'::regclass)), 'RLS is on');
select is((select count(*)::int from pg_policies where tablename like 'usage\_%'), 0, 'no policy opens the tables');
select columns_are('public', 'usage_counts',
  array['day', 'name', 'props', 'age', 'app_version', 'locale', 'platform', 'n'],
  'no column for a person, a device, an address or a time');
select columns_are('public', 'usage_batches', array['id', 'received_on'], 'batches hold nothing else');
select is((select count(*)::int from cron.job where jobname = 'purge-usage' and active), 1, 'old rows go every day');

create function pg_temp.batch(id text) returns jsonb language sql as $$
  select jsonb_build_object('batch_id', id, 'app_version', '1.0.0', 'locale', 'de', 'platform', 'ios',
    'counts', jsonb_build_array(
      jsonb_build_object('day', current_date, 'age', 'later', 'name', 'app_open', 'props', '{}'::jsonb, 'n', 2),
      jsonb_build_object('day', current_date, 'age', 'later', 'name', 'app_open', 'props', '{}'::jsonb, 'n', 1),
      jsonb_build_object('day', current_date, 'age', 'later', 'name', 'step', 'props', '{"step":"started"}'::jsonb, 'n', 1)))
$$;

set local role service_role;
select is(public.record_usage(pg_temp.batch('00000000-0000-4000-8000-000000000001'), 10), 'ok', 'a batch is stored');
select is(public.record_usage(pg_temp.batch('00000000-0000-4000-8000-000000000001'), 10), 'repeat', 'a retry is noticed');
select is((select n::int from public.usage_counts where name = 'app_open'), 3, 'the retry was not counted');
select is(public.record_usage(pg_temp.batch('00000000-0000-4000-8000-000000000002'), 10), 'ok', 'another batch adds up');
select is((select n::int from public.usage_counts where name = 'app_open'), 6, 'equal counts share one row');
select is(public.record_usage(pg_temp.batch('00000000-0000-4000-8000-000000000003'), 2), 'full', 'the daily limit holds');
select is(jsonb_array_length(public.usage_readout()), 2, 'the readout sums them up');

reset role;
set local role anon;
select throws_ok('select n from public.usage_counts', '42501', null, 'anon cannot read');
select throws_ok('select public.usage_readout()', '42501', null, 'anon cannot run the readout');

reset role;
select * from finish();
rollback;
