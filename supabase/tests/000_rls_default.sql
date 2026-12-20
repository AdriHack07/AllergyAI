-- 000_rls_default.sql (AAI-004): every table in the public schema must have
-- Row Level Security enabled (AGENTS.md "Privacy and security rules": deny by default).
--
-- How this guards new tables: a migration that creates a table in `public` without
-- `alter table ... enable row level security` makes the second assertion list that
-- table and fail. Verified once by adding `create table public.rls_probe (id int);`
-- to a migration (see the AAI-004 PR description).
begin;
select plan(2);

select has_schema('public', 'public schema exists');

select is(
  array(
    select c.relname::text
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and not c.relrowsecurity
    order by c.relname
  ),
  array[]::text[],
  'every table in public has row level security enabled'
);

select * from finish();
rollback;
