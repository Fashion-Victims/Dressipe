-- Bloque: A · Nombre de usuaria y foto de perfil privada (US-16 / #90)
-- Ejecutar con: npm run test:rls
--
-- 20261220120000_a_profiles_name_avatar.sql: el alta copia el nombre de los metadatos,
-- cada usuaria solo edita su nombre y solo opera en avatars/<su uid>/, y la demo no cambia.

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(13);

-- Fixtures -------------------------------------------------------------------
-- El trigger on_auth_user_created crea el perfil y copia display_name.

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
values
  ('44444444-4444-4444-8444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'name-a@dressipe.test', '{"display_name":"  Ana   María "}'),
  ('55555555-5555-4555-8555-555555555555', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'name-b@dressipe.test', '{"display_name":"Bea"}'),
  ('66666666-6666-4666-8666-666666666666', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'name-c@dressipe.test', jsonb_build_object('display_name', repeat('x', 41))),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo@dressipe.local', '{}')
on conflict (id) do nothing;

insert into public.profiles (id, user_id, display_name)
values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Clara')
on conflict (id) do update set display_name = 'Clara';

insert into storage.objects (bucket_id, name, owner)
values ('avatars', '55555555-5555-4555-8555-555555555555/avatar-b.jpg', '55555555-5555-4555-8555-555555555555');

-- Estructura y alta ----------------------------------------------------------

select is(
  (select public::text || ':' || file_size_limit::text from storage.buckets where id = 'avatars'),
  'false:2097152',
  'avatars es privado y limitado a 2 MB'
);
select is(
  (select display_name from public.profiles where user_id = '44444444-4444-4444-8444-444444444444'),
  'Ana María',
  'El alta copia el nombre limpio de los metadatos'
);
select is(
  (select display_name from public.profiles where user_id = '66666666-6666-4666-8666-666666666666'),
  null,
  'Un nombre de más de 40 caracteres no se guarda'
);
select throws_ok(
  $$ update public.profiles set display_name = repeat('y', 41)
     where user_id = '44444444-4444-4444-8444-444444444444' $$,
  '23514', null, 'La base de datos rechaza nombres de más de 40 caracteres'
);
select throws_ok(
  $$ update public.profiles set avatar_path = '55555555-5555-4555-8555-555555555555/avatar.jpg'
     where user_id = '44444444-4444-4444-8444-444444444444' $$,
  '23514', null, 'avatar_path solo puede apuntar a la carpeta propia'
);

-- Usuaria A ------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

update public.profiles set display_name = 'Ana'
where user_id = '44444444-4444-4444-8444-444444444444';
select is(
  (select display_name from public.profiles where user_id = '44444444-4444-4444-8444-444444444444'),
  'Ana',
  'A puede cambiar su nombre'
);

update public.profiles set display_name = 'Hackeada'
where user_id = '55555555-5555-4555-8555-555555555555';

select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('avatars', '44444444-4444-4444-8444-444444444444/avatar-a.jpg', '44444444-4444-4444-8444-444444444444') $$,
  'A puede subir su foto de perfil a su carpeta'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('avatars', '55555555-5555-4555-8555-555555555555/evil.jpg', '44444444-4444-4444-8444-444444444444') $$,
  '42501', null, 'A no puede subir a la carpeta de avatar de B'
);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'avatars'),
  1,
  'A solo ve su propia foto de perfil'
);

-- Usuaria B ------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', true);

select is(
  (select display_name from public.profiles where user_id = '55555555-5555-4555-8555-555555555555'),
  'Bea',
  'A no ha podido cambiar el nombre de B'
);

-- Cuenta demo ----------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

update public.profiles set display_name = 'Cambiada'
where user_id = '00000000-0000-4000-8000-000000000001';
select is(
  (select display_name from public.profiles where user_id = '00000000-0000-4000-8000-000000000001'),
  'Clara',
  'La demo no puede cambiar su nombre'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('avatars', '00000000-0000-4000-8000-000000000001/avatar.jpg', '00000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'La demo no puede subir foto de perfil'
);

-- Anónimo --------------------------------------------------------------------

reset role;
set local role anon;
select is(
  (select count(*)::int from storage.objects where bucket_id = 'avatars'),
  0,
  'El visitante anónimo no ve fotos de perfil'
);

select * from finish();
rollback;
