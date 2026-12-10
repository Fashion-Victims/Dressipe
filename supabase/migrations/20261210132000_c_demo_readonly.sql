-- Bloque: C · Demo compartido y solo lectura
-- Responsable: cdecaprio (US-00.5 / #6)
--
-- El esquema C y su RPC viven en 20261210123000_c_outfits_history.sql. Esta migración
-- añade la capa demo compartida sin tocar las políticas de las demás usuarias:
--   * lectura anónima de los outfits, piezas e historial del usuario demo;
--   * la cuenta demo autenticada no puede crear, editar ni borrar filas de C.
--
-- Las políticas RESTRICTIVE se combinan con AND con las permisivas existentes. Así el
-- bloque demo queda protegido aunque una política futura permita escribir a cualquier
-- usuario autenticado.

-- Lectura anónima del demo ----------------------------------------------------

grant select on public.outfits to anon;
grant select on public.outfit_items to anon;
grant select on public.wear_events to anon;
grant select on public.wear_event_items to anon;

drop policy if exists demo_anon_select on public.outfits;
create policy demo_anon_select
on public.outfits
for select
to anon
using (user_id = public.demo_user_id());

drop policy if exists demo_anon_select on public.outfit_items;
create policy demo_anon_select
on public.outfit_items
for select
to anon
using (
  exists (
    select 1
    from public.outfits o
    where o.id = outfit_items.outfit_id
      and o.user_id = public.demo_user_id()
  )
);

drop policy if exists demo_anon_select on public.wear_events;
create policy demo_anon_select
on public.wear_events
for select
to anon
using (user_id = public.demo_user_id());

drop policy if exists demo_anon_select on public.wear_event_items;
create policy demo_anon_select
on public.wear_event_items
for select
to anon
using (
  exists (
    select 1
    from public.wear_events e
    where e.id = wear_event_items.event_id
      and e.user_id = public.demo_user_id()
  )
);

-- La cuenta demo no escribe en las tablas de C --------------------------------

drop policy if exists demo_readonly_insert on public.outfits;
create policy demo_readonly_insert
on public.outfits
as restrictive
for insert
to authenticated
with check (not public.is_demo_user((select auth.uid())));

drop policy if exists demo_readonly_update on public.outfits;
create policy demo_readonly_update
on public.outfits
as restrictive
for update
to authenticated
using (not public.is_demo_user((select auth.uid())))
with check (not public.is_demo_user((select auth.uid())));

drop policy if exists demo_readonly_delete on public.outfits;
create policy demo_readonly_delete
on public.outfits
as restrictive
for delete
to authenticated
using (not public.is_demo_user((select auth.uid())));

drop policy if exists demo_readonly_insert on public.outfit_items;
create policy demo_readonly_insert
on public.outfit_items
as restrictive
for insert
to authenticated
with check (not public.is_demo_user((select auth.uid())));

drop policy if exists demo_readonly_update on public.outfit_items;
create policy demo_readonly_update
on public.outfit_items
as restrictive
for update
to authenticated
using (not public.is_demo_user((select auth.uid())))
with check (not public.is_demo_user((select auth.uid())));

drop policy if exists demo_readonly_delete on public.outfit_items;
create policy demo_readonly_delete
on public.outfit_items
as restrictive
for delete
to authenticated
using (not public.is_demo_user((select auth.uid())));

drop policy if exists demo_readonly_insert on public.wear_events;
create policy demo_readonly_insert
on public.wear_events
as restrictive
for insert
to authenticated
with check (not public.is_demo_user((select auth.uid())));

drop policy if exists demo_readonly_update on public.wear_events;
create policy demo_readonly_update
on public.wear_events
as restrictive
for update
to authenticated
using (not public.is_demo_user((select auth.uid())))
with check (not public.is_demo_user((select auth.uid())));

drop policy if exists demo_readonly_delete on public.wear_events;
create policy demo_readonly_delete
on public.wear_events
as restrictive
for delete
to authenticated
using (not public.is_demo_user((select auth.uid())));

drop policy if exists demo_readonly_insert on public.wear_event_items;
create policy demo_readonly_insert
on public.wear_event_items
as restrictive
for insert
to authenticated
with check (not public.is_demo_user((select auth.uid())));

drop policy if exists demo_readonly_update on public.wear_event_items;
create policy demo_readonly_update
on public.wear_event_items
as restrictive
for update
to authenticated
using (not public.is_demo_user((select auth.uid())))
with check (not public.is_demo_user((select auth.uid())));

drop policy if exists demo_readonly_delete on public.wear_event_items;
create policy demo_readonly_delete
on public.wear_event_items
as restrictive
for delete
to authenticated
using (not public.is_demo_user((select auth.uid())));

-- El RPC es SECURITY DEFINER, así que también necesita el guard explícito.
-- Se recrea la misma lógica de 20261210123000_c_outfits_history.sql añadiendo la
-- comprobación de demo justo después de resolver la usuaria.

create or replace function public.c_mark_outfit_worn(p_outfit_id uuid, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  u uuid := auth.uid();
  prev public.wear_events;
  ev public.wear_events;
  ids uuid[];
  active integer;
begin
  if u is null then raise exception 'AUTH_REQUIRED'; end if;
  if public.is_demo_user(u) then raise exception 'DEMO_READ_ONLY'; end if;
  if p_key is null or length(p_key) not between 1 and 100 then raise exception 'INVALID_INPUT'; end if;
  perform 1 from public.outfits where id = p_outfit_id and user_id = u;
  if not found then raise exception 'INVALID_OUTFIT'; end if;

  perform pg_advisory_xact_lock(hashtextextended(u::text || ':' || p_key, 0));
  select * into prev from public.wear_events where user_id = u and idempotency_key = p_key;
  if found then
    if prev.outfit_id <> p_outfit_id then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
    return jsonb_build_object('event_id', prev.id, 'outfit_id', prev.outfit_id, 'occurred_at', prev.occurred_at, 'replayed', true);
  end if;

  select array_agg(oi.garment_id) into ids from public.outfit_items oi where oi.outfit_id = p_outfit_id;
  if ids is null or cardinality(ids) = 0 then raise exception 'INVALID_OUTFIT'; end if;
  select count(*) into active
  from public.outfit_items oi
  join public.garments g on g.id = oi.garment_id
  where oi.outfit_id = p_outfit_id
    and g.user_id = u
    and g.status = 'ready'
    and not g.archived;
  if active <> cardinality(ids) then raise exception 'INVALID_GARMENTS'; end if;

  insert into public.wear_events(user_id, outfit_id, idempotency_key)
  values (u, p_outfit_id, p_key)
  returning * into ev;
  insert into public.wear_event_items(event_id, garment_id)
  select ev.id, unnest(ids);
  update public.outfits set worn_count = worn_count + 1, updated_at = now() where id = p_outfit_id;

  return jsonb_build_object(
    'event_id', ev.id,
    'outfit_id', ev.outfit_id,
    'occurred_at', ev.occurred_at,
    'replayed', false,
    'garment_ids', to_jsonb(ids)
  );
end;
$$;

revoke all on function public.c_mark_outfit_worn(uuid, text) from public, anon;
grant execute on function public.c_mark_outfit_worn(uuid, text) to authenticated;
