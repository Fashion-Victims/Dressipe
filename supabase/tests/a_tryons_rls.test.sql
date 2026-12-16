-- Bloque: A · tryons: aislamiento, idempotencia, reutilización y tope (US-12.2 / #22)
-- Ejecutar con: npm run test:rls
--
-- La Edge Function `tryon` llama a public.a_start_tryons con service_role. La app solo lee
-- sus propias filas (20261214120000_a_tryons.sql).

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(14);

-- Fixtures -------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email)
values
  ('44444444-4444-4444-8444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tryon-a@dressipe.test'),
  ('55555555-5555-4555-8555-555555555555', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tryon-b@dressipe.test'),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo@dressipe.local')
on conflict (id) do nothing;

insert into public.garments (id, user_id, image_path, category, tryonable, status)
values
  ('a1111111-0000-4000-8000-000000000001', '44444444-4444-4444-8444-444444444444', '44444444-4444-4444-8444-444444444444/top.png', 'top', true, 'ready'),
  ('a1111111-0000-4000-8000-000000000002', '44444444-4444-4444-8444-444444444444', '44444444-4444-4444-8444-444444444444/jeans.png', 'bottom', true, 'ready'),
  ('b2222222-0000-4000-8000-000000000001', '55555555-5555-4555-8555-555555555555', '55555555-5555-4555-8555-555555555555/top.png', 'top', true, 'ready');

-- Estructura -----------------------------------------------------------------

select ok(
  (select relrowsecurity from pg_class where oid = 'public.tryons'::regclass),
  'tryons tiene RLS activada'
);

select is(
  (select count(*)::int from pg_policies
   where schemaname = 'public' and tablename = 'tryons' and cmd <> 'SELECT'),
  0,
  'tryons no tiene políticas de escritura para la app'
);

-- Edge Function (service_role) -----------------------------------------------

select is(
  (select count(*)::int from public.a_start_tryons(
    '44444444-4444-4444-8444-444444444444', 'key-aaaa-0001',
    array['a1111111-0000-4000-8000-000000000001', 'a1111111-0000-4000-8000-000000000002']::uuid[],
    null, '44444444-4444-4444-8444-444444444444/body.jpg', true, 90, 90)),
  2,
  'Crea una prueba pendiente por prenda'
);

select is(
  (select count(*)::int from public.a_start_tryons(
    '44444444-4444-4444-8444-444444444444', 'key-aaaa-0001',
    array['a1111111-0000-4000-8000-000000000001', 'a1111111-0000-4000-8000-000000000002']::uuid[],
    null, '44444444-4444-4444-8444-444444444444/body.jpg', true, 90, 90))
  + (select count(*)::int from public.tryons where user_id = '44444444-4444-4444-8444-444444444444'),
  4,
  'Repetir la misma Idempotency-Key no crea filas nuevas'
);

update public.tryons
set status = 'ready', image_path = '44444444-4444-4444-8444-444444444444/tryon-1.png'
where garment_id = 'a1111111-0000-4000-8000-000000000001';

select is(
  (select id from public.a_start_tryons(
    '44444444-4444-4444-8444-444444444444', 'key-aaaa-0002',
    array['a1111111-0000-4000-8000-000000000001']::uuid[],
    null, '44444444-4444-4444-8444-444444444444/body.jpg', true, 90, 90)),
  (select id from public.tryons where garment_id = 'a1111111-0000-4000-8000-000000000001'),
  'Un resultado listo con la misma foto se reutiliza sin gastar crédito'
);

select ok(
  (select id from public.a_start_tryons(
    '44444444-4444-4444-8444-444444444444', 'key-aaaa-0003',
    array['a1111111-0000-4000-8000-000000000001']::uuid[],
    null, '44444444-4444-4444-8444-444444444444/body-new.jpg', false, 90, 90))
  <> (select id from public.tryons where garment_id = 'a1111111-0000-4000-8000-000000000001'
      and body_photo_path = '44444444-4444-4444-8444-444444444444/body.jpg'),
  'Con otra foto de cuerpo se crea una prueba nueva'
);

select throws_ok(
  $$ select * from public.a_start_tryons(
    '55555555-5555-4555-8555-555555555555', 'key-bbbb-0001',
    array['b2222222-0000-4000-8000-000000000001']::uuid[],
    null, '55555555-5555-4555-8555-555555555555/body.jpg', true, 2, 90) $$,
  'P0001',
  'QUOTA_EXCEEDED',
  'El tope global cuenta las pruebas reales de todas las usuarias'
);

update public.tryons set status = 'rejected', error_code = 'GARMENT_REJECTED'
where garment_id = 'a1111111-0000-4000-8000-000000000002';

select is(
  (select count(*)::int from public.a_start_tryons(
    '55555555-5555-4555-8555-555555555555', 'key-bbbb-0002',
    array['b2222222-0000-4000-8000-000000000001']::uuid[],
    null, '55555555-5555-4555-8555-555555555555/body.jpg', true, 2, 90)),
  1,
  'Las pruebas rechazadas no cuentan para el tope'
);

select throws_ok(
  $$ select * from public.a_start_tryons(
    '55555555-5555-4555-8555-555555555555', 'key-bbbb-0003',
    array['b2222222-0000-4000-8000-000000000001']::uuid[],
    null, '55555555-5555-4555-8555-555555555555/body-2.jpg', true, 500, 1) $$,
  'P0001',
  'QUOTA_EXCEEDED',
  'Cada usuaria tiene su propio límite'
);

select throws_ok(
  $$ select * from public.a_start_tryons(
    '00000000-0000-4000-8000-000000000001', 'key-demo-0001',
    array['a1111111-0000-4000-8000-000000000001']::uuid[],
    null, '00000000-0000-4000-8000-000000000001/body.jpg', false, 90, 90) $$,
  '42501',
  'DEMO_READONLY',
  'La cuenta demo no puede crear pruebas'
);

-- App (authenticated) --------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', true);

select is((select count(*)::int from public.tryons), 1, 'B solo ve sus propias pruebas');

select throws_ok(
  $$ insert into public.tryons (user_id, garment_id, body_photo_path, idempotency_key)
     values ('55555555-5555-4555-8555-555555555555', 'b2222222-0000-4000-8000-000000000001',
             '55555555-5555-4555-8555-555555555555/body.jpg', 'key-hack-0001') $$,
  '42501',
  null,
  'La app no puede crear pruebas saltándose la Edge Function'
);

select throws_ok(
  $$ select * from public.a_start_tryons(
    '55555555-5555-4555-8555-555555555555', 'key-hack-0002',
    array['b2222222-0000-4000-8000-000000000001']::uuid[],
    null, '55555555-5555-4555-8555-555555555555/body.jpg', true, 90, 90) $$,
  '42501',
  null,
  'La app no puede llamar a a_start_tryons'
);

reset role;

-- Borrado de cuenta: delete-account borra prendas antes que tryons ----------

delete from public.garments where user_id = '44444444-4444-4444-8444-444444444444';
select is(
  (select count(*)::int from public.tryons where user_id = '44444444-4444-4444-8444-444444444444'),
  0,
  'Borrar una prenda borra sus pruebas'
);

select * from finish();
rollback;
