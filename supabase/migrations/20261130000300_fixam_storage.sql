-- ===========================================================================
-- FixAm — 0004 Storage
--
-- Path convention (folder 1 is always the uploader's uid):
--   avatars/<uid>/avatar.jpg          public
--   portfolio/<artisan_id>/a.jpg      public
--   job-photos/<uid>/<job_id>/a.jpg   private, participants only
--   kyc/<uid>/id.pdf                  private, owner only
-- ===========================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars',    'avatars',    true,  5242880,  array['image/png','image/jpeg','image/webp']),
  ('portfolio',  'portfolio',  true,  10485760, array['image/png','image/jpeg','image/webp']),
  ('job-photos', 'job-photos', false, 10485760, array['image/png','image/jpeg','image/webp']),
  ('kyc',        'kyc',        false, 10485760, array['image/png','image/jpeg','image/webp','application/pdf'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- avatars: public read, owner write
-- ---------------------------------------------------------------------------
drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'avatars');

drop policy if exists "avatars_own_insert" on storage.objects;
create policy "avatars_own_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists "avatars_own_update" on storage.objects;
create policy "avatars_own_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1])
  with check (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists "avatars_own_delete" on storage.objects;
create policy "avatars_own_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);

-- ---------------------------------------------------------------------------
-- portfolio: public read, owning artisan writes
-- ---------------------------------------------------------------------------
drop policy if exists "portfolio_public_read" on storage.objects;
create policy "portfolio_public_read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'portfolio');

drop policy if exists "portfolio_artisan_write" on storage.objects;
create policy "portfolio_artisan_write" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'portfolio'
    and exists (select 1 from public.artisans a where a.user_id = auth.uid())
  );

drop policy if exists "portfolio_artisan_update" on storage.objects;
create policy "portfolio_artisan_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'portfolio'
    and exists (select 1 from public.artisans a where a.user_id = auth.uid())
  )
  with check (
    bucket_id = 'portfolio'
    and exists (select 1 from public.artisans a where a.user_id = auth.uid())
  );

drop policy if exists "portfolio_artisan_delete" on storage.objects;
create policy "portfolio_artisan_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'portfolio'
    and exists (select 1 from public.artisans a where a.user_id = auth.uid())
  );

-- ---------------------------------------------------------------------------
-- job-photos: participants read, uploader writes
-- ---------------------------------------------------------------------------
drop policy if exists "job_photos_participants_read" on storage.objects;
create policy "job_photos_participants_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'job-photos'
    and (
      auth.uid()::text = (storage.foldername(name))[1]
      or exists (
        select 1 from public.jobs j
        join public.artisans a on a.id = j.artisan_id
        where j.id::text = (storage.foldername(name))[2]
          and (j.customer_id = auth.uid() or a.user_id = auth.uid())
      )
    )
  );

drop policy if exists "job_photos_owner_write" on storage.objects;
create policy "job_photos_owner_write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'job-photos' and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists "job_photos_owner_delete" on storage.objects;
create policy "job_photos_owner_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'job-photos' and auth.uid()::text = (storage.foldername(name))[1]);

-- ---------------------------------------------------------------------------
-- kyc: owner only (admins read through the service role)
-- ---------------------------------------------------------------------------
drop policy if exists "kyc_own" on storage.objects;
create policy "kyc_own" on storage.objects
  for all to authenticated
  using (bucket_id = 'kyc' and auth.uid()::text = (storage.foldername(name))[1])
  with check (bucket_id = 'kyc' and auth.uid()::text = (storage.foldername(name))[1]);
