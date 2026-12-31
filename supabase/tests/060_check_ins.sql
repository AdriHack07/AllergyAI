-- 060_check_ins.sql (AAI-044): owner-only check-ins, rounded locations, cascade on account deletion.
begin;
select plan(18);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end;
$$;

select has_table('public', 'check_ins', 'check_ins table exists');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$
  insert into public.check_ins (checked_at, timezone) values (now(), 'UTC')
$$, '42501', null, 'no check-in without health-data consent');
insert into public.consents (consent_type, version) values ('health_data', '1');
select lives_ok($$
  insert into public.check_ins (checked_at, timezone, exposures, location_lat, location_lon, location_source)
  values (now(), 'Europe/Vienna', '[{"category":"animal","item":"cat"}]', 48.21, 16.37, 'home')
$$, 'owner can save a check-in');
select is((select count(*)::int from public.check_ins), 1, 'owner reads own check-in');
select throws_ok($$
  insert into public.check_ins (checked_at, timezone, location_lat, location_lon, location_source)
  values (now(), 'Europe/Vienna', 48.2083, 16.3731, 'home')
$$, '23514', null, 'unrounded location rejected');
select throws_ok($$
  insert into public.check_ins (checked_at, timezone, location_lat)
  values (now(), 'Europe/Vienna', 48.21)
$$, '23514', null, 'half a location rejected');
select throws_ok($$
  insert into public.check_ins (checked_at, timezone, exposures)
  values (now(), 'Europe/Vienna', '{"not":"an array"}')
$$, '23514', null, 'exposures must be an array');

select lives_ok($$
  update public.check_ins set exposures = '[]', exposures_noted = true
$$, 'owner can change what was around');
select throws_ok($$
  update public.check_ins set location_lat = 48.2083
$$, '23514', null, 'an edit cannot store an unrounded location');
select throws_ok($$
  update public.check_ins set user_id = '22222222-2222-2222-2222-222222222222'
$$, '42501', null, 'a check-in cannot be handed to another user');

reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
insert into public.consents (consent_type, version) values ('health_data', '1');
select is_empty($$
  update public.check_ins set exposures_noted = false returning id
$$, 'other user update affects 0 rows');
select is((select count(*)::int from public.check_ins), 0, 'other user sees no check-ins');
select throws_ok($$
  insert into public.check_ins (user_id, checked_at, timezone)
  values ('11111111-1111-1111-1111-111111111111', now(), 'UTC')
$$, '42501', null, 'other user cannot save a check-in for A');
select is_empty($$ delete from public.check_ins returning id $$, 'other user delete affects 0 rows');

reset role;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.consents set withdrawn_at = now();
select throws_ok($$
  update public.check_ins set exposures_noted = false
$$, '42501', null, 'no change after consent is withdrawn');
select is((select count(*)::int from public.check_ins), 1, 'still readable after withdrawal');

reset role;
set local role anon;
select throws_ok($$ select count(*) from public.check_ins $$, '42501', null, 'anon cannot read check-ins');

reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is((select count(*)::int from public.check_ins), 0, 'deleting the account deletes its check-ins');

select * from finish();
rollback;
