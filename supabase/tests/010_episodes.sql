-- 010_episodes.sql (AAI-016): owner-only RLS, range checks, cascading deletes.
begin;
select plan(19);

-- Two users.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');
-- Both have health-data consent (AAI-013; 030_consents.sql tests the missing-consent case).
insert into public.consents (user_id, consent_type, version) values
  ('11111111-1111-1111-1111-111111111111', 'health_data', 'v1'),
  ('22222222-2222-2222-2222-222222222222', 'health_data', 'v1');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end;
$$;

-- User A: owner CRUD works.
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

select lives_ok($$
  insert into public.episodes (id, started_at, timezone, severity, location_lat, location_lon, location_source)
  values ('aaaaaaaa-0000-0000-0000-000000000001', '2026-04-14T07:30:00Z', 'Europe/Vienna', 2, 48.21, 16.37, 'gps_rounded')
$$, 'owner can insert an episode');

select lives_ok($$
  insert into public.episode_symptoms (episode_id, symptom_code)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'sneezing')
$$, 'owner can add a symptom');

select lives_ok($$
  insert into public.episode_exposures (episode_id, category, item)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'outdoors', 'park')
$$, 'owner can add an exposure');

select is((select count(*)::int from public.episodes), 1, 'owner sees own episode');
select is(
  (select user_id from public.episodes),
  '11111111-1111-1111-1111-111111111111'::uuid,
  'user_id defaults to the caller'
);

select lives_ok($$
  update public.episodes set severity = 3 where id = 'aaaaaaaa-0000-0000-0000-000000000001'
$$, 'owner can update');

-- Range checks.
select throws_ok($$
  insert into public.episodes (started_at, timezone, severity) values (now(), 'UTC', 4)
$$, '23514', null, 'severity 4 is rejected');

select throws_ok($$
  insert into public.episodes (started_at, timezone, severity, duration_minutes) values (now(), 'UTC', 1, -5)
$$, '23514', null, 'negative duration is rejected');

select throws_ok($$
  insert into public.episodes (started_at, timezone, severity, location_lat, location_lon, location_source)
  values (now(), 'UTC', 1, 48.2083, 16.3731, 'gps_rounded')
$$, '23514', null, 'unrounded (raw GPS) location is rejected');

-- User B: sees nothing, cannot touch A's rows.
reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');

select is((select count(*)::int from public.episodes), 0, 'other user selects 0 episodes');
select is((select count(*)::int from public.episode_symptoms), 0, 'other user selects 0 symptoms');
select is((select count(*)::int from public.episode_exposures), 0, 'other user selects 0 exposures');

select throws_ok($$
  insert into public.episodes (user_id, started_at, timezone, severity)
  values ('11111111-1111-1111-1111-111111111111', now(), 'UTC', 1)
$$, '42501', null, 'other user cannot insert an episode for A');

select throws_ok($$
  insert into public.episode_symptoms (episode_id, symptom_code)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'cough')
$$, '42501', null, 'other user cannot add symptoms to A''s episode');

select is_empty($$
  update public.episodes set severity = 0 where id = 'aaaaaaaa-0000-0000-0000-000000000001' returning id
$$, 'other user update affects 0 rows');

select is_empty($$
  delete from public.episodes where id = 'aaaaaaaa-0000-0000-0000-000000000001' returning id
$$, 'other user delete affects 0 rows');

-- Anonymous: no access at all.
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.episodes $$, '42501', null, 'anon cannot read episodes');

-- Cascade: A deletes the episode, children go too.
reset role;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
delete from public.episodes where id = 'aaaaaaaa-0000-0000-0000-000000000001';
reset role;
select is(
  (select count(*)::int from public.episode_symptoms where episode_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  0, 'deleting an episode deletes its symptoms'
);
select is(
  (select count(*)::int from public.episode_exposures where episode_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  0, 'deleting an episode deletes its exposures'
);

select * from finish();
rollback;
