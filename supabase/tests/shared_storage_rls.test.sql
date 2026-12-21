-- Bloque: shared · Aislamiento de storage por usuaria y demo de solo lectura
-- Ejecutar con: npm run test:rls
--
-- Los cinco buckets son privados. Cada usuaria solo opera bajo <uid>/... y el visitante
-- anónimo solo puede leer la carpeta del usuario demo. La cuenta demo autenticada lee
-- pero no escribe gracias a las políticas RESTRICTIVE de
-- 20261210131000_shared_demo_storage.sql.

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
set local storage.allow_delete_query = 'true';

select plan(27);

-- Fixtures -------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email)
values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'storage-a@dressipe.test'),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'storage-b@dressipe.test');

insert into storage.objects (bucket_id, name, owner)
values
  ('garment-images', '11111111-1111-4111-8111-111111111111/a.jpg', '11111111-1111-4111-8111-111111111111'),
  ('garment-images', '22222222-2222-4222-8222-222222222222/b.jpg', '22222222-2222-4222-8222-222222222222'),
  ('garment-images', '00000000-0000-4000-8000-000000000001/demo.jpg', '00000000-0000-4000-8000-000000000001'),
  ('body-photos', '00000000-0000-4000-8000-000000000001/body.jpg', '00000000-0000-4000-8000-000000000001'),
  ('tryon-images', '00000000-0000-4000-8000-000000000001/tryon.jpg', '00000000-0000-4000-8000-000000000001'),
  ('inspiration-images', '00000000-0000-4000-8000-000000000001/inspiration.jpg', '00000000-0000-4000-8000-000000000001'),
  ('look-images', '00000000-0000-4000-8000-000000000001/look.jpg', '00000000-0000-4000-8000-000000000001');

-- Estructura -----------------------------------------------------------------

select is((select count(*)::int from storage.buckets), 6, 'Existen los seis buckets privados (incluye avatars de A)');
select is((select count(*)::int from storage.buckets where public), 0, 'Ningún bucket es público');
select ok(
  not exists (select 1 from storage.buckets where file_size_limit is null or file_size_limit <= 0),
  'Todos los buckets tienen límite de tamaño'
);
select ok(
  not exists (
    select 1 from storage.buckets
    where not (allowed_mime_types @> array['image/jpeg'])
  ),
  'Todos los buckets admiten JPEG'
);

-- Usuaria A ------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (select count(*)::int from storage.objects where bucket_id = 'garment-images'),
  1,
  'A solo ve su objeto de prenda'
);
select is(
  (select count(*)::int from storage.objects where name = '22222222-2222-4222-8222-222222222222/b.jpg'),
  0,
  'A no ve el objeto de B'
);
select is(
  (select count(*)::int from storage.objects where name = '00000000-0000-4000-8000-000000000001/demo.jpg'),
  0,
  'A no ve la carpeta demo'
);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('garment-images', '11111111-1111-4111-8111-111111111111/new.jpg', '11111111-1111-4111-8111-111111111111') $$,
  'A puede subir una imagen a su carpeta'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('garment-images', '22222222-2222-4222-8222-222222222222/evil.jpg', '11111111-1111-4111-8111-111111111111') $$,
  '42501', null, 'A no puede subir a la carpeta de B'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('garment-images', '00000000-0000-4000-8000-000000000001/evil.jpg', '11111111-1111-4111-8111-111111111111') $$,
  '42501', null, 'A no puede subir a la carpeta demo'
);

update storage.objects
set name = '11111111-1111-4111-8111-111111111111/renamed.jpg'
where name = '22222222-2222-4222-8222-222222222222/b.jpg';
delete from storage.objects
where name = '22222222-2222-4222-8222-222222222222/b.jpg';
delete from storage.objects
where name = '11111111-1111-4111-8111-111111111111/new.jpg';

reset role;
select is(
  (select count(*)::int from storage.objects where name = '22222222-2222-4222-8222-222222222222/b.jpg'),
  1,
  'A no puede renombrar el objeto de B'
);
select is(
  (select count(*)::int from storage.objects where name = '22222222-2222-4222-8222-222222222222/b.jpg'),
  1,
  'A no puede borrar el objeto de B'
);
select is(
  (select count(*)::int from storage.objects where name = '11111111-1111-4111-8111-111111111111/new.jpg'),
  0,
  'A puede borrar su propia imagen'
);

-- Visitante anónimo ----------------------------------------------------------

set local role anon;

select is(
  (select count(*)::int from storage.objects where name = '00000000-0000-4000-8000-000000000001/demo.jpg'),
  1,
  'anon puede leer la imagen demo de prenda'
);
select is((select count(*)::int from storage.objects), 5, 'anon solo ve los cinco objetos demo');
select is(
  (select count(*)::int from storage.objects where name = '11111111-1111-4111-8111-111111111111/a.jpg'),
  0,
  'anon no ve imágenes de usuarias'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('garment-images', '00000000-0000-4000-8000-000000000001/anon.jpg', null) $$,
  '42501', null, 'anon no puede subir imágenes'
);

delete from storage.objects where name = '00000000-0000-4000-8000-000000000001/demo.jpg';
update storage.objects set name = '00000000-0000-4000-8000-000000000001/renamed.jpg'
where name = '00000000-0000-4000-8000-000000000001/body.jpg';

reset role;
select is(
  (select count(*)::int from storage.objects where name = '00000000-0000-4000-8000-000000000001/demo.jpg'),
  1,
  'anon no puede borrar el demo'
);
select is(
  (select count(*)::int from storage.objects where name = '00000000-0000-4000-8000-000000000001/body.jpg'),
  1,
  'anon no puede actualizar el demo'
);

set local role anon;
select is(
  (select count(*)::int from storage.objects where bucket_id = 'look-images'),
  1,
  'anon puede leer el bucket look-images del demo'
);

-- Cuenta demo autenticada ----------------------------------------------------

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is((select count(*)::int from storage.objects), 5, 'La cuenta demo lee sus cinco imágenes');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('garment-images', '00000000-0000-4000-8000-000000000001/demo-new.jpg', '00000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'La cuenta demo no puede escribir en su carpeta'
);

delete from storage.objects where name = '00000000-0000-4000-8000-000000000001/demo.jpg';
update storage.objects set name = '00000000-0000-4000-8000-000000000001/renamed.jpg'
where name = '00000000-0000-4000-8000-000000000001/body.jpg';

reset role;
select is(
  (select count(*)::int from storage.objects where name = '00000000-0000-4000-8000-000000000001/demo.jpg'),
  1,
  'La cuenta demo no puede borrar imágenes comunes'
);
select is(
  (select count(*)::int from storage.objects where name = '00000000-0000-4000-8000-000000000001/body.jpg'),
  1,
  'La cuenta demo no puede actualizar imágenes comunes'
);

-- Usuaria B y políticas ------------------------------------------------------

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (select count(*)::int from storage.objects where bucket_id = 'garment-images'),
  1,
  'B solo ve su objeto de prenda'
);
select is(
  (select count(*)::int from storage.objects where name = '11111111-1111-4111-8111-111111111111/a.jpg'),
  0,
  'B no ve la imagen de A'
);

reset role;
select is(
  (select count(*)::int from pg_policies where schemaname = 'storage' and policyname like 'dressipe_demo_%'),
  4,
  'Existen las cuatro políticas demo de storage'
);

select * from finish();
rollback;
