-- Bloque: A · Perfil demo de solo lectura
-- Responsable: nagicome03 (US-01.2 / #11)
--
-- El perfil del usuario demo compartido (public.demo_user_id()) se puede leer pero no
-- crear, editar ni borrar desde la Data API. Así ninguna visitante cambia el estilo, la
-- ciudad, el consentimiento o la foto que ven las demás. Storage ya está cubierto por
-- 20261210131000_shared_demo_storage.sql (incluye body-photos y tryon-images).
--
-- Las políticas RESTRICTIVE se combinan con AND con las permisivas *_own de
-- 20261210120000_a_profiles.sql, igual que en 20261210132000_c_demo_readonly.sql.

drop policy if exists demo_readonly_insert on public.profiles;
create policy demo_readonly_insert
on public.profiles
as restrictive
for insert
to authenticated
with check (not public.is_demo_user((select auth.uid())));

drop policy if exists demo_readonly_update on public.profiles;
create policy demo_readonly_update
on public.profiles
as restrictive
for update
to authenticated
using (not public.is_demo_user((select auth.uid())))
with check (not public.is_demo_user((select auth.uid())));

drop policy if exists demo_readonly_delete on public.profiles;
create policy demo_readonly_delete
on public.profiles
as restrictive
for delete
to authenticated
using (not public.is_demo_user((select auth.uid())));
