-- Bloque: C · Cupo de propuestas por usuaria en suggest-outfits (M2 de la auditoría)
-- Ejecutar con: npm run test:rls
--
-- La Edge Function `suggest-outfits` llama a public.c_suggest_quota antes de gastar una
-- llamada a la LLM (20261228120000_c_suggest_quota.sql). La RPC es security definer y la
-- tabla suggest_requests no tiene políticas ni GRANT, así que la app solo puede pasar por
-- ella: ni lee ni escribe las peticiones de nadie.

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(15);

-- Fixtures -------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email)
values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'quota-a@dressipe.test'),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'quota-b@dressipe.test'),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo@dressipe.local')
on conflict (id) do nothing;

-- Estructura -----------------------------------------------------------------

select ok(
  (select relrowsecurity from pg_class where oid = 'public.suggest_requests'::regclass),
  'suggest_requests tiene RLS activada'
);

select is(
  (select count(*)::int from pg_policies
   where schemaname = 'public' and tablename = 'suggest_requests'),
  0,
  'suggest_requests no tiene políticas: solo la RPC security definer la toca'
);

select is(
  (select count(*)::int from pg_proc where proname = 'c_suggest_quota' and pronargs = 2),
  1,
  'la RPC c_suggest_quota está creada'
);

-- Usuaria A: consume hasta su tope ------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (select public.c_suggest_quota('11111111-1111-4111-8111-111111111111', 3)::int),
  1, 'la primera propuesta consume 1');

select is(
  (select public.c_suggest_quota('11111111-1111-4111-8111-111111111111', 3)::int),
  2, 'la segunda propuesta consume 2');

select is(
  (select public.c_suggest_quota('11111111-1111-4111-8111-111111111111', 3)::int),
  3, 'la tercera propuesta consume 3');

select throws_ok(
  $$ select public.c_suggest_quota('11111111-1111-4111-8111-111111111111', 3) $$,
  'P0001',
  'QUOTA_EXCEEDED',
  'La cuarta propuesta se rechaza al llegar al tope'
);

select throws_ok(
  $$ insert into public.suggest_requests (user_id) values ('11111111-1111-4111-8111-111111111111') $$,
  '42501',
  null,
  'La app no escribe en la tabla directamente'
);

-- El tope no guarda una cuarta fila -----------------------------------------

reset role;

select is(
  (select count(*)::int from public.suggest_requests
   where user_id = '11111111-1111-4111-8111-111111111111'),
  3,
  'Con el tope agotado no se inserta una cuarta petición'
);

-- Usuaria B: su tope es el suyo ----------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (select public.c_suggest_quota('22222222-2222-4222-8222-222222222222', 3)::int),
  1, 'el cupo es por usuaria: B empieza de cero');

select is(
  (select public.c_suggest_quota('22222222-2222-4222-8222-222222222222', 3)::int),
  2, 'B sigue dentro de su propio tope');

-- La usuaria demo no consume cupo --------------------------------------------

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (select public.c_suggest_quota('00000000-0000-4000-8000-000000000001', 3)::int),
  0, 'la demo no consume cupo');

select is(
  (select public.c_suggest_quota('00000000-0000-4000-8000-000000000001', 3)::int),
  0, 'la demo sigue sin consumir cupo');

-- La ventana es de 24 h ------------------------------------------------------

reset role;

update public.suggest_requests
set requested_at = now() - interval '25 hours'
where user_id = '11111111-1111-4111-8111-111111111111';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (select public.c_suggest_quota('11111111-1111-4111-8111-111111111111', 3)::int),
  1, 'pasadas las 24 h el tope vuelve a empezar');

reset role;

select is(
  (select count(*)::int from public.suggest_requests
   where requested_at < now() - interval '24 hours'),
  0,
  'las peticiones caducadas se purgan en cada llamada'
);

select * from finish();
rollback;
