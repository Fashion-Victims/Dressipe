-- Bloque: A · Try-on virtual con Clothsy (US-12.2 / #22, US-12.1 / #21)
-- Responsable: nagicome03
--
-- Una fila por prenda y prueba (1 persona + 1 prenda por llamada a Clothsy).
-- Solo la Edge Function `tryon` (service_role) crea y actualiza filas; cada usuaria solo
-- puede leer las suyas. La imagen final se copia a `tryon-images/<user_id>/...` porque
-- Clothsy la borra a las 24 h.
--
-- Borrado: `delete-account` borra garments y outfits antes que tryons, así que las claves
-- ajenas usan `on delete cascade` / `set null` para no bloquear el borrado de la cuenta.

create table if not exists public.tryons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  garment_id uuid not null references public.garments(id) on delete cascade,
  outfit_id uuid references public.outfits(id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'ready', 'rejected', 'error')),
  -- Copia privada en tryon-images; obligatoria cuando ya no depende de Clothsy.
  image_path text check (image_path is null or split_part(image_path, '/', 1) = user_id::text),
  error_code text,
  -- Foto de cuerpo usada: permite reutilizar un resultado listo sin gastar otro crédito.
  body_photo_path text not null,
  idempotency_key text not null check (length(idempotency_key) between 8 and 128),
  -- true = llamada real a Clothsy (cuenta para el tope); false = modo simulado.
  live boolean not null default false,
  provider_job_id text,
  -- URL pública de Clothsy (24 h). Solo se usa mientras la copia privada no existe.
  provider_result_url text,
  provider_expires_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tryons_ready_has_image
    check (status <> 'ready' or image_path is not null or provider_result_url is not null)
);

create unique index if not exists tryons_idempotency_idx
  on public.tryons(user_id, idempotency_key, garment_id);
create index if not exists tryons_user_created_idx on public.tryons(user_id, created_at desc);
create index if not exists tryons_reuse_idx
  on public.tryons(user_id, garment_id, body_photo_path) where status = 'ready';
create index if not exists tryons_live_idx on public.tryons(live) where live;

alter table public.tryons enable row level security;

drop policy if exists tryons_select_own on public.tryons;
create policy tryons_select_own on public.tryons
  for select to authenticated using ((select auth.uid()) = user_id);

-- Sin políticas de escritura para authenticated: la app no puede crear, editar ni borrar
-- pruebas ni saltarse el tope. service_role (Edge Function) ignora la RLS.

drop trigger if exists tryons_set_updated_at on public.tryons;
create trigger tryons_set_updated_at
  before update on public.tryons
  for each row execute function public.set_updated_at();

grant select on public.tryons to authenticated;
grant all on public.tryons to service_role;

-- Tope atómico -----------------------------------------------------------------
-- El tope global de 90 créditos reales es fijo (el equipo tiene margen reservado por encima).
-- La Edge Function puede bajarlo (p_global_cap) y fija un límite por usuaria (p_user_cap).
-- Las pruebas rechazadas o con error no cuentan: Clothsy devuelve el crédito.

create or replace function public.a_start_tryons(
  p_user_id uuid,
  p_idempotency_key text,
  p_garment_ids uuid[],
  p_outfit_id uuid,
  p_body_photo_path text,
  p_live boolean,
  p_global_cap integer default 90,
  p_user_cap integer default 90
)
returns setof public.tryons
language plpgsql
security definer
set search_path = public
as $$
declare
  v_garment uuid;
  v_row public.tryons;
  v_needed integer := 0;
  v_used integer;
  v_global_cap integer := least(greatest(coalesce(p_global_cap, 90), 0), 90);
begin
  if p_idempotency_key is null or length(p_idempotency_key) not between 8 and 128 then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023';
  end if;
  if coalesce(array_length(p_garment_ids, 1), 0) not between 1 and 4 then
    raise exception 'INVALID_INPUT' using errcode = '22023';
  end if;
  if p_body_photo_path is null or split_part(p_body_photo_path, '/', 1) <> p_user_id::text then
    raise exception 'BODY_PHOTO_REQUIRED' using errcode = '22023';
  end if;
  if public.is_demo_user(p_user_id) then
    raise exception 'DEMO_READONLY' using errcode = '42501';
  end if;

  -- Serializa los inicios para que dos peticiones a la vez no superen el tope.
  perform pg_advisory_xact_lock(hashtext('public.a_start_tryons'));

  -- Prendas que necesitan una prueba nueva: ni repetición de esta clave ni resultado listo.
  select count(*) into v_needed
  from unnest(p_garment_ids) as g(id)
  where not exists (
      select 1 from public.tryons t
      where t.user_id = p_user_id and t.idempotency_key = p_idempotency_key and t.garment_id = g.id)
    and not exists (
      select 1 from public.tryons t
      where t.user_id = p_user_id and t.garment_id = g.id
        and t.body_photo_path = p_body_photo_path and t.status = 'ready'
        and t.image_path is not null);

  if p_live and v_needed > 0 then
    select count(*) into v_used from public.tryons
    where live and status not in ('rejected', 'error');
    if v_used + v_needed > v_global_cap then
      raise exception 'QUOTA_EXCEEDED' using errcode = 'P0001';
    end if;
    select count(*) into v_used from public.tryons
    where live and user_id = p_user_id and status not in ('rejected', 'error');
    if v_used + v_needed > coalesce(p_user_cap, v_global_cap) then
      raise exception 'QUOTA_EXCEEDED' using errcode = 'P0001';
    end if;
  end if;

  foreach v_garment in array p_garment_ids loop
    -- 1) Repetición de la misma petición: devolver lo ya creado.
    select * into v_row from public.tryons
    where user_id = p_user_id and idempotency_key = p_idempotency_key and garment_id = v_garment;
    if found then
      return next v_row;
      continue;
    end if;
    -- 2) Ya hay un resultado listo con la misma foto: reutilizarlo sin gastar crédito.
    select * into v_row from public.tryons
    where user_id = p_user_id and garment_id = v_garment
      and body_photo_path = p_body_photo_path and status = 'ready' and image_path is not null
    order by created_at desc
    limit 1;
    if found then
      return next v_row;
      continue;
    end if;
    -- 3) Prueba nueva.
    insert into public.tryons (
      user_id, garment_id, outfit_id, status, body_photo_path, idempotency_key, live
    )
    values (
      p_user_id, v_garment, p_outfit_id, 'pending', p_body_photo_path, p_idempotency_key, p_live
    )
    returning * into v_row;
    return next v_row;
  end loop;
end;
$$;

revoke all on function public.a_start_tryons(uuid, text, uuid[], uuid, text, boolean, integer, integer)
  from public, anon, authenticated;
grant execute on function public.a_start_tryons(uuid, text, uuid[], uuid, text, boolean, integer, integer)
  to service_role;
