-- 030_consents.sql (AAI-013): owner-only consent records; only withdrawal can change a row.
begin;
select plan(15);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end;
$$;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$
  insert into public.consents (id, consent_type, version)
  values ('cccccccc-0000-0000-0000-000000000001', 'health_data', 'v1')
$$, 'owner can grant consent');
select is((select count(*)::int from public.consents), 1, 'owner reads own consents');
select throws_ok($$
  insert into public.consents (consent_type, version) values ('marketing', 'v1')
$$, '23514', null, 'unknown consent type rejected');
select throws_ok($$
  update public.consents set version = 'v0'
$$, '42501', null, 'version cannot be rewritten');
select lives_ok($$
  update public.consents set withdrawn_at = now() where id = 'cccccccc-0000-0000-0000-000000000001'
$$, 'owner can withdraw');
select throws_ok($$
  delete from public.consents
$$, '42501', null, 'consent history cannot be deleted by the user directly');

reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.consents), 0, 'other user cannot read A''s consents');
select throws_ok($$
  insert into public.consents (user_id, consent_type, version)
  values ('11111111-1111-1111-1111-111111111111', 'health_data', 'v1')
$$, '42501', null, 'other user cannot write consents for A');
select is_empty($$
  update public.consents set withdrawn_at = now() returning id
$$, 'other user cannot withdraw A''s consents');

-- Episodes need active health-data consent (B has none yet).
select throws_ok($$
  insert into public.episodes (started_at, timezone, severity) values (now(), 'UTC', 1)
$$, '42501', null, 'no episode without health-data consent');
insert into public.consents (consent_type, version) values ('health_data', 'v1');
select lives_ok($$
  insert into public.episodes (id, started_at, timezone, severity)
  values ('bbbbbbbb-0000-0000-0000-000000000001', now(), 'UTC', 1)
$$, 'episode allowed once health-data consent is given');
update public.consents set withdrawn_at = now() where consent_type = 'health_data';
select throws_ok($$
  insert into public.episodes (started_at, timezone, severity) values (now(), 'UTC', 2)
$$, '42501', null, 'no new episode after withdrawal');
select throws_ok($$
  update public.episodes set severity = 3
$$, '42501', null, 'no episode edits after withdrawal');
select is((select count(*)::int from public.episodes), 1, 'own episodes stay readable after withdrawal (export/delete)');

reset role;
set local role anon;
select throws_ok($$ select count(*) from public.consents $$, '42501', null, 'anon cannot read consents');

select * from finish();
rollback;
