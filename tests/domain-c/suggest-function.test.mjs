import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../../src/contracts/outfits/index.ts';
import {
  DEMO_BOTTOM_ID,
  DEMO_TOP_ID,
  DEMO_USER,
  fixtureGarments,
} from '../../src/features/outfits/fixtures.ts';
import { fixtureCities, rainyWeather } from '../../src/lib/weather/fixtures.ts';
import { createSuggestAiProvider } from '../../supabase/functions/_shared/c-suggest-ai.mjs';
import { createSuggestOutfitsHandler } from '../../supabase/functions/_shared/c-suggest-handler.mjs';
import { parseAiSuggestions } from '../../supabase/functions/_shared/c-suggest-validation.mjs';

const SHOES_ID = 'demo-garment-shoes-001';
const allowedIds = [DEMO_TOP_ID, DEMO_BOTTOM_ID, SHOES_ID];
const city = fixtureCities[0];

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function garmentRow(garment) {
  return {
    id: garment.id,
    user_id: garment.userId,
    image_path: garment.imagePath,
    category: garment.category,
    colors: garment.colors,
    seasons: garment.seasons,
    style_tags: garment.styleTags,
    tryonable: garment.tryonable,
    status: garment.status,
    archived: garment.archived === true,
  };
}

const ownReadyRows = fixtureGarments
  .filter((garment) => garment.userId === DEMO_USER && garment.status === 'ready' && !garment.archived)
  .map(garmentRow);

function createFetcher({
  garments = ownReadyRows,
  profile = { user_id: DEMO_USER, style_tags: ['casual'], city },
  userId = DEMO_USER,
  quota = 'ok',
  quotaLog = [],
} = {}) {
  return async (input, init = {}) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) return jsonResponse({ id: userId });
    if (url.includes('/rest/v1/profiles')) return jsonResponse(profile ? [profile] : []);
    if (url.includes('/rest/v1/garments')) return jsonResponse(garments);
    if (url.includes('/rest/v1/rpc/c_suggest_quota')) {
      quotaLog.push(init.body ? JSON.parse(init.body) : null);
      if (quota === 'exceeded') {
        return jsonResponse({ code: 'P0001', message: 'QUOTA_EXCEEDED' }, 400);
      }
      if (quota === 'broken') throw new Error('la RPC de cupo no responde');
      return jsonResponse({ rows: 1 });
    }
    throw new Error('Fetch no esperado: ' + url);
  };
}

function post(body, { auth = true, origin, method = 'POST' } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) headers.Authorization = 'Bearer test-token';
  if (origin) headers.Origin = origin;
  return new Request('https://example.test/functions/v1/suggest-outfits', {
    method,
    headers,
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
}

function aiProviderFor(content, calls = []) {
  const fetcher = async (input, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url: String(input), body, headers: init.headers });
    return jsonResponse({ choices: [{ message: { content: JSON.stringify(content) } }] });
  };
  return createSuggestAiProvider({ apiKey: 'test-key', fetcher });
}

function validAiContent() {
  return {
    outfits: [
      {
        garmentIds: allowedIds,
        explanation: 'Para Casual con lluvia: arriba, abajo y calzado.',
      },
    ],
  };
}

function createHandler(options = {}) {
  return createSuggestOutfitsHandler({
    url: 'https://project.supabase.co',
    publishableKey: 'publishable-test-key',
    allowedOrigins: ['https://app.example'],
    fetcher: createFetcher(),
    weather: { async getWeather() { return rainyWeather; } },
    ai: { async suggest() { throw new Error('La IA no debería llamarse en este caso.'); } },
    ...options,
  });
}

test('AI válida: usa solo IDs propios y devuelve source ai sin fallback', async () => {
  const calls = [];
  const handler = createHandler({ ai: aiProviderFor(validAiContent(), calls) });
  const response = await handler(post({ occasion: 'Casual', city, limit: 3 }, { origin: 'https://app.example' }));
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.data.source, 'ai');
  assert.equal(payload.data.fallbackReason, null);
  assert.equal(payload.data.suggestions.length, 1);
  assert.deepEqual(payload.data.suggestions[0].garmentIds, allowedIds);
  assert.equal(payload.data.suggestions[0].occasion, 'Casual');
  assert.equal(calls.length, 1);
  assert.match(calls[0].body.messages[0].content, /Nunca inventes prendas/);
  assert.match(calls[0].body.messages[1].content, /Lluvia/);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://app.example');
});

test('JSON inválido o ID ajeno activa fallback determinista sin inventar prendas', async () => {
  const invalid = {
    outfits: [
      {
        garmentIds: [DEMO_TOP_ID, 'other-user-garment-001'],
        explanation: 'Propuesta inventada.',
      },
    ],
  };
  const handler = createHandler({ ai: aiProviderFor(invalid) });
  const response = await handler(post({ occasion: 'Casual', city }));
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.data.source, 'fallback');
  assert.equal(payload.data.fallbackReason, 'INVALID_AI_RESPONSE');
  assert.ok(payload.data.suggestions.length > 0);
  for (const suggestion of payload.data.suggestions) {
    for (const id of suggestion.garmentIds) {
      assert.ok(ownReadyRows.some((row) => row.id === id));
    }
  }
});

