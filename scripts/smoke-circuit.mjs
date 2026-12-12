#!/usr/bin/env node
/* Cross-domain smoke circuit: account -> wardrobe -> outfit -> look -> wear -> usage.
 * Runs against a disposable/local Supabase (or a test project). No Edge Functions required. */
import { randomUUID } from 'node:crypto';

const BASE = (
  process.env.API_URL ||
  process.env.SUPABASE_URL ||
  process.env.EXPO_PUBLIC_SUPABASE_URL ||
  ''
).replace(/\/$/, '');
const ANON =
  process.env.ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  '';
const SERVICE =
  process.env.SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  '';
const run = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const results = [];
const created = { users: [], garments: [], outfits: [], looks: [] };

function ok(condition, message) {
  if (!condition) throw new Error(message);
}
async function step(name, fn) {
  try {
    await fn();
    results.push({ name, status: 'PASS' });
    console.log('PASS  ' + name);
  } catch (error) {
    results.push({ name, status: 'FAIL', message: error.message });
    console.log('FAIL  ' + name + ' — ' + error.message);
  }
}

function headers(token, admin = false, extra = {}) {
  const key = admin ? SERVICE : ANON;
  const bearer = token || (admin ? SERVICE : '');
  return {
    apikey: key,
    ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}),
    'Content-Type': 'application/json',
    ...extra,
  };
}
async function http(
  path,
  { method = 'GET', token, admin = false, data, headers: extra, allow = [] } = {},
) {
  const response = await fetch(BASE + path, {
    method,
    headers: headers(token, admin, extra),
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(25000),
  });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { ok: response.ok || allow.includes(response.status), status: response.status, body };
}
async function adminUser(label) {
  const email = 'dressipe-smoke-' + run + '-' + label + '@example.test';
  const password = 'Smoke-' + run + '-A1';
  if (SERVICE) {
    const createdUser = await http('/auth/v1/admin/users', {
      method: 'POST',
      admin: true,
      data: { email, password, email_confirm: true },
    });
    if (createdUser.ok) {
      created.users.push(createdUser.body.id);
      return signIn(email, password);
    }
    ok(false, 'admin user creation failed (' + createdUser.status + ')');
  }
  const signup = await http('/auth/v1/signup', {
    method: 'POST',
    data: { email, password },
  });
  if (signup.ok && signup.body?.access_token) {
    return { userId: signup.body.user.id, email, token: signup.body.access_token };
  }
  ok(
    false,
    'cannot create smoke user; provide SERVICE_ROLE_KEY or a project with email confirmations disabled',
  );
}
async function signIn(email, password) {
  const response = await http('/auth/v1/token?grant_type=password', {
    method: 'POST',
    data: { email, password },
  });
  ok(response.ok, 'sign in failed for ' + email + ' (' + response.status + ')');
  return { userId: response.body.user.id, email, token: response.body.access_token };
}

if (!BASE || !ANON) {
  console.error('Faltan API_URL/SUPABASE_URL y ANON_KEY/SUPABASE_ANON_KEY.');
  console.error('Local: `supabase start` y exporta `supabase status -o env`.');
  process.exit(2);
}

const A = await adminUser('a');
const B = await adminUser('b');
const garmentA = randomUUID();
const garmentB = randomUUID();
const outfitA = randomUUID();
const outfitA2 = randomUUID();
const outfitB = randomUUID();
const lookKey = 'look-' + run;
const garmentAsset = { bucket: 'garment-images', path: A.userId + '/smoke-' + garmentA + '.png' };
const lookAsset = { bucket: 'look-images', path: A.userId + '/smoke-look-' + garmentA + '.png' };

async function insertGarment(user, id, name) {
  const response = await http('/rest/v1/garments', {
    method: 'POST',
    token: user.token,
    headers: { Prefer: 'return=representation' },
    data: {
      id,
      user_id: user.userId,
      name,
      image_path: user.userId + '/smoke-' + id + '.png',
      category: 'top',
      colors: ['blanco'],
      seasons: ['verano'],
      style_tags: ['smoke'],
      tryonable: true,
      status: 'ready',
    },
  });
  ok(response.ok, 'garment insert failed (' + response.status + ')');
  created.garments.push({ id, user });
}
async function insertOutfit(user, id, occasion) {
  const outfit = await http('/rest/v1/outfits', {
    method: 'POST',
    token: user.token,
    headers: { Prefer: 'return=representation' },
    data: { id, user_id: user.userId, occasion, explanation: 'smoke circuit' },
  });
  ok(outfit.ok, 'outfit insert failed (' + outfit.status + ')');
  created.outfits.push({ id, user });
  const item = await http('/rest/v1/outfit_items', {
    method: 'POST',
    token: user.token,
    data: { outfit_id: id, garment_id: id === outfitB ? garmentB : garmentA },
  });
  ok(item.ok, 'outfit item insert failed (' + item.status + ')');
}

