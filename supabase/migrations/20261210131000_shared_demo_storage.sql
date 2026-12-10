-- Bloque: shared · Almacenamiento privado y demo de solo lectura
-- Responsable: cdecaprio (US-00.5 / #6)
--
-- Los cinco buckets ya los crean las migraciones de A, B y D. Esta migración solo
-- garantiza que existan en un stack local recién creado y añade la política base común:
--   * una persona anónima puede leer únicamente la carpeta del usuario demo;
--   * la cuenta demo autenticada puede leer, pero no escribir en ningún bucket.
--
-- Las políticas de escritura RESTRICTIVE se combinan con AND con las políticas
-- permisivas de cada dominio, así que no es necesario reescribir las de A/B/D.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('body-photos',        'body-photos',        false, 4194304, array['image/jpeg', 'image/png', 'image/webp']),
  ('tryon-images',       'tryon-images',       false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('garment-images',     'garment-images',     false, 4194304, array['image/jpeg', 'image/png', 'image/webp']),
  ('inspiration-images', 'inspiration-images', false, 4194304, array['image/jpeg', 'image/png', 'image/webp']),
  ('look-images',        'look-images',        false, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Lectura anónima del demo ----------------------------------------------------

drop policy if exists dressipe_demo_assets_select on storage.objects;
create policy dressipe_demo_assets_select
on storage.objects
for select
to anon
using (
  bucket_id in (
    'body-photos',
    'tryon-images',
    'garment-images',
    'inspiration-images',
    'look-images'
  )
  and public.is_demo_path(name)
);

-- La cuenta demo no escribe en storage ---------------------------------------

drop policy if exists dressipe_demo_assets_insert on storage.objects;
create policy dressipe_demo_assets_insert
on storage.objects
as restrictive
for insert
to authenticated
with check (not public.is_demo_user((select auth.uid())));

drop policy if exists dressipe_demo_assets_update on storage.objects;
create policy dressipe_demo_assets_update
on storage.objects
as restrictive
for update
to authenticated
using (not public.is_demo_user((select auth.uid())))
with check (not public.is_demo_user((select auth.uid())));

drop policy if exists dressipe_demo_assets_delete on storage.objects;
create policy dressipe_demo_assets_delete
on storage.objects
as restrictive
for delete
to authenticated
using (not public.is_demo_user((select auth.uid())));
