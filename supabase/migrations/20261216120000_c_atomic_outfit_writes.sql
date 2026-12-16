-- Bloque C · US-10.2 (#51)
-- Escrituras atómicas de outfit + outfit_items. Antes el adaptador hacía varias
-- peticiones y compensaba; una RPC por operación garantiza que no queden padres
-- vacíos ni composiciones a medias. El historial de uso sigue en c_mark_outfit_worn.

create or replace function public.c_save_outfit(
  p_id uuid,
  p_occasion text,
  p_explanation text,
  p_garment_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  u uuid := auth.uid();
  o public.outfits;
  n integer;
begin
  if u is null then raise exception 'AUTH_REQUIRED'; end if;
  if public.is_demo_user(u) then raise exception 'DEMO_READ_ONLY'; end if;
  if p_id is null then raise exception 'INVALID_INPUT'; end if;
  if p_occasion is null or length(btrim(p_occasion)) not between 1 and 60 then
    raise exception 'INVALID_INPUT';
  end if;
  if p_explanation is not null and length(p_explanation) > 600 then
    raise exception 'INVALID_INPUT';
  end if;
  if p_garment_ids is null or cardinality(p_garment_ids) = 0 or cardinality(p_garment_ids) > 8 then
    raise exception 'INVALID_INPUT';
  end if;
  if (select count(distinct id) from unnest(p_garment_ids) as id) <> cardinality(p_garment_ids) then
    raise exception 'INVALID_INPUT';
  end if;

  select count(*)
    into n
    from public.garments g
   where g.id = any(p_garment_ids)
     and g.user_id = u
     and g.status = 'ready'
     and not coalesce(g.archived, false);
  if n <> cardinality(p_garment_ids) then raise exception 'INVALID_GARMENTS'; end if;

  insert into public.outfits(id, user_id, occasion, explanation)
  values (p_id, u, btrim(p_occasion), coalesce(p_explanation, ''))
  returning * into o;

  insert into public.outfit_items(outfit_id, garment_id)
  select o.id, unnest(p_garment_ids);

  return jsonb_build_object(
    'id', o.id,
    'userId', o.user_id,
    'garmentIds', to_jsonb(p_garment_ids),
    'occasion', o.occasion,
    'explanation', o.explanation,
    'wornCount', o.worn_count
  );
end;
$$;

create or replace function public.c_replace_garment(
  p_outfit_id uuid,
  p_from_garment_id uuid,
  p_to_garment_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  u uuid := auth.uid();
  o public.outfits;
  ids uuid[];
begin
  if u is null then raise exception 'AUTH_REQUIRED'; end if;
  if public.is_demo_user(u) then raise exception 'DEMO_READ_ONLY'; end if;
  if p_from_garment_id is null or p_to_garment_id is null or p_from_garment_id = p_to_garment_id then
    raise exception 'INVALID_INPUT';
  end if;

  select * into o from public.outfits where id = p_outfit_id and user_id = u;
  if not found then raise exception 'INVALID_OUTFIT'; end if;

  select array_agg(garment_id) into ids from public.outfit_items where outfit_id = o.id;
  if ids is null or not (p_from_garment_id = any(ids)) then raise exception 'INVALID_INPUT'; end if;
  if p_to_garment_id = any(ids) then raise exception 'INVALID_INPUT'; end if;

  perform 1
    from public.garments g
   where g.id = p_to_garment_id
     and g.user_id = u
     and g.status = 'ready'
     and not coalesce(g.archived, false);
  if not found then raise exception 'INVALID_GARMENTS'; end if;

  delete from public.outfit_items
   where outfit_id = o.id and garment_id = p_from_garment_id;
  insert into public.outfit_items(outfit_id, garment_id)
  values (o.id, p_to_garment_id);

  select array_agg(garment_id order by garment_id) into ids
    from public.outfit_items where outfit_id = o.id;

  return jsonb_build_object(
    'id', o.id,
    'userId', o.user_id,
    'garmentIds', to_jsonb(ids),
    'occasion', o.occasion,
    'explanation', o.explanation,
    'wornCount', o.worn_count
  );
end;
$$;

revoke all on function public.c_save_outfit(uuid, text, text, uuid[]) from public, anon;
grant execute on function public.c_save_outfit(uuid, text, text, uuid[]) to authenticated, service_role;

revoke all on function public.c_replace_garment(uuid, uuid, uuid) from public, anon;
grant execute on function public.c_replace_garment(uuid, uuid, uuid) to authenticated, service_role;
