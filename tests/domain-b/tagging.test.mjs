import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGarmentTags, parseUpdateGarmentTags } from '../../src/contracts/wardrobe/index.ts';
import {
  emptyTags,
  initialTaggingState,
  tagsFromGarment,
  taggingReducer,
} from '../../src/features/wardrobe/taggingMachine.ts';

const user = 'demo-user-001';
const tags = {
  category: 'top',
  colors: ['blanco', 'blanco'],
  seasons: ['verano'],
  styleTags: ['casual'],
  tryonable: true,
};

test('AI tags are validated: category, at least one colour and season, boolean tryonable', () => {
  const parsed = parseGarmentTags(tags);
  assert.deepEqual(parsed.colors, ['blanco']);
  assert.equal(parsed.tryonable, true);
  assert.throws(() => parseGarmentTags({ ...tags, category: 'hat' }), /categoría/);
  assert.throws(() => parseGarmentTags({ ...tags, colors: [] }), /color/);
  assert.throws(() => parseGarmentTags({ ...tags, seasons: [] }), /temporada/);
  assert.throws(() => parseGarmentTags({ ...tags, tryonable: 'yes' }), /probable/);
  assert.throws(() => parseGarmentTags(null), /no son válidos|no válidos/);
});

test('saving tags keeps authorship: a draft cannot target another user', () => {
  const update = parseUpdateGarmentTags({ id: 'g-1', userId: user, tags }, user);
  assert.equal(update.id, 'g-1');
  assert.throws(() => parseUpdateGarmentTags({ id: 'g-1', userId: 'bob', tags }, user), /armario/);
});

test('the tagging machine goes from AI suggestion to saved and keeps manual fallback', () => {
  const start = initialTaggingState(emptyTags());
  assert.equal(start.status, 'loading');

  const ai = taggingReducer(start, { type: 'aiLoaded', tags: parseGarmentTags(tags) });
  assert.equal(ai.status, 'editing');
  assert.equal(ai.source, 'ai');

  const edited = taggingReducer(ai, {
    type: 'edit',
    tags: { ...ai.tags, styleTags: ['formal'] },
  });
  assert.deepEqual(edited.tags.styleTags, ['formal']);

  const saving = taggingReducer(edited, { type: 'saving' });
  assert.equal(saving.status, 'saving');
  const saved = taggingReducer(saving, {
    type: 'saved',
    garment: { id: 'g-1', userId: user, ...edited.tags, status: 'ready' },
  });
  assert.equal(saved.status, 'saved');
});

test('AI failure falls back to a manual form and save errors are recoverable', () => {
  const fallback = taggingReducer(initialTaggingState(emptyTags()), {
    type: 'fallback',
    tags: emptyTags('dress'),
    message: 'No hemos podido analizar la prenda.',
    code: 'NOT_A_GARMENT',
  });
  assert.equal(fallback.status, 'editing');
  assert.equal(fallback.source, 'manual');
  assert.equal(fallback.tags.category, 'dress');
  assert.match(fallback.notice, /analizar/);
  assert.equal(fallback.noticeCode, 'NOT_A_GARMENT');

  const failed = taggingReducer(fallback, {
    type: 'saveFail',
    error: { code: 'NETWORK', message: 'Sin conexión', retryable: true },
  });
  assert.equal(failed.status, 'error');
  assert.equal(failed.error.retryable, true);
  assert.equal(failed.tags.category, 'dress');
  assert.equal(taggingReducer(failed, { type: 'reload' }).status, 'loading');
});

test('existing garment tags can seed the manual form', () => {
  const garment = {
    id: 'g-1',
    userId: user,
    imagePath: user + '/a.jpg',
    category: 'bottom',
    colors: ['azul'],
    seasons: ['invierno'],
    styleTags: ['diario'],
    tryonable: true,
    status: 'ready',
  };
  assert.deepEqual(tagsFromGarment(garment), {
    category: 'bottom',
    colors: ['azul'],
    seasons: ['invierno'],
    styleTags: ['diario'],
    tryonable: true,
  });
});
