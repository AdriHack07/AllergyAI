-- AAI-013: explicit consent records (GDPR Art. 9(2)(a)). One row per grant; withdrawal sets
-- withdrawn_at. Rows are never edited otherwise, so the history shows what was agreed and when.
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  consent_type text not null check (consent_type in ('health_data', 'ai_processing', 'photo_storage')),
  version text not null check (char_length(version) between 1 and 20),
  granted_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  constraint consents_withdrawn_after_grant check (withdrawn_at is null or withdrawn_at >= granted_at)
);

create index consents_user_idx on public.consents (user_id, consent_type);

alter table public.consents enable row level security;

create policy consents_owner_select on public.consents
  for select to authenticated using (user_id = (select auth.uid()));
create policy consents_owner_insert on public.consents
  for insert to authenticated
  with check (user_id = (select auth.uid()) and withdrawn_at is null);
create policy consents_owner_withdraw on public.consents
  for update to authenticated
  using (user_id = (select auth.uid()) and withdrawn_at is null)
  with check (user_id = (select auth.uid()));

-- Only withdrawn_at may change; type, version and grant time are fixed once written.
revoke all on public.consents from anon, authenticated;
grant select, insert on public.consents to authenticated;
grant update (withdrawn_at) on public.consents to authenticated;

-- True when the signed-in user has an active (not withdrawn) consent of this type.
-- security invoker: it reads through the owner-only select policy above.
create function public.has_consent(target text) returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.consents c
    where c.user_id = (select auth.uid())
      and c.consent_type = target
      and c.withdrawn_at is null
  );
$$;

-- No new or changed episodes without health-data consent (GDPR Art. 9; threat model T6).
-- Reading and deleting stay possible, so a user who withdrew can still export or delete.
alter policy episodes_owner_insert on public.episodes
  with check (user_id = (select auth.uid()) and public.has_consent('health_data'));
alter policy episodes_owner_update on public.episodes
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.has_consent('health_data'));
