-- Bloque: A · Aislamiento de profiles y perfil demo de solo lectura (US-01.2 / #11)
-- Ejecutar con: npm run test:rls
--
-- Cada usuaria solo ve y edita su perfil. La cuenta demo compartida lee su perfil pero no
-- lo crea, edita ni borra (20261210120000_a_profiles.sql + 20261211100000_a_profiles_demo_readonly.sql).

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(10);

-- Fixtures -------------------------------------------------------------------
-- El trigger on_auth_user_created crea un perfil vacío por cada usuaria.

insert into auth.users (id, instance_id, aud, role, email)
values
  ('33333333-3333-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'profile-a@dressipe.test'),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo@dressipe.local')
on conflict (id) do nothing;

insert into public.profiles (id, user_id)
values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;

update public.profiles set style_tags = '{casual,minimal}'
where user_id = '00000000-0000-4000-8000-000000000001';

-- Estructura -----------------------------------------------------------------

select is(
  (select count(*)::int from pg_policies
   where schemaname = 'public' and tablename = 'profiles' and permissive = 'RESTRICTIVE'),
  3,
  'profiles tiene las tres políticas demo de solo lectura'
);

-- Usuaria A ------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);

select is((select count(*)::int from public.profiles), 1, 'A solo ve su propio perfil');

update public.profiles set style_tags = '{boho}'
where user_id = '33333333-3333-4333-8333-333333333333';
select is(
  (select style_tags from public.profiles where user_id = '33333333-3333-4333-8333-333333333333'),
  '{boho}'::text[],
  'A puede editar su perfil'
);

update public.profiles set style_tags = '{hacked}'
where user_id = '00000000-0000-4000-8000-000000000001';
delete from public.profiles where user_id = '00000000-0000-4000-8000-000000000001';

-- Cuenta demo ----------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

select is((select count(*)::int from public.profiles), 1, 'La demo ve su perfil');
select is(
  (select style_tags from public.profiles where user_id = '00000000-0000-4000-8000-000000000001'),
  '{casual,minimal}'::text[],
  'A no ha podido editar ni borrar el perfil demo'
);

update public.profiles set style_tags = '{changed}', city = '{"name":"X"}'::jsonb
where user_id = '00000000-0000-4000-8000-000000000001';
select is(
  (select style_tags from public.profiles where user_id = '00000000-0000-4000-8000-000000000001'),
  '{casual,minimal}'::text[],
  'La demo no puede editar su perfil'
);
select is(
  (select city from public.profiles where user_id = '00000000-0000-4000-8000-000000000001'),
  null::jsonb,
  'La demo no puede cambiar la ciudad'
);

delete from public.profiles where user_id = '00000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.profiles), 1, 'La demo no puede borrar su perfil');

select throws_ok(
  $$insert into public.profiles (id, user_id)
    values ('00000000-0000-4000-8000-0000000000ff', '00000000-0000-4000-8000-000000000001')$$,
  '42501',
  null,
  'La demo no puede crear perfiles'
);

-- Anónimo --------------------------------------------------------------------

reset role;
select ok(
  not has_table_privilege('anon', 'public.profiles', 'SELECT'),
  'El visitante anónimo no tiene acceso a profiles'
);

select * from finish();
rollback;
