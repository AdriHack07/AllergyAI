-- 050_context_snapshots.sql (AAI-023): owners read their snapshots; users can't write them;
-- the provider cache is service-only; deleting an episode deletes its snapshot.
begin;
select plan(9);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');
insert into public.episodes (id, user_id, started_at, timezone, severity)
values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', now(), 'UTC', 1);
-- Written as the service would (superuser here bypasses RLS like the service role).
insert into public.context_snapshots
  (episode_id, user_id, status, variables, fetched_at, provider_version, request_hash)
values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
  'unavailable', '{"status":"unavailable","reason":"no_location"}', now(), 'snapshot-1', '');
insert into public.provider_cache (key, value) values ('48.21,16.37|2026-04-14T07|weather', '{}');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end;
$$;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.context_snapshots), 1, 'owner reads own snapshot');
select throws_ok($$
  insert into public.context_snapshots (episode_id, user_id, status, variables, fetched_at, provider_version, request_hash)
  values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'ok', '{}', now(), 'x', 'x')
$$, '42501', null, 'owner cannot write snapshots');
select throws_ok($$ update public.context_snapshots set status = 'ok' $$, '42501', null, 'owner cannot edit snapshots');
select throws_ok($$ select * from public.provider_cache $$, '42501', null, 'users cannot read the provider cache');

reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.context_snapshots), 0, 'other user cannot read A''s snapshot');

reset role;
set local role anon;
select throws_ok($$ select count(*) from public.context_snapshots $$, '42501', null, 'anon cannot read snapshots');
select throws_ok($$ select count(*) from public.provider_cache $$, '42501', null, 'anon cannot read the cache');

reset role;
select throws_ok($$
  insert into public.context_snapshots (episode_id, user_id, status, variables, fetched_at, provider_version, request_hash)
  values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'ok', '{}', now(), 'x', 'x')
$$, '23505', null, 'at most one snapshot per episode');
delete from public.episodes where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select is((select count(*)::int from public.context_snapshots where episode_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 0, 'deleting the episode deletes its snapshot');

select * from finish();
rollback;
