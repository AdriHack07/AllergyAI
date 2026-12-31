-- AAI-041: launch sign-up list with double opt-in. Holds no health data and no link to app users.
-- Only the waitlist function (service role) can touch it: RLS on, no policies, no grants.
create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and char_length(email) between 3 and 254),
  locale text not null check (locale in ('en', 'de')),
  consent_text_version text not null check (char_length(consent_text_version) between 1 and 32),
  created_at timestamptz not null default now(),
  confirmation_sent_at timestamptz,
  confirmed_at timestamptz
);

create index waitlist_confirmation_sent_at on public.waitlist (confirmation_sent_at);

alter table public.waitlist enable row level security;
revoke all on public.waitlist from anon, authenticated;
grant select, insert, update, delete on public.waitlist to service_role;
