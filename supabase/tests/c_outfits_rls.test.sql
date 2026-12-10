-- Bloque: C · RLS de outfits, outfit_items y historial inmutable
-- Ejecutar con: npm run test:rls
--
-- Fixtures: dos usuarias (A y B) + el usuario demo del seed. Cada aserción cambia de rol
-- y de claims JWT para comprobar aislamiento real de RLS, no solo permisos de aplicación.
-- El esquema C se crea en 20261210123000_c_outfits_history.sql; esta prueba cubre las
-- políticas de ese archivo y la capa demo de 20261210132000_c_demo_readonly.sql.

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(58);

-- Fixtures -------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email)
values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'user-a@dressipe.test'),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'user-b@dressipe.test');

insert into public.garments (id, user_id, name, image_path, category, status)
values
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', '11111111-1111-4111-8111-111111111111', 'Camiseta A', '11111111-1111-4111-8111-111111111111/g1.jpg', 'top', 'ready'),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc2', '11111111-1111-4111-8111-111111111111', 'Vaqueros A', '11111111-1111-4111-8111-111111111111/g2.jpg', 'bottom', 'ready'),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc3', '11111111-1111-4111-8111-111111111111', 'Zapatillas A', '11111111-1111-4111-8111-111111111111/g3.jpg', 'shoes', 'ready'),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc4', '11111111-1111-4111-8111-111111111111', 'Bolso A', '11111111-1111-4111-8111-111111111111/g4.jpg', 'bag', 'ready'),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddddd0', '22222222-2222-4222-8222-222222222222', 'Abrigo B', '22222222-2222-4222-8222-222222222222/g1.jpg', 'outerwear', 'ready');

insert into public.outfits (id, user_id, occasion, explanation, worn_count)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '11111111-1111-4111-8111-111111111111', 'Casual', 'Outfit A uno', 0),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', '11111111-1111-4111-8111-111111111111', 'Trabajo', 'Outfit A dos', 1),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', '22222222-2222-4222-8222-222222222222', 'Fiesta', 'Outfit B uno', 1);

insert into public.outfit_items (outfit_id, garment_id)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'dddddddd-dddd-4ddd-8ddd-ddddddddddd0');

insert into public.wear_events (id, user_id, outfit_id, idempotency_key)
values
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'a-wear-1'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', '22222222-2222-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'b-wear-1');

insert into public.wear_event_items (event_id, garment_id)
values
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'dddddddd-dddd-4ddd-8ddd-ddddddddddd0');

-- Estructura -----------------------------------------------------------------

select ok((select relrowsecurity from pg_class where oid = 'public.outfits'::regclass), 'RLS activa en outfits');
select ok((select relrowsecurity from pg_class where oid = 'public.outfit_items'::regclass), 'RLS activa en outfit_items');
select ok((select relrowsecurity from pg_class where oid = 'public.wear_events'::regclass), 'RLS activa en wear_events');
select ok((select relrowsecurity from pg_class where oid = 'public.wear_event_items'::regclass), 'RLS activa en wear_event_items');

