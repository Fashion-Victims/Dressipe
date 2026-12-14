create table if not exists public.inspirations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  asset jsonb not null,
  pieces jsonb not null check (jsonb_typeof(pieces) = 'array' and jsonb_array_length(pieces) between 1 and 12),
  created_at timestamptz not null default now()
);

create table if not exists public.looks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  outfit_id text,
  garment_ids text[] not null check (cardinality(garment_ids) between 1 and 12),
  assets jsonb not null default '[]'::jsonb check (jsonb_typeof(assets) = 'array' and jsonb_array_length(assets) <= 12),
  idempotency_key text not null check (length(idempotency_key) between 1 and 100),
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

create index if not exists d_inspirations_owner on public.inspirations(user_id, created_at desc);
create index if not exists d_looks_owner on public.looks(user_id, created_at desc);

alter table public.inspirations enable row level security;
alter table public.looks enable row level security;

drop policy if exists d_inspirations_read on public.inspirations;
create policy d_inspirations_read on public.inspirations
  for select to authenticated using (user_id = auth.uid());

drop policy if exists d_inspirations_insert on public.inspirations;
create policy d_inspirations_insert on public.inspirations
  for insert to authenticated with check (
    user_id = auth.uid()
    and asset->>'bucket' = 'inspiration-images'
    and left(asset->>'path', length(auth.uid()::text) + 1) = auth.uid()::text || '/'
    and asset->>'path' !~ '(\.\.|[%\\])'
  );

drop policy if exists d_inspirations_delete on public.inspirations;
create policy d_inspirations_delete on public.inspirations
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists d_looks_read on public.looks;
create policy d_looks_read on public.looks
  for select to authenticated using (user_id = auth.uid());

drop policy if exists d_looks_delete on public.looks;
create policy d_looks_delete on public.looks
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, delete on public.inspirations to authenticated;
grant select, delete on public.looks to authenticated;
revoke insert, update on public.looks from authenticated, anon;
revoke all on public.inspirations, public.looks from anon;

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

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('inspiration-images', 'inspiration-images', false, 4194304, array['image/jpeg', 'image/png', 'image/webp']),
  ('look-images', 'look-images', false, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists d_images_read on storage.objects;
create policy d_images_read on storage.objects
  for select to authenticated
  using (
    bucket_id in ('inspiration-images', 'look-images')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists d_images_insert on storage.objects;
create policy d_images_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('inspiration-images', 'look-images')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists d_images_delete on storage.objects;
create policy d_images_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('inspiration-images', 'look-images')
    and (storage.foldername(name))[1] = auth.uid()::text
  );
