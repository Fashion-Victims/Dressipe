create table if not exists public.garments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text,
  image_path text not null,
  category text not null check (category in ('top', 'bottom', 'dress', 'outerwear', 'shoes', 'bag', 'accessory')),
  colors text[] not null default '{}',
  seasons text[] not null default '{}',
  style_tags text[] not null default '{}',
  tryonable boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'ready', 'error')),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists garments_user_id_idx on public.garments(user_id);
create index if not exists garments_user_created_idx on public.garments(user_id, created_at desc);

alter table public.garments enable row level security;

drop policy if exists garments_select_own on public.garments;
create policy garments_select_own on public.garments
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists garments_insert_own on public.garments;
create policy garments_insert_own on public.garments
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists garments_update_own on public.garments;
create policy garments_update_own on public.garments
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists garments_delete_own on public.garments;
create policy garments_delete_own on public.garments
  for delete to authenticated using (auth.uid() = user_id);

drop trigger if exists garments_set_updated_at on public.garments;
create trigger garments_set_updated_at
  before update on public.garments
  for each row execute function public.set_updated_at();
