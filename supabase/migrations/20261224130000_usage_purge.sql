-- AAI-112: old batch ids and counts go every day, also when no new counts arrive.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('purge-usage', '17 3 * * *', $$
  delete from public.usage_batches where received_on < current_date - 7;
  delete from public.usage_counts where day < current_date - interval '24 months';
$$);
