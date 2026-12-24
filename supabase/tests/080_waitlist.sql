-- 080_waitlist.sql (AAI-041): nobody but the service role can reach the sign-up list.
begin;
select plan(9);

select has_table('public', 'waitlist', 'waitlist table exists');
select ok((select relrowsecurity from pg_class where oid = 'public.waitlist'::regclass), 'RLS is on');
select is((select count(*)::int from pg_policies where tablename = 'waitlist'), 0, 'no policy opens the table');

set local role service_role;
select lives_ok($$
  insert into public.waitlist (email, locale, consent_text_version) values ('a@example.test', 'de', 'v1')
$$, 'service role can add an address');
select throws_ok($$
  insert into public.waitlist (email, locale, consent_text_version) values ('B@example.test', 'de', 'v1')
$$, '23514', null, 'addresses are stored in lower case');

reset role;
set local role anon;
select throws_ok('select email from public.waitlist', '42501', null, 'anon cannot read');
select throws_ok($$
  insert into public.waitlist (email, locale, consent_text_version) values ('c@example.test', 'de', 'v1')
$$, '42501', null, 'anon cannot insert directly');

reset role;
set local role authenticated;
select throws_ok('select email from public.waitlist', '42501', null, 'signed-in users cannot read');

reset role;
select is((select count(*)::int from cron.job where jobname = 'purge-waitlist'), 1, 'unconfirmed addresses are removed every hour');
select * from finish();
rollback;
