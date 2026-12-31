-- AAI-044: check-ins from the account build. Adds the one field the app's record had and the
-- table lacked, lets the owner change a check-in ("What was around"; a re-sent save), and
-- asks for health-data consent on every write, as for episodes. No data is changed.
alter table public.check_ins add column exposures_noted boolean;

create policy check_ins_owner_update on public.check_ins
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.has_consent('health_data'));
alter policy check_ins_owner_insert on public.check_ins
  with check (user_id = (select auth.uid()) and public.has_consent('health_data'));

grant update on public.check_ins to authenticated;
