-- Exercise D against the complete shared Supabase schema and demo seed.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(11);

insert into auth.users (id, instance_id, aud, role, email) values
  ('33333333-3333-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'd-a@dressipe.test'),
  ('44444444-4444-4444-8444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'd-b@dressipe.test');
insert into public.garments (id,user_id,image_path,category,status) values
  ('33333333-3333-4333-8333-333333333331', '33333333-3333-4333-8333-333333333333', '33333333-3333-4333-8333-333333333333/top.png', 'top', 'ready'),
  ('44444444-4444-4444-8444-444444444441', '44444444-4444-4444-8444-444444444444', '44444444-4444-4444-8444-444444444444/top.png', 'top', 'ready');
insert into public.inspirations (user_id,asset,pieces) values
  (public.demo_user_id(), jsonb_build_object('bucket','inspiration-images','path',public.demo_user_id()::text || '/demo.png'), '[{}]'),
  ('33333333-3333-4333-8333-333333333333', '{"bucket":"inspiration-images","path":"33333333-3333-4333-8333-333333333333/private.png"}', '[{}]');

set local role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
select lives_ok(
  $$ select public.d_save_look('Own look',array['33333333-3333-4333-8333-333333333331'],'[]','d-save-1') $$,
  'An authenticated user can save her ready garment'
);
select public.d_save_look('Own look',array['33333333-3333-4333-8333-333333333331'],'[]','d-save-1');
select is((select count(*)::int from public.looks),1,'A retry does not duplicate the look');
select throws_ok(
  $$ select public.d_save_look('Foreign',array['44444444-4444-4444-8444-444444444441'],'[]','foreign') $$,
  'P0001','INVALID_GARMENTS','Foreign garments cannot be saved'
);
select throws_ok(
  $$ select public.d_save_look('Foreign image',array['33333333-3333-4333-8333-333333333331'],'[{"bucket":"look-images","path":"44444444-4444-4444-8444-444444444444/private.png"}]','foreign-image') $$,
  'P0001','FORBIDDEN_ASSET','Foreign images cannot be saved'
);
select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
select is((select count(*)::int from public.looks),0,'The second user cannot read the first look');
select throws_ok(
  $$ insert into public.looks(user_id,name,garment_ids,idempotency_key) values('44444444-4444-4444-8444-444444444444','Bypass',array['44444444-4444-4444-8444-444444444441'],'bypass') $$,
  '42501',null,'Direct inserts cannot bypass the validated RPC'
);

select set_config('request.jwt.claim.sub',public.demo_user_id()::text,true);
select throws_ok(
  $$ select public.d_save_look('Demo write',array['33333333-3333-4333-8333-333333333331'],'[]','demo-write') $$,
  'P0001','DEMO_READ_ONLY','The definer RPC refuses writes from the shared demo'
);
select throws_ok(
  $$ insert into public.inspirations(user_id,asset,pieces) values(public.demo_user_id(),jsonb_build_object('bucket','inspiration-images','path',public.demo_user_id()::text || '/new.png'),'[{}]') $$,
  '42501',null,'The shared demo cannot create inspirations'
);
with removed as (delete from public.inspirations returning *)
select is((select count(*)::int from removed),0,'The shared demo cannot delete inspirations');

reset role;
set local role anon;
select is((select count(*)::int from public.inspirations where user_id=public.demo_user_id()),1,'Anonymous users can read demo inspirations');
select is((select count(*)::int from public.inspirations where user_id<>public.demo_user_id()),0,'Anonymous users cannot read private inspirations');
select * from finish();
rollback;
