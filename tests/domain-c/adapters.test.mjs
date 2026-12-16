import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../../src/contracts/outfits/index.ts';
import { createOpenMeteoGeocoding, createOpenMeteoWeather } from '../../src/lib/weather/openMeteo.ts';
import { createSupabaseOutfits } from '../../src/features/outfits/api.ts';
import { createOutfitsRuntime } from '../../src/features/outfits/runtime.ts';
import { fixtureCities } from '../../src/features/outfits/fixtures.ts';

const barcelona = fixtureCities[0];

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function fakeFetch(handler) {
  const calls = [];
  return {
    calls,
    fetcher: async (input, init = {}) => {
      const url = String(input);
      calls.push({ url, init, method: init.method ?? 'GET' });
      return handler(url, init);
    },
  };
}

test('geocoding adapter maps simulated HTTP and ignores malformed rows', async () => {
  const fake = fakeFetch(() =>
    json({
      results: [
        { name: 'Barcelona', latitude: 41.3874, longitude: 2.1686, country_code: 'ES' },
        { name: 'Rota', latitude: 36.6, longitude: -6.3, country_code: 'ES' },
        { name: 'Rota', latitude: 14.1, longitude: 120.9, country_code: 'PH' },
        { name: 'Broken', latitude: 200, longitude: 0, country_code: 'ES' },
        { latitude: 1, longitude: 2 },
      ],
    }),
  );
  const geocoding = createOpenMeteoGeocoding({ fetcher: fake.fetcher });
  const cities = await geocoding.searchCities('bar');
  assert.equal(cities.length, 3);
  assert.equal(cities[0].name, 'Barcelona');
  assert.equal(cities[0].countryCode, 'ES');
  assert.match(fake.calls[0].url, /name=bar/);
  assert.match(fake.calls[0].url, /count=8/);
  assert.match(fake.calls[0].url, /language=es/);
  await assert.rejects(() => geocoding.searchCities('b'), /dos letras/);
});

test('geocoding adapter treats a missing results list as an empty search', async () => {
  const fake = fakeFetch(() => json({ generationtime_ms: 0.1 }));
  const geocoding = createOpenMeteoGeocoding({ fetcher: fake.fetcher });
  assert.deepEqual(await geocoding.searchCities('zzzz'), []);
});

test('weather adapter maps simulated HTTP to the published WeatherRef', async () => {
  const fake = fakeFetch(() =>
    json({
      current: {
        time: '2026-12-10T12:00',
        temperature_2m: 14,
        precipitation: 0.4,
        weather_code: 61,
      },
    }),
  );
  const weather = createOpenMeteoWeather({ fetcher: fake.fetcher });
  const result = await weather.getWeather(barcelona);
  assert.equal(result.city.name, 'Barcelona');
  assert.equal(result.observedAt, '2026-12-10T12:00:00.000Z');
  assert.equal(result.temperatureC, 14);
  assert.equal(result.precipitationMm, 0.4);
  assert.equal(result.weatherCode, '61');
  assert.match(fake.calls[0].url, /current=temperature_2m%2Cprecipitation%2Cweather_code/);
  assert.match(fake.calls[0].url, /timezone=UTC/);
});

test('weather adapter normalises network and HTTP failures without inventing data', async () => {
  const offline = createOpenMeteoWeather({
    fetcher: async () => {
      throw new Error('offline');
    },
  });
  await assert.rejects(
    () => offline.getWeather(barcelona),
    (error) =>
      error instanceof DomainError &&
      error.code === 'WEATHER_UNAVAILABLE' &&
      error.retryable === true,
  );

  const serverError = createOpenMeteoWeather({
    fetcher: async () => json({ error: true }, 500),
  });
  await assert.rejects(() => serverError.getWeather(barcelona), /no está disponible/);

  const badRequest = createOpenMeteoWeather({
    fetcher: async () => json({ error: true }, 400),
  });
  await assert.rejects(
    () => badRequest.getWeather(barcelona),
    (error) => error instanceof DomainError && error.retryable === false,
  );

  const invalid = createOpenMeteoWeather({
    fetcher: async () => new Response('not json', { status: 200 }),
  });
  await assert.rejects(
    () => invalid.getWeather(barcelona),
    (error) => error instanceof DomainError && error.code === 'INVALID_DATA',
  );

  assert.throws(
    () => createOpenMeteoWeather({ forecastUrl: 'http://insecure.example' }),
    (error) => error instanceof DomainError && error.code === 'CONFIGURATION',
  );
});

