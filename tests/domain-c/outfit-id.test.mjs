// Live demo (23/12): on Expo Go «Ver outfit» failed with
// «invalid input syntax for type uuid: "outfit-1798047548012-lyr3np86ye"».
// Hermes has no crypto.randomUUID; the fallback must still be a UUID for public.outfits.id.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createOutfitId } from '../../src/features/outfits/id.ts';
import { createSupabaseOutfits } from '../../src/features/outfits/api.ts';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('createOutfitId returns a v4 UUID with randomUUID, only getRandomValues, or no crypto', () => {
  assert.equal(createOutfitId({ randomUUID: () => 'from-crypto' }), 'from-crypto');
  const viaRandomValues = createOutfitId({
    getRandomValues: (bytes) => bytes.fill(0xab),
  });
  assert.match(viaRandomValues, UUID_V4);
  assert.equal(viaRandomValues, 'abababab-abab-4bab-abab-abababababab');
  const ids = new Set();
  for (let i = 0; i < 200; i += 1) {
    const id = createOutfitId(undefined);
    assert.match(id, UUID_V4);
    ids.add(id);
  }
  assert.equal(ids.size, 200, 'ids do not repeat');
});

test('saveOutfit sends a UUID p_id when crypto.randomUUID is missing (Expo Go)', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true });
  try {
    let body;
    const outfits = createSupabaseOutfits({
      url: 'https://demo.supabase.co',
      publishableKey: 'pk-demo',
      session: async () => ({ userId: 'demo-user-001', accessToken: 'token-demo' }),
      fetcher: async (url, init = {}) => {
        body = JSON.parse(init.body);
        return new Response(
          JSON.stringify({
            id: body.p_id,
            userId: 'demo-user-001',
            garmentIds: body.p_garment_ids,
            occasion: body.p_occasion,
            explanation: body.p_explanation,
            wornCount: 0,
          }),
          { status: 200 },
        );
      },
    });
    const saved = await outfits.saveOutfit({
      garmentIds: ['g-top', 'g-bottom'],
      occasion: 'Casual',
    });
    assert.match(body.p_id, UUID_V4);
    assert.equal(saved.id, body.p_id);
  } finally {
    Object.defineProperty(globalThis, 'crypto', original);
  }
});