test('timeout total usa fallback aunque el proveedor no responda', async () => {
  const handler = createHandler({
    fetcher: createFetcher({ profile: null }),
    ai: { async suggest() { return new Promise(() => {}); } },
    aiTimeoutMs: 20,
  });
  const response = await handler(post({ occasion: 'Casual' }));
  const payload = await response.json();

  assert.equal(payload.data.source, 'fallback');
  assert.equal(payload.data.fallbackReason, 'AI_TIMEOUT');
  assert.match(payload.data.suggestions[0].explanation, /sin datos de tiempo/);
});

test('fallo de tiempo deja aviso explícito, nunca inventa meteorología', async () => {
  let captured;
  const provider = aiProviderFor(validAiContent());
  const ai = {
    async suggest(input) {
      captured = input;
      return provider.suggest(input);
    },
  };
  const handler = createHandler({
    ai,
    weather: { async getWeather() { throw new DomainError('WEATHER_UNAVAILABLE', 'sin tiempo', true); } },
  });
  const response = await handler(post({ occasion: 'Trabajo', city }));
  const payload = await response.json();

  assert.equal(payload.data.source, 'ai');
  assert.equal(payload.data.weather, null);
  assert.equal(payload.data.weatherUnavailable, true);
  assert.equal(captured.weather, undefined);
});

test('armario vacío responde INSUFFICIENT_WARDROBE y no llama a la IA', async () => {
  let aiCalls = 0;
  const handler = createHandler({
    fetcher: createFetcher({ garments: [] }),
    ai: { async suggest() { aiCalls += 1; return []; } },
  });
  const response = await handler(post({ occasion: 'Casual' }));
  const payload = await response.json();

  assert.equal(response.status, 422);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'INSUFFICIENT_WARDROBE');
  assert.equal(aiCalls, 0);
});

test('el cupo se consume con el id de la usuaria antes de llamar a la IA', async () => {
  const quotaLog = [];
  const handler = createHandler({
    ai: aiProviderFor(validAiContent()),
    fetcher: createFetcher({ quotaLog }),
  });
  const response = await handler(post({ occasion: 'Casual', city, limit: 3 }));
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.data.source, 'ai');
  assert.deepEqual(quotaLog, [{ p_user_id: DEMO_USER }]);
});

test('cupo agotado: responde 429 QUOTA_EXCEEDED sin llamar a la IA', async () => {
  const calls = [];
  const handler = createHandler({
    fetcher: createFetcher({ quota: 'exceeded' }),
    ai: aiProviderFor(validAiContent(), calls),
  });
  const response = await handler(post({ occasion: 'Casual', city, limit: 3 }));
  const payload = await response.json();

  assert.equal(response.status, 429);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'QUOTA_EXCEEDED');
  assert.equal(payload.error.retryable, false);
  assert.equal(calls.length, 0, 'con el tope agotado no se gasta una llamada a la IA');
});

test('si la RPC de cupo falla, las propuestas siguen funcionando', async () => {
  const calls = [];
  const handler = createHandler({
    fetcher: createFetcher({ quota: 'broken' }),
    ai: aiProviderFor(validAiContent(), calls),
  });
  const response = await handler(post({ occasion: 'Casual', city, limit: 3 }));
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.data.source, 'ai');
  assert.equal(calls.length, 1, 'un fallo de despliegue del tope no deja sin propuestas');
});

test('sin sesión u origen denegado se rechaza antes de leer datos', async () => {
  const handler = createHandler();
  const anonymous = await handler(post({ occasion: 'Casual' }, { auth: false }));
  assert.equal(anonymous.status, 401);
  assert.equal((await anonymous.json()).error.code, 'AUTH_REQUIRED');

  const denied = await handler(post({ occasion: 'Casual' }, { origin: 'https://evil.example' }));
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).error.code, 'ORIGIN_DENIED');

  const wrongMethod = await handler(post({ occasion: 'Casual' }, { method: 'GET' }));
  assert.equal(wrongMethod.status, 405);
});

test('validación de IA rechaza vacuías, duplicados y prendas no combinables', () => {
  const garments = fixtureGarments.filter((garment) => ownReadyRows.some((row) => row.id === garment.id));
  const options = { garments, occasion: 'Casual', limit: 3 };

  assert.throws(
    () => parseAiSuggestions({ outfits: [{ garmentIds: [DEMO_TOP_ID], explanation: 'x' }] }, options),
    (error) => error instanceof DomainError && error.code === 'INVALID_AI_RESPONSE',
  );
  assert.throws(
    () =>
      parseAiSuggestions(
        {
          outfits: [
            { garmentIds: [DEMO_TOP_ID, DEMO_TOP_ID], explanation: 'x' },
          ],
        },
        options,
      ),
    /repetidas/,
  );
  assert.throws(
    () => parseAiSuggestions({ outfits: [{ garmentIds: ['missing', DEMO_BOTTOM_ID], explanation: 'x' }] }, options),
    /no está en tu armario/,
  );
  assert.doesNotThrow(() => parseAiSuggestions(validAiContent(), options));
});