function supabaseFetch(overrides = {}) {
  return fakeFetch((url, init) => {
    const method = init.method ?? 'GET';
    const key = method + ' ' + url.split('?')[0];
    if (overrides[key]) return overrides[key](url, init);
    if (key === 'GET https://demo.supabase.co/rest/v1/outfits') {
      return json([
        {
          id: 'demo-outfit-001',
          user_id: 'demo-user-001',
          occasion: 'Casual',
          explanation: 'Camiseta y vaquero.',
          worn_count: 5,
        },
      ]);
    }
    if (key === 'GET https://demo.supabase.co/rest/v1/outfit_items') {
      return json([
        { outfit_id: 'demo-outfit-001', garment_id: 'demo-garment-top-001' },
        { outfit_id: 'demo-outfit-001', garment_id: 'demo-garment-bottom-001' },
      ]);
    }
    if (key === 'POST https://demo.supabase.co/rest/v1/rpc/c_mark_outfit_worn') {
      return json({
        event_id: 'wear-1',
        outfit_id: 'demo-outfit-001',
        occurred_at: '2026-12-10T12:00:00Z',
        replayed: false,
        garment_ids: ['demo-garment-top-001', 'demo-garment-bottom-001'],
      });
    }
    if (key === 'POST https://demo.supabase.co/rest/v1/rpc/c_save_outfit') {
      const request = JSON.parse(init.body);
      return json({
        id: request.p_id,
        userId: 'demo-user-001',
        garmentIds: request.p_garment_ids,
        occasion: request.p_occasion,
        explanation: request.p_explanation,
        wornCount: 0,
      });
    }
    if (key === 'POST https://demo.supabase.co/rest/v1/rpc/c_replace_garment') {
      const request = JSON.parse(init.body);
      return json({
        id: request.p_outfit_id,
        userId: 'demo-user-001',
        garmentIds: [
          'demo-garment-top-002',
          'demo-garment-bottom-002',
        ],
        occasion: 'Casual',
        explanation: 'Camiseta y vaquero.',
        wornCount: 5,
      });
    }
    if (key === 'GET https://demo.supabase.co/rest/v1/garments') {
      return json([
        {
          id: 'demo-garment-top-001',
          user_id: 'demo-user-001',
          image_path: 'demo-user-001/outfits/demo-garment-top-001.png',
          category: 'top',
          colors: ['blanco'],
          seasons: ['verano'],
          style_tags: ['casual'],
          tryonable: true,
          status: 'ready',
          archived: false,
        },
        {
          id: 'demo-garment-bottom-001',
          user_id: 'demo-user-001',
          image_path: 'demo-user-001/outfits/demo-garment-bottom-001.png',
          category: 'bottom',
          colors: ['azul'],
          seasons: ['invierno'],
          style_tags: ['casual'],
          tryonable: true,
          status: 'ready',
          archived: false,
        },
      ]);
    }
    if (key === 'POST https://demo.supabase.co/rest/v1/outfits') {
      return json([
        {
          id: 'new-outfit',
          user_id: 'demo-user-001',
          occasion: 'Trabajo',
          explanation: 'Camisa.',
          worn_count: 0,
        },
      ]);
    }
    if (key === 'POST https://demo.supabase.co/rest/v1/outfit_items') {
      return json([], 201);
    }
    return json({ message: 'unexpected ' + key }, 500);
  });
}

