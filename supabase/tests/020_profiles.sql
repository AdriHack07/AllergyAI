-- 020_profiles.sql (AAI-014): owner-only profile access and value checks.
begin;
select plan(10);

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
  insert into public.profiles (locale, timezone, units, home_lat, home_lon, home_place_name)
  values ('de', 'Europe/Vienna', 'metric', 48.21, 16.37, 'Wien')
$$, 'owner can create their profile');
select is((select locale from public.profiles), 'de', 'owner reads own profile');
select lives_ok($$ update public.profiles set units = 'imperial' $$, 'owner can update');
select throws_ok($$ update public.profiles set locale = 'fr' $$, '23514', null, 'unsupported locale rejected');
select throws_ok($$ update public.profiles set home_lat = 48.2083 $$, '23514', null, 'unrounded home location rejected');

reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.profiles), 0, 'other user sees no profiles');
select throws_ok($$
  insert into public.profiles (user_id, locale) values ('11111111-1111-1111-1111-111111111111', 'en')
$$, '42501', null, 'other user cannot create a profile for A');
select is_empty($$ update public.profiles set locale = 'en' returning user_id $$, 'other user update affects 0 rows');
select is_empty($$ delete from public.profiles returning user_id $$, 'other user delete affects 0 rows');

reset role;
set local role anon;
select throws_ok($$ select count(*) from public.profiles $$, '42501', null, 'anon cannot read profiles');

select * from finish();
rollback;
