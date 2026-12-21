-- AAI-027: stored hypothesis reports and the inference audit trail.
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  report jsonb not null check (jsonb_typeof(report) = 'object'),
  created_at timestamptz not null default now()
);

create index reports_user_idx on public.reports (user_id, created_at desc);

alter table public.reports enable row level security;

create policy reports_owner_select on public.reports
  for select to authenticated using (user_id = (select auth.uid()));
create policy reports_owner_delete on public.reports
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.reports from anon, authenticated;
grant select, delete on public.reports to authenticated;

-- Audit: ids, versions, counts and codes only. Never free text or report text.
-- Deleting the account keeps the row and clears user_id (pseudonymised).
create table public.inference_audit (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  report_id uuid references public.reports (id) on delete set null,
  model text check (char_length(model) <= 60),
  prompt_version text check (char_length(prompt_version) <= 20),
  schema_version text check (char_length(schema_version) <= 20),
  feature_hash text check (char_length(feature_hash) <= 128),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  est_cost_usd numeric not null default 0 check (est_cost_usd >= 0),
  latency_ms integer check (latency_ms >= 0),
  outcome text not null default 'pending'
    check (outcome in ('pending', 'ok', 'fallback', 'error')),
  created_at timestamptz not null default now()
);

create index inference_audit_user_idx on public.inference_audit (user_id, created_at);
create index inference_audit_created_idx on public.inference_audit (created_at);

alter table public.inference_audit enable row level security;
revoke all on public.inference_audit from anon, authenticated;

-- Checks the per-user daily limit and the monthly spend guard (UTC) and books one call,
-- atomically: the lock serialises reservations so parallel requests can't overshoot.
-- Calls that ended in "error" got no answer and don't count against the daily limit.
create function public.reserve_inference(
  target_user uuid,
  per_day integer,
  monthly_usd numeric,
  reserved_usd numeric
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  today_count integer;
  month_usd numeric;
  new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('reserve_inference'));
  select count(*) into today_count from public.inference_audit a
    where a.user_id = target_user
      and a.outcome <> 'error'
      and a.created_at >= date_trunc('day', now(), 'UTC');
  if today_count >= per_day then
    return jsonb_build_object('audit_id', null, 'refusal', 'rate_limited');
  end if;
  select coalesce(sum(a.est_cost_usd), 0) into month_usd from public.inference_audit a
    where a.created_at >= date_trunc('month', now(), 'UTC');
  if month_usd >= monthly_usd then
    return jsonb_build_object('audit_id', null, 'refusal', 'budget_exhausted');
  end if;
  insert into public.inference_audit (user_id, est_cost_usd)
    values (target_user, reserved_usd) returning id into new_id;
  return jsonb_build_object('audit_id', new_id, 'refusal', null);
end;
$$;

revoke all on function public.reserve_inference(uuid, integer, numeric, numeric)
  from public, anon, authenticated;
grant execute on function public.reserve_inference(uuid, integer, numeric, numeric)
  to service_role;
