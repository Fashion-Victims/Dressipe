-- Bloque: C · Cupo de propuestas por usuaria (M2 de la auditoría técnica)
-- Responsable: cdecaprio/Loverry · US-10.1 (#50) · edge function `suggest-outfits`
--
-- `suggest-outfits` llama a la LLM y hasta ahora no limitaba las peticiones de cada
-- usuaria: cualquier sesión con la publishable key podía disparar costes ilimitados.
-- `suggest_requests` guarda una fila por propuesta generada dentro de una ventana de
-- 24 h y `c_suggest_quota` levanta `QUOTA_EXCEEDED` (errcode P0001) al superar el
-- tope, con el mismo patrón que `a_start_tryons` en 20261214120000_a_tryons.sql.
--
-- La usuaria demo no consume cupo: es una cuenta pública compartida y agotar el tope
-- dejaría el demo sin propuestas para todo el mundo.

create table if not exists public.suggest_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  requested_at timestamptz not null default now()
);

create index if not exists suggest_requests_user_requested_idx
  on public.suggest_requests (user_id, requested_at desc);

comment on table public.suggest_requests is
  'Una fila por propuesta de suggest-outfits dentro de la ventana de 24 h.';

-- RLS sin políticas y sin GRANT: el acceso directo queda denegado y solo puede
-- leer/escribir la RPC security definer de abajo, que corre como su propietaria.
alter table public.suggest_requests enable row level security;
revoke all on table public.suggest_requests from anon, authenticated;

create or replace function public.c_suggest_quota(p_user_id uuid, p_user_cap integer default 30)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_used integer;
begin
  if p_user_id is null or coalesce(p_user_cap, 0) < 1 then
    raise exception 'INVALID_INPUT' using errcode = '22023';
  end if;

  -- Serializa las peticiones de la misma usuaria: dos a la vez no pasan el tope.
  perform pg_advisory_xact_lock(hashtext('public.c_suggest_quota.' || p_user_id::text));

  -- La ventana es de 24 h; lo más antiguo se purga en cada llamada.
  delete from public.suggest_requests where requested_at < now() - interval '24 hours';

  if public.is_demo_user(p_user_id) then
    return 0; -- La demo no consume cupo.
  end if;

  select count(*)::integer into v_used
  from public.suggest_requests
  where user_id = p_user_id;

  if v_used >= p_user_cap then
    raise exception 'QUOTA_EXCEEDED' using errcode = 'P0001';
  end if;

  insert into public.suggest_requests (user_id) values (p_user_id);
  return v_used + 1;
end;
$$;

comment on function public.c_suggest_quota(uuid, integer) is
  'Consume una propuesta de la ventana de 24 h; QUOTA_EXCEEDED (P0001) al llegar al tope.';

grant execute on function public.c_suggest_quota(uuid, integer) to authenticated, service_role;