function createLiveOutfits(fake, extra = {}) {
  return createSupabaseOutfits({
    url: 'https://demo.supabase.co',
    publishableKey: 'pk-demo',
    fetcher: fake.fetcher,
    session: async () => ({ userId: 'demo-user-001', accessToken: 'token-demo' }),
    newId: () => 'new-outfit',
    ...extra,
  });
}

test('supabase adapter reads outfits through RLS and sends the session token', async () => {
  const fake = supabaseFetch();
  const outfits = createLiveOutfits(fake);
  const outfit = await outfits.getOutfit('demo-outfit-001');
  assert.equal(outfit.id, 'demo-outfit-001');
  assert.deepEqual(outfit.garmentIds, ['demo-garment-top-001', 'demo-garment-bottom-001']);
  assert.equal(outfit.wornCount, 5);
  assert.equal(fake.calls[0].init.headers.Authorization, 'Bearer token-demo');
  assert.equal(fake.calls[0].init.headers.apikey, 'pk-demo');
});

test('supabase saveOutfit uses one atomic RPC with the owned garment ids', async () => {
  const fake = supabaseFetch();
  const outfits = createLiveOutfits(fake);
  const saved = await outfits.saveOutfit({
    garmentIds: ['demo-garment-top-001', 'demo-garment-bottom-001'],
    occasion: 'Trabajo',
    explanation: 'Camisa.',
  });
  assert.equal(saved.id, 'new-outfit');
  assert.deepEqual(saved.garmentIds, ['demo-garment-top-001', 'demo-garment-bottom-001']);
  assert.equal(saved.wornCount, 0);
  const rpc = fake.calls.find((call) => call.url.includes('/rpc/c_save_outfit'));
  assert.ok(rpc, 'the atomic save RPC is used');
  assert.deepEqual(JSON.parse(rpc.init.body), {
    p_id: 'new-outfit',
    p_occasion: 'Trabajo',
    p_explanation: 'Camisa.',
    p_garment_ids: ['demo-garment-top-001', 'demo-garment-bottom-001'],
  });
  assert.ok(!fake.calls.some((call) => call.method === 'DELETE'));
});

test('supabase saveOutfit maps an RPC domain failure without compensating writes', async () => {
  const fake = supabaseFetch({
    'POST https://demo.supabase.co/rest/v1/rpc/c_save_outfit': () =>
      json({ message: 'INVALID_GARMENTS' }, 400),
  });
  const outfits = createLiveOutfits(fake);
  await assert.rejects(
    () =>
      outfits.saveOutfit({
        garmentIds: ['demo-garment-top-001', 'demo-garment-bottom-001'],
        occasion: 'Trabajo',
      }),
    (error) => error instanceof DomainError && error.code === 'INVALID_GARMENTS',
  );
  assert.ok(!fake.calls.some((call) => call.method === 'DELETE'));
});

test('supabase replaceGarment uses one atomic RPC and preserves the immutable history', async () => {
  const fake = supabaseFetch();
  const outfits = createLiveOutfits(fake);
  const replaced = await outfits.replaceGarment({
    outfitId: 'demo-outfit-001',
    fromGarmentId: 'demo-garment-top-001',
    toGarmentId: 'demo-garment-top-002',
  });
  assert.ok(replaced.garmentIds.includes('demo-garment-top-002'));
  assert.equal(replaced.wornCount, 5);
  const rpc = fake.calls.find((call) => call.url.includes('/rpc/c_replace_garment'));
  assert.deepEqual(JSON.parse(rpc.init.body), {
    p_outfit_id: 'demo-outfit-001',
    p_from_garment_id: 'demo-garment-top-001',
    p_to_garment_id: 'demo-garment-top-002',
  });
  assert.ok(!fake.calls.some((call) => call.method === 'DELETE'));
});

