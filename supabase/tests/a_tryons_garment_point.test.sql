-- Bloque: A · tryons.garment_x / garment_y: posición de la prenda en el resultado (#90)
-- Ejecutar con: npm run test:rls

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(5);

insert into auth.users (id, instance_id, aud, role, email)
values ('66666666-6666-4666-8666-666666666666', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'point-a@dressipe.test')
on conflict (id) do nothing;

insert into public.garments (id, user_id, image_path, category, tryonable, status)
values ('c6666666-0000-4000-8000-000000000001', '66666666-6666-4666-8666-666666666666', '66666666-6666-4666-8666-666666666666/top.png', 'top', true, 'ready');

select public.a_start_tryons(
  '66666666-6666-4666-8666-666666666666', 'key-point-0001',
  array['c6666666-0000-4000-8000-000000000001']::uuid[],
  null, '66666666-6666-4666-8666-666666666666/body.jpg', false, 90, 90);

select is(
  (select garment_x from public.tryons where user_id = '66666666-6666-4666-8666-666666666666'),
  null::real,
  'Una prueba nueva no tiene posición'
);

select lives_ok(
  $$update public.tryons set garment_x = 0.4, garment_y = 0.38
    where user_id = '66666666-6666-4666-8666-666666666666'$$,
  'La función guarda una posición dentro de la imagen'
);

select throws_ok(
  $$update public.tryons set garment_x = 1.2, garment_y = 0.5
    where user_id = '66666666-6666-4666-8666-666666666666'$$,
  '23514', null,
  'Una posición fuera de la imagen se rechaza'
);

select throws_ok(
  $$update public.tryons set garment_x = 0.5, garment_y = null
    where user_id = '66666666-6666-4666-8666-666666666666'$$,
  '23514', null,
  'Las dos coordenadas van juntas'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"66666666-6666-4666-8666-666666666666","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '66666666-6666-4666-8666-666666666666', true);

select is(
  (select count(*)::int from public.tryons where garment_x is not null),
  1,
  'La usuaria lee la posición de su prueba'
);

select * from finish();
rollback;
