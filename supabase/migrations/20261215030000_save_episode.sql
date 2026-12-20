-- AAI-017 (Supabase part): save an episode with its symptoms and exposures in one transaction.
-- security invoker: RLS on episodes/episode_symptoms/episode_exposures still applies.
-- p_id null creates; otherwise updates the caller's episode (raises P0002 if it isn't visible).
create function public.save_episode(p_id uuid, payload jsonb) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_loc jsonb := payload -> 'location';
begin
  if p_id is null then
    insert into public.episodes (
      started_at, timezone, duration_minutes, severity, onset_to_peak_minutes,
      location_lat, location_lon, location_source, notes, red_flag, client_idempotency_key
    ) values (
      (payload ->> 'started_at')::timestamptz,
      payload ->> 'timezone',
      (payload ->> 'duration_minutes')::integer,
      (payload ->> 'severity')::smallint,
      (payload ->> 'onset_to_peak_minutes')::integer,
      (v_loc ->> 'lat')::numeric,
      (v_loc ->> 'lon')::numeric,
      v_loc ->> 'source',
      coalesce(payload ->> 'notes', ''),
      coalesce((payload ->> 'red_flag')::boolean, false),
      payload ->> 'client_idempotency_key'
    )
    returning id into v_id;
  else
    update public.episodes set
      started_at = (payload ->> 'started_at')::timestamptz,
      timezone = payload ->> 'timezone',
      duration_minutes = (payload ->> 'duration_minutes')::integer,
      severity = (payload ->> 'severity')::smallint,
      onset_to_peak_minutes = (payload ->> 'onset_to_peak_minutes')::integer,
      location_lat = (v_loc ->> 'lat')::numeric,
      location_lon = (v_loc ->> 'lon')::numeric,
      location_source = v_loc ->> 'source',
      notes = coalesce(payload ->> 'notes', ''),
      red_flag = coalesce((payload ->> 'red_flag')::boolean, false)
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'episode not found' using errcode = 'P0002';
    end if;
    delete from public.episode_symptoms where episode_id = v_id;
    delete from public.episode_exposures where episode_id = v_id;
  end if;

  insert into public.episode_symptoms (episode_id, symptom_code)
  select v_id, s
  from jsonb_array_elements_text(coalesce(payload -> 'symptoms', '[]'::jsonb)) as s;

  insert into public.episode_exposures (episode_id, category, item, free_text)
  select v_id, e ->> 'category', e ->> 'item', e ->> 'free_text'
  from jsonb_array_elements(coalesce(payload -> 'exposures', '[]'::jsonb)) as e;

  return v_id;
end;
$$;

revoke all on function public.save_episode(uuid, jsonb) from public, anon;
grant execute on function public.save_episode(uuid, jsonb) to authenticated;
