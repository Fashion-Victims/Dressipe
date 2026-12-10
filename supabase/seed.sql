-- Entorno demo local · US-00.5 (#6)
--
-- Se ejecuta en cada `supabase db reset`. No contiene secretos de producción: la
-- contraseña es exclusivamente local y el usuario demo es de solo lectura por RLS.
-- UUIDs fijos y documentados para que pruebas y evidencias sean reproducibles.
--
-- Cuenta demo: demo@dressipe.local / dressipe-demo
-- Usuario demo: 00000000-0000-4000-8000-000000000001

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change
)
values (
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-4000-8000-000000000001',
  'authenticated',
  'authenticated',
  'demo@dressipe.local',
  extensions.crypt('dressipe-demo', extensions.gen_salt('bf')),
  '2026-12-09T12:00:00Z',
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"display_name":"Demo Dressipe"}'::jsonb,
  '2026-12-09T12:00:00Z',
  '2026-12-09T12:00:00Z',
  '',
  '',
  '',
  ''
)
on conflict (id) do nothing;

insert into auth.identities (
  id,
  user_id,
  provider_id,
  identity_data,
  provider,
  last_sign_in_at,
  created_at,
  updated_at
)
values (
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  '{"sub":"00000000-0000-4000-8000-000000000001","email":"demo@dressipe.local"}'::jsonb,
  'email',
  '2026-12-09T12:00:00Z',
  '2026-12-09T12:00:00Z',
  '2026-12-09T12:00:00Z'
)
on conflict do nothing;

-- El trigger de A crea el perfil al insertar el usuario; se repite por idempotencia
-- cuando el usuario ya existía de una ejecución anterior.
insert into public.profiles (id, user_id, created_at, updated_at)
values (
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  '2026-12-09T12:00:00Z',
  '2026-12-09T12:00:00Z'
)
on conflict (id) do nothing;

-- Garments demo (bloque B) necesarios para la composición de los outfits.
insert into public.garments (
  id,
  user_id,
  name,
  image_path,
  category,
  colors,
  seasons,
  style_tags,
  tryonable,
  status,
  archived,
  created_at,
  updated_at
)
values
  (
    '00000000-0000-4000-8000-000000000101',
    '00000000-0000-4000-8000-000000000001',
    'Camiseta blanca',
    '00000000-0000-4000-8000-000000000001/garments/top-001.jpg',
    'top',
    array['blanco'],
    array['primavera', 'verano'],
    array['básico', 'casual'],
    false,
    'ready',
    false,
    '2026-12-09T12:05:00Z',
    '2026-12-09T12:05:00Z'
  ),
  (
    '00000000-0000-4000-8000-000000000102',
    '00000000-0000-4000-8000-000000000001',
    'Vaqueros rectos',
    '00000000-0000-4000-8000-000000000001/garments/bottom-001.jpg',
    'bottom',
    array['azul'],
    array['todo el año'],
    array['casual'],
    false,
    'ready',
    false,
    '2026-12-09T12:05:00Z',
    '2026-12-09T12:05:00Z'
  ),
  (
    '00000000-0000-4000-8000-000000000103',
    '00000000-0000-4000-8000-000000000001',
    'Zapatillas blancas',
    '00000000-0000-4000-8000-000000000001/garments/shoes-001.jpg',
    'shoes',
    array['blanco'],
    array['todo el año'],
    array['casual'],
    false,
    'ready',
    false,
    '2026-12-09T12:05:00Z',
    '2026-12-09T12:05:00Z'
  ),
  (
    '00000000-0000-4000-8000-000000000104',
    '00000000-0000-4000-8000-000000000001',
    'Vestido midi',
    '00000000-0000-4000-8000-000000000001/garments/dress-001.jpg',
    'dress',
    array['negro'],
    array['otoño', 'invierno'],
    array['trabajo'],
    false,
    'ready',
    false,
    '2026-12-09T12:05:00Z',
    '2026-12-09T12:05:00Z'
  ),
  (
    '00000000-0000-4000-8000-000000000105',
    '00000000-0000-4000-8000-000000000001',
    'Bolso estructurado',
    '00000000-0000-4000-8000-000000000001/garments/bag-001.jpg',
    'bag',
    array['negro'],
    array['todo el año'],
    array['trabajo'],
    false,
    'ready',
    false,
    '2026-12-09T12:05:00Z',
    '2026-12-09T12:05:00Z'
  )
on conflict (id) do nothing;

insert into public.outfits (id, user_id, occasion, explanation, worn_count, created_at, updated_at)
values
  (
    '00000000-0000-4000-8000-000000000201',
    '00000000-0000-4000-8000-000000000001',
    'Casual',
    'Camiseta blanca, vaqueros rectos y zapatillas para el día a día.',
    1,
    '2026-12-09T12:10:00Z',
    '2026-12-09T12:10:00Z'
  ),
  (
    '00000000-0000-4000-8000-000000000202',
    '00000000-0000-4000-8000-000000000001',
    'Trabajo',
    'Vestido midi con bolso estructurado para una jornada de oficina.',
    0,
    '2026-12-09T12:15:00Z',
    '2026-12-09T12:15:00Z'
  )
on conflict (id) do nothing;

insert into public.outfit_items (outfit_id, garment_id)
values
  ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000102'),
  ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000103'),
  ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000104'),
  ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000105')
on conflict (outfit_id, garment_id) do nothing;

insert into public.wear_events (id, user_id, outfit_id, occurred_at, idempotency_key, created_at)
values (
  '00000000-0000-4000-8000-000000000301',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000201',
  '2026-12-09T08:30:00Z',
  'demo-wear-2026-12-09',
  '2026-12-09T12:20:00Z'
)
on conflict (id) do nothing;

insert into public.wear_event_items (event_id, garment_id)
values
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000102')
on conflict (event_id, garment_id) do nothing;
