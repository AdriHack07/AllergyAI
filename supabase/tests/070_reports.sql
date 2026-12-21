-- 070_reports.sql (AAI-027): owners read and delete their reports only; the audit table and the
-- reservation function are service-only; deleting the account pseudonymises audit rows.
begin;
select plan(11);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');
insert into public.reports (user_id, report) values ('11111111-1111-1111-1111-111111111111', '{}');

select is(public.reserve_inference('11111111-1111-1111-1111-111111111111', 1, 40, 0.1) ->> 'refusal',
  null, 'first call is reserved');
select is(public.reserve_inference('11111111-1111-1111-1111-111111111111', 1, 40, 0.1) ->> 'refusal',
  'rate_limited', 'daily limit');
select is(public.reserve_inference('22222222-2222-2222-2222-222222222222', 5, 0.1, 0.1) ->> 'refusal',
  'budget_exhausted', 'monthly spend guard counts every user');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end;
$$;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.reports), 0, 'other user cannot read A''s report');
reset role;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.reports), 1, 'owner reads own report');
select throws_ok($$ insert into public.reports (user_id, report) values ('11111111-1111-1111-1111-111111111111', '{}') $$,
  '42501', null, 'owner cannot write reports');
select throws_ok($$ select * from public.inference_audit $$, '42501', null, 'users cannot read the audit trail');
select throws_ok($$ select public.reserve_inference('11111111-1111-1111-1111-111111111111', 99, 99, 0) $$,
  '42501', null, 'users cannot reserve calls');
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.reports $$, '42501', null, 'anon cannot read reports');
reset role;

delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is((select count(*)::int from public.reports), 0, 'account deletion removes reports');
select is((select count(*)::int from public.inference_audit where user_id is null), 1,
  'account deletion keeps the audit row without the user id');

select * from finish();
rollback;
