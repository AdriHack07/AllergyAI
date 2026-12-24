-- AAI-041: unconfirmed addresses go after 7 days, also when nobody else signs up.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('purge-waitlist', '27 * * * *', $$
  delete from public.waitlist where confirmed_at is null and created_at < now() - interval '7 days';
$$);
