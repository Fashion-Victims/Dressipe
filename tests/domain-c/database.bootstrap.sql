-- Disposable PostgreSQL harness only. Never deploy this file.
-- Replica mínima de las partes de A/B que C necesita para probar sus migraciones reales.
create role anon;
create role service_role;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth, public to authenticated, anon, service_role;
grant execute on function auth.uid() to authenticated, anon, service_role;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles(
  id uuid primary key references auth.users(id),
  user_id uuid unique references auth.users(id),
  style_tags text[] not null default '{}',
  city jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy profiles_select_own on public.profiles
  for select to authenticated using (user_id = auth.uid());
grant select on public.profiles to authenticated;

create table public.garments(
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  name text,
  image_path text,
  category text not null,
  colors text[] not null default '{}',
  seasons text[] not null default '{}',
  style_tags text[] not null default '{}',
  tryonable boolean not null default true,
  status text not null default 'ready',
  archived boolean not null default false
);
alter table public.garments enable row level security;
create policy garments_all_own on public.garments
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.garments to authenticated;

insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000011'),
  ('00000000-0000-4000-8000-000000000012');

insert into public.garments (id, user_id, name, category, status, archived) values
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000011', 'Top A', 'top', 'ready', false),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000011', 'Bottom A', 'bottom', 'ready', false),
  ('00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000011', 'Shoes A', 'shoes', 'ready', false),
  ('00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000011', 'Archived A', 'top', 'ready', true),
  ('00000000-0000-4000-8000-000000000105', '00000000-0000-4000-8000-000000000012', 'Top B', 'top', 'ready', false);
