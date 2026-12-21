-- Bloque: A · Nombre de usuaria y foto de perfil (US-16)
-- Responsable: nagicome03 (#90)
--
-- Cambios aditivos del contrato v1.1:
--   * profiles.display_name: nombre elegido en el alta y editable en el perfil (C lo usa en «Hoy»).
--   * profiles.avatar_path: foto de perfil privada en el bucket `avatars`, carpeta <user_id>/.
--   * handle_new_user() copia el nombre de los metadatos del alta (options.data.display_name),
--     así funciona aunque la cuenta necesite confirmar el correo antes de tener sesión.
--
-- La cuenta demo sigue siendo de solo lectura: 20261211100000_a_profiles_demo_readonly.sql
-- cubre la tabla y 20261210131000_shared_demo_storage.sql cubre la escritura en cualquier bucket.

alter table public.profiles
  add column if not exists display_name text,
  add column if not exists avatar_path text;

alter table public.profiles drop constraint if exists profiles_display_name_length;
alter table public.profiles
  add constraint profiles_display_name_length
  check (display_name is null or char_length(display_name) between 1 and 40);

alter table public.profiles drop constraint if exists profiles_avatar_path_own;
alter table public.profiles
  add constraint profiles_avatar_path_own
  check (avatar_path is null or avatar_path like user_id::text || '/%');

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested text := nullif(
    btrim(regexp_replace(coalesce(new.raw_user_meta_data ->> 'display_name', ''), '\s+', ' ', 'g')),
    ''
  );
begin
  insert into public.profiles (id, user_id, display_name)
  values (
    new.id,
    new.id,
    case when char_length(requested) <= 40 then requested else null end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Bucket privado de fotos de perfil ---------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists avatars_read_own on storage.objects;
create policy avatars_read_own on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_insert_own on storage.objects;
create policy avatars_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_update_own on storage.objects;
create policy avatars_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_delete_own on storage.objects;
create policy avatars_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
