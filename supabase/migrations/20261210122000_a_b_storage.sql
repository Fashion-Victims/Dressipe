insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('garment-images', 'garment-images', false, 4194304, array['image/jpeg', 'image/png', 'image/webp']),
  ('body-photos', 'body-photos', false, 4194304, array['image/jpeg', 'image/png', 'image/webp']),
  ('tryon-images', 'tryon-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists garment_images_read_own on storage.objects;
create policy garment_images_read_own on storage.objects
  for select to authenticated
  using (bucket_id = 'garment-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists garment_images_insert_own on storage.objects;
create policy garment_images_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'garment-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists garment_images_update_own on storage.objects;
create policy garment_images_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'garment-images' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'garment-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists garment_images_delete_own on storage.objects;
create policy garment_images_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'garment-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists body_photos_read_own on storage.objects;
create policy body_photos_read_own on storage.objects
  for select to authenticated
  using (bucket_id = 'body-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists body_photos_insert_own on storage.objects;
create policy body_photos_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'body-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists body_photos_update_own on storage.objects;
create policy body_photos_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'body-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'body-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists body_photos_delete_own on storage.objects;
create policy body_photos_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'body-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists tryon_images_read_own on storage.objects;
create policy tryon_images_read_own on storage.objects
  for select to authenticated
  using (bucket_id = 'tryon-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists tryon_images_insert_own on storage.objects;
create policy tryon_images_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'tryon-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists tryon_images_update_own on storage.objects;
create policy tryon_images_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'tryon-images' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'tryon-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists tryon_images_delete_own on storage.objects;
create policy tryon_images_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'tryon-images' and (storage.foldername(name))[1] = auth.uid()::text);