try {
  await step('A/B sessions and profiles', async () => {
    ok(A.userId !== B.userId, 'users must differ');
    for (const user of [A, B]) {
      const profile = await http('/rest/v1/profiles?select=id,user_id&limit=1', {
        token: user.token,
      });
      ok(profile.ok && profile.body.length === 1, 'missing profile for ' + user.email);
    }
  });

  await step('B wardrobe insert + A garment insert', async () => {
    await insertGarment(A, garmentA, 'Camiseta smoke');
    await insertGarment(B, garmentB, 'Prenda B');
  });

  await step('C outfits (A and B)', async () => {
    await insertOutfit(A, outfitA, 'Casual');
    await insertOutfit(A, outfitA2, 'Trabajo');
    await insertOutfit(B, outfitB, 'Fiesta');
  });

  await step('D look is idempotent and conflicts on changed payload', async () => {
    const payload = {
      p_name: 'Look smoke',
      p_garment_ids: [garmentA],
      p_assets: [lookAsset],
      p_key: lookKey,
    };
    const first = await http('/rest/v1/rpc/d_save_look', {
      method: 'POST',
      token: A.token,
      data: payload,
    });
    ok(first.ok && first.body?.id, 'd_save_look failed (' + first.status + ')');
    created.looks.push({ id: first.body.id, user: A });
    const retry = await http('/rest/v1/rpc/d_save_look', {
      method: 'POST',
      token: A.token,
      data: payload,
    });
    ok(retry.ok && retry.body?.id === first.body.id, 'look retry was not idempotent');
    const conflict = await http('/rest/v1/rpc/d_save_look', {
      method: 'POST',
      token: A.token,
      data: { ...payload, p_name: 'Otro nombre' },
    });
    ok(!conflict.ok, 'look key accepted a changed payload');
  });

  await step('C wear is idempotent and conflicts on another outfit', async () => {
    const key = 'wear-' + run;
    const first = await http('/rest/v1/rpc/c_mark_outfit_worn', {
      method: 'POST',
      token: A.token,
      data: { p_outfit_id: outfitA, p_key: key },
    });
    ok(first.ok && first.body?.event_id, 'c_mark_outfit_worn failed (' + first.status + ')');
    const retry = await http('/rest/v1/rpc/c_mark_outfit_worn', {
      method: 'POST',
      token: A.token,
      data: { p_outfit_id: outfitA, p_key: key },
    });
    ok(retry.ok && retry.body?.replayed === true, 'wear retry was not idempotent');
    const conflict = await http('/rest/v1/rpc/c_mark_outfit_worn', {
      method: 'POST',
      token: A.token,
      data: { p_outfit_id: outfitA2, p_key: key },
    });
    ok(!conflict.ok, 'wear key accepted another outfit');
    const count = await http('/rest/v1/outfits?id=eq.' + outfitA + '&select=worn_count', {
      token: A.token,
    });
    ok(count.ok && count.body?.[0]?.worn_count === 1, 'worn_count did not follow the event');
  });

  await step('B usage reads immutable events and current outfit composition', async () => {
    const events = await http(
      '/rest/v1/wear_event_items?select=event_id,wear_events!inner(id,outfit_id,occurred_at,user_id)&garment_id=eq.' +
        garmentA +
        '&wear_events.user_id=eq.' +
        A.userId,
      { token: A.token },
    );
    ok(events.ok && events.body.length === 1, 'expected one historical use for the garment');
    const outfits = await http(
      '/rest/v1/outfits?select=id,user_id,occasion,explanation,outfit_items(garment_id)&user_id=eq.' +
        A.userId,
      { token: A.token },
    );
    ok(outfits.ok && Array.isArray(outfits.body), 'cannot read outfits');
    const worn = outfits.body.find((outfit) => outfit.id === outfitA);
    ok(worn && worn.outfit_items.length === 1, 'current outfit composition missing');
  });

  await step('RLS: B cannot read or edit A data', async () => {
    for (const [path, label] of [
      ['/rest/v1/garments?id=eq.' + garmentA + '&select=id', 'garment'],
      ['/rest/v1/outfits?id=eq.' + outfitA + '&select=id', 'outfit'],
      ['/rest/v1/looks?id=eq.' + created.looks[0].id + '&select=id', 'look'],
    ]) {
      const response = await http(path, { token: B.token });
      ok(response.ok && response.body.length === 0, 'B can read A ' + label);
    }
    const patch = await http('/rest/v1/garments?id=eq.' + garmentA, {
      method: 'PATCH',
      token: B.token,
      headers: { Prefer: 'return=representation' },
      data: { name: 'hack' },
    });
    ok(!patch.ok || !Array.isArray(patch.body) || patch.body.length === 0, 'B can edit A garment');
  });
} finally {
  // Best-effort cleanup: delete rows with the owner token, then Auth users with service_role.
  for (const look of created.looks) {
    await http('/rest/v1/looks?id=eq.' + look.id, {
      method: 'DELETE',
      token: look.user.token,
    }).catch(() => undefined);
  }
  for (const outfit of created.outfits) {
    await http('/rest/v1/outfits?id=eq.' + outfit.id, {
      method: 'DELETE',
      token: outfit.user.token,
    }).catch(() => undefined);
  }
  for (const garment of created.garments) {
    await http('/rest/v1/garments?id=eq.' + garment.id, {
      method: 'DELETE',
      token: garment.user.token,
    }).catch(() => undefined);
  }
  if (SERVICE) {
    for (const userId of created.users) {
      await http('/auth/v1/admin/users/' + encodeURIComponent(userId), {
        method: 'DELETE',
        admin: true,
        allow: [404],
      }).catch(() => undefined);
    }
  } else if (created.outfits.length > 0) {
    console.log('Nota: sin SERVICE_ROLE_KEY los wear_events del smoke permanecen (inmutables).');
  }
}

const failed = results.filter((result) => result.status === 'FAIL');
console.log('');
console.log(
  'Resumen: ' +
    results.filter((r) => r.status === 'PASS').length +
    ' PASS · ' +
    failed.length +
    ' FAIL',
);
process.exit(failed.length > 0 ? 1 : 0);
