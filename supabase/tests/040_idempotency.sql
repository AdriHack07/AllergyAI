-- 040_idempotency.sql (AAI-020): the same client key twice creates one episode.
begin;
select plan(5);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');
-- Episodes need health-data consent (AAI-013).
insert into public.consents (user_id, consent_type, version) values
  ('11111111-1111-1111-1111-111111111111', 'health_data', 'v1'),
  ('22222222-2222-2222-2222-222222222222', 'health_data', 'v1');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end;
$$;

create function pg_temp.payload(k text) returns jsonb language sql as $$
  select jsonb_build_object(
    'started_at', '2026-04-14T07:30:00Z', 'timezone', 'Europe/Vienna', 'severity', 2,
    'symptoms', jsonb_build_array('sneezing'), 'exposures', '[]'::jsonb,
    'client_idempotency_key', k)
$$;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(
  public.save_episode(null, pg_temp.payload('key-1')),
  public.save_episode(null, pg_temp.payload('key-1')),
  'same key twice returns the same episode id'
);
select is((select count(*)::int from public.episodes), 1, 'same key twice -> one row');
select is((select count(*)::int from public.episode_symptoms), 1, 'no duplicate symptoms on retry');
select lives_ok($$ select public.save_episode(null, pg_temp.payload('key-2')) $$, 'a new key creates a new episode');

reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select isnt(
  public.save_episode(null, pg_temp.payload('key-1')),
  (select id from public.episodes where client_idempotency_key = 'key-1' limit 1),
  'keys are per user: B''s key-1 is a separate episode'
);

select * from finish();
rollback;
