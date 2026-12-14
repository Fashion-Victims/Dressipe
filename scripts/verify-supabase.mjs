#!/usr/bin/env node
/* Live Supabase verification. Read-only by default; writes need explicit opt-in. */
import { randomUUID } from 'node:crypto';

const URL_BASE = (process.env.EXPO_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(
  /\/$/,
  '',
);
const KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '';
const WRITES = process.env.VERIFY_ALLOW_WRITES === '1';
const WRITE_HISTORY = process.env.VERIFY_WRITE_HISTORY === '1';
const EMAIL_A = process.env.SUPABASE_TEST_EMAIL_A || '';
const PASSWORD_A = process.env.SUPABASE_TEST_PASSWORD_A || '';
const EMAIL_B = process.env.SUPABASE_TEST_EMAIL_B || '';
const PASSWORD_B = process.env.SUPABASE_TEST_PASSWORD_B || '';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const results = [];
const created = { garments: [], looks: [], outfits: [], objects: [] };

function log(message) {
  console.log(message);
}
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
async function check(name, fn) {
  try {
    await fn();
    results.push({ name, status: 'PASS' });
    log('PASS  ' + name);
  } catch (error) {
    results.push({ name, status: 'FAIL', message: error.message });
    log('FAIL  ' + name + ' — ' + error.message);
    if (error.detail) log('      ' + error.detail);
  }
}
function skip(name, reason) {
  results.push({ name, status: 'SKIP', message: reason });
  log('SKIP  ' + name + ' — ' + reason);
}

function headers(token, extra = {}) {
  return {
    apikey: KEY,
    ...(token ? { Authorization: 'Bearer ' + token } : {}),
    'Content-Type': 'application/json',
    ...extra,
  };
}
async function request(path, options = {}) {
  const response = await fetch(URL_BASE + path, {
    ...options,
    headers: headers(options.token, options.headers),
    signal: AbortSignal.timeout(options.timeout ?? 20000),
    body: options.data === undefined ? options.body : JSON.stringify(options.data),
    method: options.method || (options.data === undefined ? 'GET' : 'POST'),
  });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { ok: response.ok, status: response.status, body };
}
async function signIn(email, password, label) {
  assert(
    email && password,
    'Faltan SUPABASE_TEST_EMAIL_' + label + ' / SUPABASE_TEST_PASSWORD_' + label,
  );
  const response = await request('/auth/v1/token?grant_type=password', {
    method: 'POST',
    data: { email, password },
  });
  assert(
    response.ok,
    'No se pudo iniciar sesión con ' + label + ' (status ' + response.status + ')',
  );
  const token = response.body?.access_token;
  const userId = response.body?.user?.id;
  assert(typeof token === 'string' && typeof userId === 'string', 'Respuesta de sesión inválida');
  return { token, userId, email };
}
async function upload(bucket, path, user) {
  const response = await fetch(URL_BASE + '/storage/v1/object/' + bucket + '/' + path, {
    method: 'POST',
    headers: headers(user.token, { 'Content-Type': 'image/png', 'x-upsert': 'true' }),
    body: PNG,
    signal: AbortSignal.timeout(20000),
  });
  assert(
    response.ok,
    'No se pudo subir ' + bucket + '/' + path + ' (status ' + response.status + ')',
  );
  created.objects.push({ bucket, path, user });
  return bucket + '/' + path;
}
async function signObject(bucket, path, user) {
  const response = await request('/storage/v1/object/sign/' + bucket + '/' + path, {
    method: 'POST',
    token: user.token,
    data: { expiresIn: 60 },
  });
  return response;
}
async function removeObject(bucket, path, user) {
  await fetch(URL_BASE + '/storage/v1/object/' + bucket, {
    method: 'DELETE',
    headers: headers(user.token),
    body: JSON.stringify({ prefixes: [path] }),
    signal: AbortSignal.timeout(20000),
  }).catch(() => undefined);
}

if (!URL_BASE || !KEY) {
  console.error(
    'Faltan EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (o SUPABASE_URL / SUPABASE_ANON_KEY).',
  );
  console.error('Añádelas a .env.local y ejecuta: npm run verify:supabase');
  process.exit(2);
}
if (!EMAIL_A || !PASSWORD_A) {
  console.error('Faltan SUPABASE_TEST_EMAIL_A / SUPABASE_TEST_PASSWORD_A.');
  console.error(
    'Crea dos usuarios de prueba en Auth y añade también _B para comprobar el aislamiento.',
  );
  process.exit(2);
}

log('Supabase live verification → ' + URL_BASE);
log(
  'Modo: ' +
    (WRITES ? 'lectura + escritura' : 'solo lectura') +
    (WRITES && WRITE_HISTORY ? ' + historial (deja eventos)' : ''),
);
log('');

const A = await signIn(EMAIL_A, PASSWORD_A, 'A');
const B = await signIn(EMAIL_B, PASSWORD_B, 'B');

await check('sesión A/B válida y usuarios distintos', async () => {
  assert(A.userId !== B.userId, 'Las dos cuentas de prueba deben ser distintas');
});

await check('perfiles existen (trigger de alta)', async () => {
  for (const user of [A, B]) {
    const response = await request('/rest/v1/profiles?select=id,user_id&limit=1', {
      token: user.token,
    });
    assert(response.ok, 'profiles status ' + response.status);
    assert(
      Array.isArray(response.body) && response.body.length === 1,
      'Sin perfil para ' + user.email,
    );
  }
});

await check('RLS de lectura en garments', async () => {
  const a = await request('/rest/v1/garments?select=id&limit=5', { token: A.token });
  const b = await request('/rest/v1/garments?select=id&limit=5', { token: B.token });
  assert(a.ok && b.ok, 'No se pudieron listar prendas');
  assert(Array.isArray(a.body) && Array.isArray(b.body), 'Respuesta inválida');
});

await check('RLS de lectura en outfits y looks', async () => {
  for (const table of ['outfits', 'looks']) {
    const a = await request('/rest/v1/' + table + '?select=id&limit=5', { token: A.token });
    const b = await request('/rest/v1/' + table + '?select=id&limit=5', { token: B.token });
    assert(a.ok && b.ok, 'No se pudo listar ' + table);
    assert(Array.isArray(a.body) && Array.isArray(b.body), 'Respuesta inválida en ' + table);
  }
});

if (!WRITES) {
  skip('escritura y aislamiento real', 'define VERIFY_ALLOW_WRITES=1 para habilitarlo');
} else {
  const garmentId = randomUUID();
  const garmentPath = A.userId + '/verify-' + garmentId + '.png';
  let lookId = null;
  let outfitA = null;
  let outfitB = null;

  await check('subida/borrado de imagen privada y URL firmada', async () => {
    await upload('garment-images', garmentPath, A);
    const signed = await signObject('garment-images', garmentPath, A);
    assert(signed.ok && typeof signed.body?.signedURL === 'string', 'No se pudo firmar la imagen');
    const denied = await signObject('garment-images', garmentPath, B);
    assert(!denied.ok, 'B pudo firmar una imagen de A');
  });

  await check('RLS de escritura: A crea prenda, B no la ve ni modifica', async () => {
    const insert = await request('/rest/v1/garments', {
      method: 'POST',
      token: A.token,
      headers: { Prefer: 'return=representation' },
      data: {
        id: garmentId,
        user_id: A.userId,
        name: 'Verificación',
        image_path: garmentPath,
        category: 'top',
        colors: ['blanco'],
        seasons: ['verano'],
        style_tags: ['test'],
        tryonable: true,
        status: 'ready',
      },
    });
    assert(insert.ok, 'A no pudo crear la prenda (' + insert.status + ')');
    created.garments.push({ id: garmentId, user: A });

    const readB = await request('/rest/v1/garments?id=eq.' + garmentId + '&select=id', {
      token: B.token,
    });
    assert(
      readB.ok && Array.isArray(readB.body) && readB.body.length === 0,
      'B pudo leer la prenda de A',
    );

    const patchB = await request('/rest/v1/garments?id=eq.' + garmentId, {
      method: 'PATCH',
      token: B.token,
      headers: { Prefer: 'return=representation' },
      data: { name: 'hack' },
    });
    assert(
      !patchB.ok || !Array.isArray(patchB.body) || patchB.body.length === 0,
      'B pudo editar la prenda de A',
    );

    const deleteB = await request('/rest/v1/garments?id=eq.' + garmentId, {
      method: 'DELETE',
      token: B.token,
    });
    const still = await request('/rest/v1/garments?id=eq.' + garmentId + '&select=id', {
      token: A.token,
    });
    assert(
      still.ok && still.body.length === 1,
      'B pudo borrar la prenda de A (' + deleteB.status + ')',
    );
  });

  await check('looks: RPC idempotente, conflicto y aislamiento', async () => {
    const lookPath = A.userId + '/verify-look-' + randomUUID() + '.png';
    await upload('look-images', lookPath, A);
    const key = 'verify-' + randomUUID();
    const payload = {
      p_name: 'Look verificación',
      p_garment_ids: [garmentId],
      p_assets: [{ bucket: 'look-images', path: lookPath }],
      p_key: key,
    };
    const first = await request('/rest/v1/rpc/d_save_look', {
      method: 'POST',
      token: A.token,
      data: payload,
    });
    assert(first.ok && first.body?.id, 'd_save_look falló (' + first.status + ')');
    lookId = first.body.id;
    created.looks.push({ id: lookId, user: A });

    const retry = await request('/rest/v1/rpc/d_save_look', {
      method: 'POST',
      token: A.token,
      data: payload,
    });
    assert(retry.ok && retry.body?.id === lookId, 'El reintento no devolvió el mismo look');

    const conflict = await request('/rest/v1/rpc/d_save_look', {
      method: 'POST',
      token: A.token,
      data: { ...payload, p_name: 'Otro nombre' },
    });
    assert(!conflict.ok, 'La misma clave aceptó contenido distinto');

    const readB = await request('/rest/v1/looks?id=eq.' + lookId + '&select=id', {
      token: B.token,
    });
    assert(readB.ok && readB.body.length === 0, 'B pudo leer el look de A');
  });

  if (!WRITE_HISTORY) {
    skip(
      'C: outfits, RLS y worn_count idempotente',
      'define VERIFY_WRITE_HISTORY=1 (deja eventos inmutables)',
    );
  } else
    await check('C: outfits, RLS y worn_count idempotente', async () => {
      const createOutfit = async (occasion) => {
        const response = await request('/rest/v1/outfits', {
          method: 'POST',
          token: A.token,
          headers: { Prefer: 'return=representation' },
          data: { user_id: A.userId, occasion, explanation: 'test' },
        });
        assert(response.ok && response.body?.[0]?.id, 'No se pudo crear el outfit');
        const id = response.body[0].id;
        created.outfits.push({ id, user: A });
        const item = await request('/rest/v1/outfit_items', {
          method: 'POST',
          token: A.token,
          data: { outfit_id: id, garment_id: garmentId },
        });
        assert(item.ok, 'No se pudo añadir la prenda al outfit');
        return id;
      };
      outfitA = await createOutfit('A');
      outfitB = await createOutfit('B');

      const key1 = 'wear-' + randomUUID();
      const first = await request('/rest/v1/rpc/c_mark_outfit_worn', {
        method: 'POST',
        token: A.token,
        data: { p_outfit_id: outfitA, p_key: key1 },
      });
      assert(first.ok && first.body?.event_id, 'c_mark_outfit_worn falló (' + first.status + ')');
      const retry = await request('/rest/v1/rpc/c_mark_outfit_worn', {
        method: 'POST',
        token: A.token,
        data: { p_outfit_id: outfitA, p_key: key1 },
      });
      assert(retry.ok && retry.body?.replayed === true, 'El reintento no fue idempotente');

      const conflict = await request('/rest/v1/rpc/c_mark_outfit_worn', {
        method: 'POST',
        token: A.token,
        data: { p_outfit_id: outfitB, p_key: key1 },
      });
      assert(!conflict.ok, 'La misma clave aceptó otro outfit');

      const count = await request('/rest/v1/outfits?id=eq.' + outfitA + '&select=worn_count', {
        token: A.token,
      });
      assert(count.ok && count.body?.[0]?.worn_count === 1, 'worn_count no refleja los eventos');

      const readB = await request('/rest/v1/outfits?id=eq.' + outfitA + '&select=id', {
        token: B.token,
      });
      assert(readB.ok && readB.body.length === 0, 'B pudo leer el outfit de A');
    });
}

for (const look of created.looks) {
  await request('/rest/v1/looks?id=eq.' + look.id, { method: 'DELETE', token: look.user.token });
}
for (const outfit of created.outfits) {
  await request('/rest/v1/outfits?id=eq.' + outfit.id, {
    method: 'DELETE',
    token: outfit.user.token,
  });
}
for (const garment of created.garments) {
  await request('/rest/v1/garments?id=eq.' + garment.id, {
    method: 'DELETE',
    token: garment.user.token,
  });
}
for (const object of created.objects) {
  await removeObject(object.bucket, object.path, object.user);
}

const failed = results.filter((result) => result.status === 'FAIL');
log('');
log(
  'Resumen: ' +
    results.filter((result) => result.status === 'PASS').length +
    ' PASS · ' +
    failed.length +
    ' FAIL · ' +
    results.filter((result) => result.status === 'SKIP').length +
    ' SKIP',
);
if (created.outfits.length > 0) {
  log('Nota: los outfits se limpian, pero los wear_events históricos no se borran (inmutables).');
}
process.exit(failed.length > 0 ? 1 : 0);
