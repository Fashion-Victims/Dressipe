// Figma «Lookbook» (24/12): compact bento cards instead of narrow, tall ones with a full-width button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainSource } from '../ui/plainSource.mjs';
import {
  TRYON_HEIGHT,
  collageTileHeight,
  garmentsThisMonth,
  isTryonLook,
  layoutLooks,
  lookDate,
  piecesLabel,
} from '../../src/features/lookbook/lookbookLayout.ts';

const look = (id, bucket, extra = {}) => ({
  id,
  name: id,
  garmentIds: ['g1'],
  assets: bucket ? [{ bucket, path: 'u/' + id + '.png' }] : [],
  createdAt: '2026-12-10T10:00:00Z',
  ...extra,
});
const tryon = (id) => look(id, 'tryon-images');
const outfit = (id) => look(id, 'garment-images');
const shape = (rows) =>
  rows.map((row) =>
    row.kind === 'bento'
      ? ['bento', row.tall.id, ...row.small.map((x) => x.id)]
      : row.kind === 'pair'
        ? ['pair', ...row.looks.map((x) => x.id)]
        : ['wide', row.look.id],
  );

test('one try-on and three outfits give the Figma grid: tall + two small + wide', () => {
  const rows = layoutLooks([tryon('brunch'), outfit('office'), outfit('coffee'), outfit('gallery')]);
  assert.deepEqual(shape(rows), [
    ['bento', 'brunch', 'office', 'coffee'],
    ['wide', 'gallery'],
  ]);
});

test('every look appears exactly once, whatever the mix', () => {
  for (let mask = 0; mask < 64; mask += 1) {
    for (let size = 0; size <= 6; size += 1) {
      const looks = Array.from({ length: size }, (_, i) =>
        mask & (1 << i) ? tryon('t' + i) : outfit('o' + i),
      );
      const ids = shape(layoutLooks(looks)).flatMap(([, ...row]) => row);
      assert.deepEqual([...ids].sort(), looks.map((x) => x.id).sort());
    }
  }
});

test('try-ons only are paired and a single look uses the full width', () => {
  assert.deepEqual(shape(layoutLooks([tryon('a'), tryon('b'), tryon('c')])), [
    ['pair', 'a', 'b'],
    ['wide', 'c'],
  ]);
  assert.equal(isTryonLook(look('empty')), false);
});

// Expo Go (24/12): a one-garment look (a dress) next to a try-on grew past its card on the phone.
test('collage photos have a fixed height and never grow past the try-on next to them', () => {
  assert.equal(collageTileHeight(1, true), TRYON_HEIGHT);
  assert.equal(collageTileHeight(2, true) * 2 + 6, TRYON_HEIGHT);
  assert.equal(collageTileHeight(1, false), 64);
  const cards = plainSource(readFileSync(
    new URL('../../src/features/lookbook/LookCards.tsx', import.meta.url),
    'utf8',
  ));
  assert.match(cards, /style=\{\[s\.tile, \{ height \}\]\}/);
  assert.doesNotMatch(cards, /(collage|collageRow|tile|tryon|thumb): \{[^}]*flexGrow/);
});

test('the highlight counts different garments of this month only', () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const looks = [
    look('a', 'garment-images', { garmentIds: ['g1', 'g2'] }),
    look('b', 'garment-images', { garmentIds: ['g2', 'g3'] }),
    look('old', 'garment-images', { garmentIds: ['g9'], createdAt: '2026-11-10T10:00:00Z' }),
  ];
  assert.equal(garmentsThisMonth(looks, now), 3);
  assert.equal(piecesLabel(1), '1 prenda');
  assert.equal(piecesLabel(3), '3 prendas');
  assert.match(lookDate('2026-12-04T10:00:00Z', now), /^4 dic/);
  assert.match(lookDate('2025-12-04T10:00:00Z', now), /2025/);
});

test('cards open the look, share is a separate 44 px target and body photos ask first', () => {
  const read = (file) =>
    plainSource(readFileSync(new URL('../../src/features/lookbook/' + file, import.meta.url), 'utf8'));
  const cards = read('LookCards.tsx');
  assert.match(cards, /accessibilityLabel=\{'Ver ' \+ look\.name\}/);
  assert.match(cards, /accessibilityLabel=\{'Compartir ' \+ look\.name\}/);
  assert.match(cards, /hitSlop=\{\(touchTarget - SHARE\) \/ 2\}/);
  assert.match(read('LookbookScreen.tsx'), /withPhotoConsent\(look\.assets\[0\]/);
  assert.match(read('LookDetailScreen.tsx'), /withPhotoConsent\(look\?\.assets\[selected\]/);
});
