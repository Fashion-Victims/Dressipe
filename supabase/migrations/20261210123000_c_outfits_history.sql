create table if not exists public.outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  occasion text,
  explanation text,
  worn_count integer not null default 0 check (worn_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.outfit_items (
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  garment_id uuid not null references public.garments(id) on delete cascade,
  primary key (outfit_id, garment_id)
);

create table if not exists public.wear_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  outfit_id uuid not null,
  occurred_at timestamptz not null default now(),
  idempotency_key text not null check (length(idempotency_key) between 1 and 100),
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

create table if not exists public.wear_event_items (
  event_id uuid not null references public.wear_events(id) on delete cascade,
  garment_id uuid not null,
  primary key (event_id, garment_id)
);

create index if not exists outfits_user_created_idx on public.outfits(user_id, created_at desc);
create index if not exists outfit_items_garment_idx on public.outfit_items(garment_id);
create index if not exists wear_events_user_occurred_idx on public.wear_events(user_id, occurred_at desc);
create index if not exists wear_event_items_garment_idx on public.wear_event_items(garment_id);

alter table public.outfits enable row level security;
alter table public.outfit_items enable row level security;
alter table public.wear_events enable row level security;
alter table public.wear_event_items enable row level security;

drop policy if exists outfits_select_own on public.outfits;
create policy outfits_select_own on public.outfits
  for select to authenticated using (user_id = auth.uid());

drop policy if exists outfits_insert_own on public.outfits;
create policy outfits_insert_own on public.outfits
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists outfits_update_own on public.outfits;
create policy outfits_update_own on public.outfits
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists outfits_delete_own on public.outfits;
create policy outfits_delete_own on public.outfits
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists outfit_items_select_own on public.outfit_items;
create policy outfit_items_select_own on public.outfit_items
  for select to authenticated
  using (exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = auth.uid()));

drop policy if exists outfit_items_insert_own on public.outfit_items;
create policy outfit_items_insert_own on public.outfit_items
  for insert to authenticated
  with check (
    exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = auth.uid())
    and exists (select 1 from public.garments g where g.id = garment_id and g.user_id = auth.uid())
  );

drop policy if exists outfit_items_delete_own on public.outfit_items;
create policy outfit_items_delete_own on public.outfit_items
  for delete to authenticated
  using (exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = auth.uid()));

drop policy if exists wear_events_select_own on public.wear_events;
create policy wear_events_select_own on public.wear_events
  for select to authenticated using (user_id = auth.uid());

drop policy if exists wear_event_items_select_own on public.wear_event_items;
create policy wear_event_items_select_own on public.wear_event_items
  for select to authenticated
  using (exists (select 1 from public.wear_events e where e.id = event_id and e.user_id = auth.uid()));

drop trigger if exists outfits_set_updated_at on public.outfits;
create trigger outfits_set_updated_at
  before update on public.outfits
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.outfits to authenticated;
grant select, insert, delete on public.outfit_items to authenticated;
grant select on public.wear_events to authenticated;
grant select on public.wear_event_items to authenticated;
revoke all on public.outfits, public.outfit_items, public.wear_events, public.wear_event_items from anon;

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
