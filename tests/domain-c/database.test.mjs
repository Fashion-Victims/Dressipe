import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

/** Migraciones C reales sobre PostgreSQL embebido: sin Supabase, red ni credenciales. */
const db = await PGlite.create();
await db.exec(readFileSync(new URL('./database.bootstrap.sql', import.meta.url), 'utf8'));
for (const migration of [
  '20261210123000_c_outfits_history.sql',
  '20261210130000_shared_demo_helpers.sql',
  '20261210132000_c_demo_readonly.sql',
  '20261216120000_c_atomic_outfit_writes.sql',
]) {
  await db.exec(
    readFileSync(new URL('../../supabase/migrations/' + migration, import.meta.url), 'utf8'),
  );
}

const A = '00000000-0000-4000-8000-000000000011';
const B = '00000000-0000-4000-8000-000000000012';
const DEMO = '00000000-0000-4000-8000-000000000001';
const TOP = '00000000-0000-4000-8000-000000000101';
const BOTTOM = '00000000-0000-4000-8000-000000000102';
const SHOES = '00000000-0000-4000-8000-000000000103';
const ARCHIVED = '00000000-0000-4000-8000-000000000104';
const FOREIGN = '00000000-0000-4000-8000-000000000105';
const OUTFIT_ONE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const OUTFIT_TWO = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const DEMO_OUTFIT = '00000000-0000-4000-8000-000000000201';

async function asUser(user, operation) {
  return db.transaction(async (tx) => {
    await tx.exec('set local role authenticated');
    await tx.query('select set_config($1, $2, true)', ['request.jwt.claim.sub', user]);
    return operation(tx);
  });
}

async function asAnon(operation) {
  return db.transaction(async (tx) => {
    await tx.exec('set local role anon');
    return operation(tx);
  });
}

function rpc(tx, name, args) {
  return tx.query('select public.' + name + '(' + args.map((_, i) => '$' + (i + 1)).join(',') + ')', args);
}

function count(result) {
  return Number(result.rows[0].count);
}

test('atomic save writes parent and items together and rejects foreign or archived garments', async () => {
  await assert.rejects(
    asUser(A, (tx) => rpc(tx, 'c_save_outfit', [OUTFIT_ONE, 'Casual', 'x', [TOP, FOREIGN]])),
    /INVALID_GARMENTS/,
  );
  await assert.rejects(
    asUser(A, (tx) => rpc(tx, 'c_save_outfit', [OUTFIT_ONE, 'Casual', 'x', [TOP, ARCHIVED]])),
    /INVALID_GARMENTS/,
  );
  assert.equal(
    count(await db.query('select count(*) from public.outfits where id = $1', [OUTFIT_ONE])),
    0,
    'a failed save leaves no parent outfit',
  );

  const saved = await asUser(A, (tx) =>
    rpc(tx, 'c_save_outfit', [OUTFIT_ONE, 'Casual', 'Camisa y vaquero.', [TOP, BOTTOM]]),
  );
  const outfit = saved.rows[0].c_save_outfit;
  assert.equal(outfit.userId, A);
  assert.deepEqual(outfit.garmentIds.sort(), [BOTTOM, TOP].sort());
  assert.equal(outfit.wornCount, 0);
  assert.equal(
    count(await db.query('select count(*) from public.outfit_items where outfit_id = $1', [OUTFIT_ONE])),
    2,
  );

  const second = await asUser(A, (tx) =>
    rpc(tx, 'c_save_outfit', [OUTFIT_TWO, 'Trabajo', 'Con zapatos.', [TOP, BOTTOM, SHOES]]),
  );
  assert.equal(second.rows[0].c_save_outfit.id, OUTFIT_TWO);
});

