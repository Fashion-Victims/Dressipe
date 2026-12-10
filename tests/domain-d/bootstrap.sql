-- Disposable PostgreSQL harness only. Never deploy this file.
create role anon;
create role service_role;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth,public to authenticated,anon;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql immutable as $$
  select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1]
$$;
grant usage on schema storage to authenticated;
grant select,insert,delete on storage.objects to authenticated;
insert into auth.users values('00000000-0000-4000-8000-000000000011'),('00000000-0000-4000-8000-000000000012');
create table public.garments(id text primary key,user_id uuid,category text,status text,archived boolean);
insert into public.garments values
 ('a-top','00000000-0000-4000-8000-000000000011','top','ready',false),
 ('b-top','00000000-0000-4000-8000-000000000012','top','ready',false),
 ('archived','00000000-0000-4000-8000-000000000011','top','ready',true);
