-- 080_episode_photos.sql (AAI-021): private bucket, owner-only objects. Deleting goes through
-- the Storage API (Supabase blocks SQL deletes), so it is covered by the integration test.
begin;
select plan(13);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');
insert into public.episodes (id, user_id, started_at, timezone, severity) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', now(), 'UTC', 1),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', now(), 'UTC', 1);
insert into public.consents (user_id, consent_type, version) values
  ('11111111-1111-1111-1111-111111111111', 'health_data', 'v1'),
  ('11111111-1111-1111-1111-111111111111', 'photo_storage', 'v1'),
  ('22222222-2222-2222-2222-222222222222', 'health_data', 'v1');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end;
$$;

create function pg_temp.upload(path text) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values ('episode-photos', path);
$$;

select results_eq(
  $$ select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'episode-photos' $$,
  $$ values (false, 10485760::bigint, array['image/jpeg']) $$,
  'bucket is private, limited to 10 MB and JPEG'
);

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$
  select pg_temp.upload('11111111-1111-1111-1111-111111111111/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/p_o1.jpg')
$$, 'owner can add a photo to their episode');
select is((select count(*)::int from storage.objects where bucket_id = 'episode-photos'), 1,
  'owner reads own photo');
select throws_ok($$
  select pg_temp.upload('11111111-1111-1111-1111-111111111111/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/p.jpg')
$$, '42501', null, 'not under another user''s episode');
select throws_ok($$
  select pg_temp.upload('22222222-2222-2222-2222-222222222222/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/p.jpg')
$$, '42501', null, 'not into another user''s folder');
select throws_ok($$
  select pg_temp.upload('11111111-1111-1111-1111-111111111111/p.jpg')
$$, '42501', null, 'the path needs an episode');
select throws_ok($$
  select pg_temp.upload('11111111-1111-1111-1111-111111111111/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/x/p.jpg')
$$, '42501', null, 'no deeper folders');
select is_empty($$
  update storage.objects set name = name || '.old' where bucket_id = 'episode-photos' returning name
$$, 'photos cannot be overwritten or moved');

reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from storage.objects where bucket_id = 'episode-photos'), 0,
  'other user cannot read the photo');
select throws_ok($$
  select pg_temp.upload('22222222-2222-2222-2222-222222222222/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/p.jpg')
$$, '42501', null, 'no upload without photo consent');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'episode-photos'), 0,
  'anon cannot read photos');
select throws_ok($$
  select pg_temp.upload('11111111-1111-1111-1111-111111111111/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/q.jpg')
$$, '42501', null, 'anon cannot upload');

reset role;
select is(
  (select array_agg(cmd::text order by cmd::text) from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname like 'episode\_photos\_%'),
  array['DELETE', 'INSERT', 'SELECT'],
  'exactly the insert, select and delete policies exist'
);

select * from finish();
rollback;