test('replace is atomic, RLS isolates outfits and history is read-only', async () => {
  assert.equal(count(await asUser(B, (tx) => tx.query('select count(*) from public.outfits'))), 0);
  await assert.rejects(
    asUser(B, (tx) => rpc(tx, 'c_replace_garment', [OUTFIT_ONE, TOP, SHOES])),
    /INVALID_OUTFIT/,
  );
  await assert.rejects(
    asUser(A, (tx) => tx.query('insert into public.wear_events(user_id, outfit_id, idempotency_key) values($1,$2,$3)', [A, OUTFIT_ONE, 'direct'])),
    /permission denied|row-level security/,
  );
  await assert.rejects(
    asUser(A, (tx) => tx.query('update public.wear_events set occurred_at = now()')),
    /permission denied/,
  );

  const replaced = await asUser(A, (tx) =>
    rpc(tx, 'c_replace_garment', [OUTFIT_ONE, TOP, SHOES]),
  );
  assert.deepEqual(replaced.rows[0].c_replace_garment.garmentIds.sort(), [BOTTOM, SHOES].sort());
  assert.equal(replaced.rows[0].c_replace_garment.wornCount, 0);
});

test('wear events snapshot garments, replay by key and survive outfit edits', async () => {
  const first = await asUser(A, (tx) => rpc(tx, 'c_mark_outfit_worn', [OUTFIT_ONE, 'atomic-key-1']));
  const event = first.rows[0].c_mark_outfit_worn;
  assert.equal(event.replayed, false);
  assert.deepEqual(event.garment_ids.sort(), [BOTTOM, SHOES].sort());

  const snapshot = await asUser(A, (tx) =>
    tx.query('select garment_id from public.wear_event_items where event_id = $1 order by garment_id', [event.event_id]),
  );
  assert.deepEqual(snapshot.rows.map((row) => row.garment_id).sort(), [BOTTOM, SHOES].sort());

  const replay = await asUser(A, (tx) => rpc(tx, 'c_mark_outfit_worn', [OUTFIT_ONE, 'atomic-key-1']));
  assert.equal(replay.rows[0].c_mark_outfit_worn.replayed, true);
  assert.equal(
    count(await asUser(A, (tx) => tx.query("select count(*) from public.wear_events where idempotency_key = 'atomic-key-1'"))),
    1,
  );

  await assert.rejects(
    asUser(A, (tx) => rpc(tx, 'c_mark_outfit_worn', [OUTFIT_TWO, 'atomic-key-1'])),
    /IDEMPOTENCY_CONFLICT/,
  );

  await asUser(A, (tx) => tx.query('delete from public.outfits where id = $1', [OUTFIT_ONE]));
  const survived = await asUser(A, (tx) =>
    tx.query('select id from public.wear_events where id = $1', [event.event_id]),
  );
  assert.equal(survived.rows.length, 1, 'deleting the outfit cannot rewrite the past');
  const itemsAfter = await asUser(A, (tx) =>
    tx.query('select garment_id from public.wear_event_items where event_id = $1', [event.event_id]),
  );
  assert.equal(itemsAfter.rows.length, 2);
});

test('an invalid garment rolls back the whole wear transaction', async () => {
  await db.query('update public.garments set archived = true where id = $1', [BOTTOM]);
  await assert.rejects(
    asUser(A, (tx) => rpc(tx, 'c_mark_outfit_worn', [OUTFIT_TWO, 'atomic-key-2'])),
    /INVALID_GARMENTS/,
  );
  assert.equal(
    count(await asUser(A, (tx) => tx.query("select count(*) from public.wear_events where idempotency_key = 'atomic-key-2'"))),
    0,
  );
  const outfit = await asUser(A, (tx) => tx.query('select worn_count from public.outfits where id = $1', [OUTFIT_TWO]));
  assert.equal(outfit.rows[0].worn_count, 0);
});

test('demo data is anonymously readable but the demo account cannot write', async () => {
  await db.query(
    'insert into public.outfits(id, user_id, occasion, explanation) values($1,$2,$3,$4)',
    [DEMO_OUTFIT, DEMO, 'Casual', 'Demo'],
  );
  const visible = await asAnon((tx) => tx.query('select id from public.outfits'));
  assert.deepEqual(visible.rows.map((row) => row.id), [DEMO_OUTFIT]);
  await assert.rejects(
    asUser(DEMO, (tx) => rpc(tx, 'c_save_outfit', ['00000000-0000-4000-8000-000000000301', 'Casual', 'x', [TOP]])),
    /DEMO_READ_ONLY/,
  );
  await assert.rejects(
    asUser(DEMO, (tx) => rpc(tx, 'c_mark_outfit_worn', [DEMO_OUTFIT, 'demo-key'])),
    /DEMO_READ_ONLY/,
  );
});

test.after(() => db.close());
