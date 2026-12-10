-- D: preserve the shared read-only demo, including SECURITY DEFINER writes.
-- The shared schema from dev is authoritative; do not redeploy the old PR-only copy.

grant select on public.inspirations to anon;
create policy d_demo_anon_read on public.inspirations
  for select to anon using (user_id = public.demo_user_id());
create policy d_demo_readonly_insert on public.inspirations
  as restrictive for insert to authenticated
  with check (not public.is_demo_user((select auth.uid())));
create policy d_demo_readonly_update on public.inspirations
  as restrictive for update to authenticated
  using (not public.is_demo_user((select auth.uid())))
  with check (not public.is_demo_user((select auth.uid())));
create policy d_demo_readonly_delete on public.inspirations
  as restrictive for delete to authenticated
  using (not public.is_demo_user((select auth.uid())));

grant select on public.looks to anon;
create policy d_demo_anon_read on public.looks
  for select to anon using (user_id = public.demo_user_id());
create policy d_demo_readonly_insert on public.looks
  as restrictive for insert to authenticated
  with check (not public.is_demo_user((select auth.uid())));
create policy d_demo_readonly_update on public.looks
  as restrictive for update to authenticated
  using (not public.is_demo_user((select auth.uid())))
  with check (not public.is_demo_user((select auth.uid())));
create policy d_demo_readonly_delete on public.looks
  as restrictive for delete to authenticated
  using (not public.is_demo_user((select auth.uid())));

create or replace function public.d_save_look(
  p_name text,
  p_garment_ids text[],
  p_assets jsonb,
  p_key text,
  p_outfit_id text default null
)
returns public.looks
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  previous public.looks;
  saved public.looks;
  owned integer;
  a jsonb;
begin
  if u is null then raise exception 'AUTH_REQUIRED'; end if;
  if public.is_demo_user(u) then raise exception 'DEMO_READ_ONLY'; end if;
  if p_key is null or length(p_key) not between 1 and 100
    or p_name is null or length(btrim(p_name)) not between 1 and 80
    or p_garment_ids is null or cardinality(p_garment_ids) not between 1 and 12
    or p_assets is null or jsonb_typeof(p_assets) <> 'array' or jsonb_array_length(p_assets) > 12
  then raise exception 'INVALID_INPUT'; end if;
  if (select count(distinct x) from unnest(p_garment_ids) x) <> cardinality(p_garment_ids) then
    raise exception 'INVALID_GARMENTS';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(u::text || ':' || p_key, 0));
  select * into previous from public.looks where user_id = u and idempotency_key = p_key;
  if found then
    if previous.name <> btrim(p_name)
      or previous.outfit_id is distinct from p_outfit_id
      or previous.assets <> p_assets
      or not (previous.garment_ids @> p_garment_ids and previous.garment_ids <@ p_garment_ids)
    then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
    return previous;
  end if;

  for a in select value from jsonb_array_elements(p_assets) loop
    if jsonb_typeof(a) <> 'object'
      or a->>'bucket' is null
      or a->>'path' is null
      or a->>'bucket' not in ('inspiration-images', 'look-images', 'garment-images', 'tryon-images', 'body-photos')
      or left(a->>'path', length(u::text) + 1) <> u::text || '/'
      or a->>'path' ~ '(^/|\.\.|[%\\?:#])'
    then raise exception 'FORBIDDEN_ASSET'; end if;
  end loop;

  if to_regclass('public.garments') is null then raise exception 'WARDROBE_NOT_READY'; end if;
  execute 'select count(*) from public.garments g where g.user_id = $1 and g.id::text = any($2)
    and g.status = ''ready'' and coalesce(to_jsonb(g)->>''archived'', ''false'') <> ''true'''
    into owned using u, p_garment_ids;
  if owned <> cardinality(p_garment_ids) then raise exception 'INVALID_GARMENTS'; end if;

  if p_outfit_id is not null then
    if to_regclass('public.outfits') is null then raise exception 'OUTFITS_NOT_READY'; end if;
    execute 'select count(*) from public.outfits where user_id = $1 and id::text = $2'
      into owned using u, p_outfit_id;
    if owned <> 1 then raise exception 'INVALID_OUTFIT'; end if;
  end if;

  insert into public.looks(user_id, name, outfit_id, garment_ids, assets, idempotency_key)
  values (u, btrim(p_name), p_outfit_id, p_garment_ids, p_assets, p_key)
  returning * into saved;
  return saved;
end;
$$;

revoke all on function public.d_save_look(text, text[], jsonb, text, text) from public, anon;
grant execute on function public.d_save_look(text, text[], jsonb, text, text) to authenticated;