-- Usuaria A ------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is((select count(*)::int from public.outfits), 2, 'A solo ve sus dos outfits');
select is((select count(*)::int from public.outfits where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'), 0, 'A no ve el outfit de B');
select is((select count(*)::int from public.outfit_items), 3, 'A solo ve las piezas de sus outfits');
select is((select count(*)::int from public.wear_events), 1, 'A solo ve su evento de uso');
select is((select count(*)::int from public.wear_event_items), 1, 'A solo ve su instantánea de uso');

update public.outfits
set occasion = 'Hackeado'
where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
delete from public.outfits
where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
update public.outfits
set occasion = 'Casual editado'
where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';

reset role;
select is(
  (select occasion from public.outfits where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'),
  'Fiesta',
  'A no puede actualizar el outfit de B'
);
select is(
  (select count(*)::int from public.outfits where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'),
  1,
  'A no puede borrar el outfit de B'
);
select is(
  (select occasion from public.outfits where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'),
  'Casual editado',
  'A puede actualizar su propio outfit'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$ insert into public.outfits (id, user_id, occasion)
     values ('ffffffff-ffff-4fff-8fff-fffffffffff1', '22222222-2222-4222-8222-222222222222', 'Ajeno') $$,
  '42501', null, 'A no puede crear un outfit a nombre de B'
);
select throws_ok(
  $$ insert into public.outfit_items (outfit_id, garment_id)
     values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1') $$,
  '42501', null, 'A no puede añadir piezas al outfit de B'
);
select throws_ok(
  $$ insert into public.outfit_items (outfit_id, garment_id)
     values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'dddddddd-dddd-4ddd-8ddd-ddddddddddd0') $$,
  '42501', null, 'A no puede usar una prenda de B en su outfit'
);
select lives_ok(
  $$ insert into public.outfit_items (outfit_id, garment_id)
     values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc4') $$,
  'A puede añadir su propia prenda a su outfit'
);
select throws_ok(
  $$ insert into public.wear_events (user_id, outfit_id, idempotency_key)
     values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'a-direct') $$,
  '42501', null, 'El historial solo se escribe con el RPC transaccional'
);
select throws_ok(
  $$ update public.wear_events set occurred_at = now()
     where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1' $$,
  '42501', null, 'Los eventos de uso no se pueden actualizar'
);
select throws_ok(
  $$ delete from public.wear_events where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1' $$,
  '42501', null, 'Los eventos de uso no se pueden borrar'
);
select throws_ok(
  $$ update public.wear_event_items set garment_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc4' $$,
  '42501', null, 'La instantánea de prendas no se puede actualizar'
);
select throws_ok(
  $$ delete from public.wear_event_items $$,
  '42501', null, 'La instantánea de prendas no se puede borrar'
);

select is(
  (select public.c_mark_outfit_worn('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'a-wear-2')->>'replayed'),
  'false',
  'El RPC registra un uso nuevo'
);
select is(
  (select public.c_mark_outfit_worn('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'a-wear-2')->>'replayed'),
  'true',
  'El reintento del RPC es idempotente'
);
select is(
  (select worn_count from public.outfits where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'),
  1,
  'worn_count refleja el evento'
);
select throws_ok(
  $$ select public.c_mark_outfit_worn('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'a-wear-2') $$,
  'P0001', 'IDEMPOTENCY_CONFLICT', 'La misma clave no puede apuntar a otro outfit'
);
select throws_ok(
  $$ select public.c_mark_outfit_worn('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'a-wear-3') $$,
  'P0001', 'INVALID_OUTFIT', 'A no puede registrar el outfit de B'
);
select is((select count(*)::int from public.wear_events), 2, 'A ve sus dos eventos tras el RPC');
select is((select count(*)::int from public.wear_event_items), 4, 'A ve las prendas de ambos eventos');
select is(
  (select worn_count from public.outfits where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'),
  1,
  'El evento histórico de A conserva su contador'
);

-- Usuaria B ------------------------------------------------------------------

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is((select count(*)::int from public.outfits), 1, 'B solo ve su outfit');
select is((select count(*)::int from public.outfits where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'), 0, 'B no ve el outfit de A');

update public.outfits
set occasion = 'Hackeado B'
where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
reset role;
select is(
  (select occasion from public.outfits where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'),
  'Casual editado',
  'B no puede actualizar el outfit de A'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$ select public.c_mark_outfit_worn('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'b-wear-2') $$,
  'P0001', 'INVALID_OUTFIT', 'B no puede registrar el outfit de A'
);
select is((select count(*)::int from public.outfits where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'), 0, 'B sigue sin ver el outfit de A');

-- Visitante anónimo (solo lectura del demo) --------------------------------

reset role;
set local role anon;

select is((select count(*)::int from public.outfits), 2, 'anon solo ve los dos outfits demo');
select is((select count(*)::int from public.outfits where user_id <> public.demo_user_id()), 0, 'anon no ve outfits de usuarias');
select is((select count(*)::int from public.outfit_items), 5, 'anon ve las piezas demo');
select is((select count(*)::int from public.wear_events), 1, 'anon ve el evento demo');
select is((select count(*)::int from public.wear_event_items), 2, 'anon ve la instantánea demo');
select throws_ok(
  $$ insert into public.outfits (id, user_id, occasion)
     values ('ffffffff-ffff-4fff-8fff-fffffffffff2', '00000000-0000-4000-8000-000000000001', 'Visitante') $$,
  '42501', null, 'anon no puede crear outfits'
);
select throws_ok(
  $$ update public.outfits set occasion = 'Visitante' where id = '00000000-0000-4000-8000-000000000201' $$,
  '42501', null, 'anon no puede actualizar el demo'
);
select throws_ok(
  $$ delete from public.outfits where id = '00000000-0000-4000-8000-000000000201' $$,
  '42501', null, 'anon no puede borrar el demo'
);
select throws_ok(
  $$ select public.c_mark_outfit_worn('00000000-0000-4000-8000-000000000201', 'anon-wear') $$,
  '42501', null, 'anon no puede registrar usos'
);
select throws_ok(
  $$ insert into public.wear_events (user_id, outfit_id, idempotency_key)
     values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000201', 'anon-wear') $$,
  '42501', null, 'anon no puede escribir el historial'
);

-- Usuaria demo autenticada (también de solo lectura) ------------------------

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is((select count(*)::int from public.outfits), 2, 'La cuenta demo ve sus outfits');

delete from public.outfits where id = '00000000-0000-4000-8000-000000000201';
update public.outfits set occasion = 'Visitante' where id = '00000000-0000-4000-8000-000000000201';
reset role;
select is(
  (select count(*)::int from public.outfits where id = '00000000-0000-4000-8000-000000000201'),
  1,
  'La cuenta demo no puede borrar los datos comunes'
);
select is(
  (select occasion from public.outfits where id = '00000000-0000-4000-8000-000000000201'),
  'Casual',
  'La cuenta demo no puede actualizar los datos comunes'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$ insert into public.outfits (id, user_id, occasion)
     values ('ffffffff-ffff-4fff-8fff-fffffffffff4', '00000000-0000-4000-8000-000000000001', 'Demo') $$,
  '42501', null, 'La cuenta demo no puede crear outfits'
);
select throws_ok(
  $$ insert into public.outfit_items (outfit_id, garment_id)
     values ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000104') $$,
  '42501', null, 'La cuenta demo no puede cambiar la composición'
);
select throws_ok(
  $$ select public.c_mark_outfit_worn('00000000-0000-4000-8000-000000000201', 'demo-wear-2') $$,
  'P0001', 'DEMO_READ_ONLY', 'La cuenta demo no puede registrar usos'
);
select throws_ok(
  $$ insert into public.wear_events (user_id, outfit_id, idempotency_key)
     values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000201', 'demo-wear-2') $$,
  '42501', null, 'La cuenta demo no puede escribir el historial'
);

-- Historial inmutable tras borrar el outfit ---------------------------------

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

delete from public.outfits where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';

reset role;
select is(
  (select count(*)::int from public.outfits where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'),
  0,
  'A puede borrar su outfit'
);
select is(
  (select count(*)::int from public.wear_events where outfit_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'),
  1,
  'El evento sobrevive al borrado del outfit'
);
select is(
  (select count(*)::int from public.wear_event_items
   where event_id = (
     select id from public.wear_events where outfit_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
   )),
  3,
  'La instantánea de prendas sobrevive al borrado del outfit'
);

-- Borrado de cuenta: cascada de Auth a las tablas de C ----------------------

delete from auth.users where id = '11111111-1111-4111-8111-111111111111';

select is(
  (select count(*)::int from public.outfits where user_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'Borrar la cuenta elimina sus outfits'
);
select is(
  (select count(*)::int from public.wear_events where user_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'Borrar la cuenta elimina su historial'
);
select is(
  (select count(*)::int from public.garments where user_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'Borrar la cuenta elimina sus prendas'
);
select is(
  (select count(*)::int from public.profiles where user_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'Borrar la cuenta elimina su perfil'
);

select * from finish();
rollback;
