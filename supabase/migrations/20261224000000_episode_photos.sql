-- AAI-021: private bucket for episode photos, path {user_id}/{episode_id}/{file}.jpg.
-- storage.objects has Row Level Security (deny by default); these policies are owner-only.
-- The app strips all image metadata before uploading (packages/core/src/jpeg.ts).
-- Deleting rows doesn't delete files: objects are removed through the Storage API by the app
-- (episode deletion) and by the delete-account function (account deletion).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('episode-photos', 'episode-photos', false, 10485760, array['image/jpeg']);

-- Uploading needs the user's own folder, their own episode and both consents.
create policy episode_photos_owner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'episode-photos'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9_-]{1,80}\.jpg$'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.episodes e
      where e.id::text = (storage.foldername(objects.name))[2]
        and e.user_id = (select auth.uid())
    )
    and public.has_consent('health_data')
    and public.has_consent('photo_storage')
  );

-- Reading and deleting need only the user's own folder, so they still work after consent is
-- withdrawn and for a photo left behind by an episode deleted outside the app.
create policy episode_photos_owner_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'episode-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy episode_photos_owner_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'episode-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- No update policy: a stored photo is never overwritten or moved.
