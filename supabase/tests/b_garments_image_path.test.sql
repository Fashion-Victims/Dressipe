-- Bloque: B · La imagen de una prenda solo puede vivir en la carpeta de su dueña
-- Ejecutar con: npm run test:rls
--
-- 20261224120000_b_garments_image_path_guard.sql: evita que una fila propia apunte a
-- storage de otra usuaria (service_role en tryon/etiquetado saltaría RLS).

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(6);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('77777777-7777-4777-8777-777777777777', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'img-a@dressipe.test'),
  ('88888888-8888-4888-8888-888888888888', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'img-b@dressipe.test')
on conflict (id) do nothing;

select lives_ok(
  $$ insert into public.garments (id, user_id, image_path, category, status)
     values ('b1000000-0000-4000-8000-000000000001', '77777777-7777-4777-8777-777777777777',
             '77777777-7777-4777-8777-777777777777/garments/top.jpg', 'top', 'ready') $$,
  'Acepta una ruta propia, también en subcarpeta'
);

select lives_ok(
  $$ insert into public.garments (id, user_id, image_path, category, status)
     values ('b1000000-0000-4000-8000-000000000002', '77777777-7777-4777-8777-777777777777',
             '77777777-7777-4777-8777-777777777777/top.jpg', 'top', 'ready') $$,
  'Acepta una ruta propia plana'
);

select throws_ok(
  $$ insert into public.garments (id, user_id, image_path, category, status)
     values ('b1000000-0000-4000-8000-000000000003', '77777777-7777-4777-8777-777777777777',
             '88888888-8888-4888-8888-888888888888/private.png', 'top', 'ready') $$,
  '23514', null, 'Rechaza una ruta de otra usuaria'
);

select throws_ok(
  $$ insert into public.garments (id, user_id, image_path, category, status)
     values ('b1000000-0000-4000-8000-000000000004', '77777777-7777-4777-8777-777777777777',
             '77777777-7777-4777-8777-777777777777/../88888888-8888-4888-8888-888888888888/x.png', 'top', 'ready') $$,
  '23514', null, 'Rechaza traversal con ..'
);

select throws_ok(
  $$ insert into public.garments (id, user_id, image_path, category, status)
     values ('b1000000-0000-4000-8000-000000000005', '77777777-7777-4777-8777-777777777777',
             'https://evil.example/x.png', 'top', 'ready') $$,
  '23514', null, 'Rechaza URLs'
);

select throws_ok(
  $$ update public.garments set image_path = '88888888-8888-4888-8888-888888888888/x.png'
     where id = 'b1000000-0000-4000-8000-000000000002' $$,
  '23514', null, 'Rechaza mover una prenda a la carpeta de otra usuaria'
);

select * from finish();
rollback;