test('supabase markOutfitWorn uses the idempotent RPC and maps the event', async () => {
  const fake = supabaseFetch();
  const outfits = createLiveOutfits(fake);
  const marked = await outfits.markOutfitWorn({
    outfitId: 'demo-outfit-001',
    idempotencyKey: 'kit-wear-key-1',
  });
  assert.equal(marked.replayed, false);
  assert.equal(marked.event.id, 'wear-1');
  assert.equal(marked.event.idempotencyKey, 'kit-wear-key-1');
  assert.equal(marked.outfit.wornCount, 5);
  const rpc = fake.calls.find((call) => call.url.includes('/rpc/c_mark_outfit_worn'));
  assert.deepEqual(JSON.parse(rpc.init.body), {
    p_outfit_id: 'demo-outfit-001',
    p_key: 'kit-wear-key-1',
  });
});

test('supabase adapter maps auth, forbidden and idempotency failures to domain errors', async () => {
  const noSession = createSupabaseOutfits({
    url: 'https://demo.supabase.co',
    publishableKey: 'pk-demo',
    fetcher: supabaseFetch().fetcher,
    session: async () => null,
  });
  await assert.rejects(
    () => noSession.getOutfit('demo-outfit-001'),
    (error) => error instanceof DomainError && error.code === 'SESSION_REQUIRED',
  );

  const unauthorized = createLiveOutfits(
    supabaseFetch({
      'GET https://demo.supabase.co/rest/v1/outfits': () => json({ message: 'jwt' }, 401),
    }),
  );
  await assert.rejects(
    () => unauthorized.getOutfit('demo-outfit-001'),
    (error) => error instanceof DomainError && error.code === 'SESSION_EXPIRED',
  );

  const conflict = createLiveOutfits(
    supabaseFetch({
      'POST https://demo.supabase.co/rest/v1/rpc/c_mark_outfit_worn': () =>
        json({ message: 'IDEMPOTENCY_CONFLICT' }, 409),
    }),
  );
  await assert.rejects(
    () => conflict.markOutfitWorn({ outfitId: 'demo-outfit-001', idempotencyKey: 'k' }),
    (error) => error instanceof DomainError && error.code === 'IDEMPOTENCY_CONFLICT',
  );

  assert.throws(
    () =>
      createSupabaseOutfits({
        url: 'http://demo.supabase.co',
        publishableKey: 'pk-demo',
        session: async () => null,
      }),
    /HTTPS/,
  );
  assert.throws(
    () =>
      createSupabaseOutfits({
        url: 'https://demo.supabase.co',
        publishableKey: '',
        session: async () => null,
      }),
    /clave pública/,
  );
});

test('supabase suggestOutfits degrades explicitly when weather is unavailable', async () => {
  const fake = supabaseFetch();
  const outfits = createLiveOutfits(fake, {
    weather: {
      getWeather: async () => {
        throw new DomainError('WEATHER_UNAVAILABLE', 'sin tiempo', true);
      },
    },
  });
  const suggestions = await outfits.suggestOutfits({
    occasion: 'Casual',
    city: barcelona,
  });
  assert.ok(suggestions.length > 0);
  assert.match(suggestions[0].explanation, /sin datos de tiempo/);
});

test('runtime switches fixture and live adapters without touching screens', async () => {
  const session = async () => ({ userId: 'demo-user-001', accessToken: 'token-demo' });
  const fixture = createOutfitsRuntime({}, { session });
  assert.equal(fixture.mode, 'fixture');
  assert.equal((await fixture.outfits.getOutfit('demo-outfit-001')).id, 'demo-outfit-001');
  assert.equal((await fixture.weather.getWeather(barcelona)).city.name, 'Barcelona');

  const live = createOutfitsRuntime(
    {
      EXPO_PUBLIC_OUTFITS_MODE: 'live',
      EXPO_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pk-demo',
    },
    { session },
  );
  assert.equal(live.mode, 'live');
  for (const operation of [
    'suggestOutfits',
    'getOutfit',
    'saveOutfit',
    'replaceGarment',
    'listOutfitsByGarment',
    'markOutfitWorn',
  ]) {
    assert.equal(typeof live.outfits[operation], 'function');
  }
});
