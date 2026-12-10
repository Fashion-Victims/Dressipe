-- Bloque: shared · Base Supabase
-- Responsable: cdecaprio (US-00.5 / #6)
--
-- Constantes y helpers compartidos por los cuatro dominios. El entorno demo es de solo
-- lectura: las políticas de escritura excluyen siempre al usuario demo. El UUID debe
-- coincidir con supabase/seed.sql y con el que documenta supabase/README.md.
--
-- `set_updated_at()` pertenece a A (20261210120000_a_profiles.sql); aquí no se redefine.

create or replace function public.demo_user_id()
returns uuid
language sql
immutable
parallel safe
set search_path = ''
as $$
  select '00000000-0000-4000-8000-000000000001'::uuid;
$$;

comment on function public.demo_user_id() is
  'Usuario de demostración común. Su contenido es de solo lectura para anon y authenticated.';

create or replace function public.is_demo_user(p_user_id uuid)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select p_user_id = public.demo_user_id();
$$;

comment on function public.is_demo_user(uuid) is
  'Devuelve true para el usuario demo compartido.';

create or replace function public.is_demo_path(p_name text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(split_part(p_name, '/', 1) = public.demo_user_id()::text, false);
$$;

comment on function public.is_demo_path(text) is
  'Comprueba si una ruta de storage pertenece a la carpeta del usuario demo.';

-- Solo los roles expuestos por la Data API ejecutan estos helpers; no concedemos
-- escritura ni acceso a otras funciones internas.
grant execute on function public.demo_user_id() to anon, authenticated, service_role;
grant execute on function public.is_demo_user(uuid) to anon, authenticated, service_role;
grant execute on function public.is_demo_path(text) to anon, authenticated, service_role;
