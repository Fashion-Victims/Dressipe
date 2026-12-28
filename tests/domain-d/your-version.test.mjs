// «Tu versión» as in Figma: matched garments with a similarity percentage and the missing pieces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainSource } from '../ui/plainSource.mjs';
import { COLLAGE_GAP, COLLAGE_HEIGHT, collageRows, garmentDetail, garmentTitle, similarity } from '../../src/features/inspiration/yourVersion.ts';

const piece = { category: 'top', colors: ['blanco'], description: 'Camiseta blanca de corte relajado' };
const garment = (colors, name, category = 'top') => ({ category, colors, name });

test('similarity comes from category, colour and type of garment, and is never 100', () => {
  assert.equal(similarity(piece, garment(['blanco'], 'Camiseta básica')), 95);
  assert.equal(similarity(piece, garment(['blanco'], 'Camisa de lino')), 80);
  assert.equal(similarity(piece, garment(['blanco'])), 80);
  assert.equal(similarity(piece, garment(['verde'], 'Camiseta verde')), 60);
  assert.equal(similarity(piece, garment(['verde'], 'Camisa verde')), 45);
  assert.equal(similarity(piece, garment(['blanco'], 'Camiseta', 'bottom')), 0);
});

test('free colour names of the AI are compared with the closed list of the wardrobe', () => {
  const navy = { category: 'bottom', colors: ['azul marino'], description: 'Pantalones vaqueros' };
  assert.equal(similarity(navy, garment(['azul'], 'Jeans rectos', 'bottom')), 92);
  const sand = { category: 'bag', colors: ['arena'], description: 'Bolso pequeño' };
  assert.equal(similarity(sand, garment(['marrón'], 'Bolso', 'bag')), 78);
  const twoColors = { ...piece, colors: ['blanco', 'rojo'] };
  assert.equal(similarity(twoColors, garment(['blanco'], 'Camiseta')), 78);
  assert.equal(similarity({ ...piece, colors: [] }, garment([], 'Camiseta')), 60);
});

test('garments show their name, or the category when they have none', () => {
  assert.equal(garmentTitle(garment(['blanco'], 'Camiseta básica')), 'Camiseta básica');
  assert.equal(garmentDetail(garment(['blanco', 'azul'], 'Camiseta básica')), 'Parte de arriba · Blanco, azul');
  assert.equal(garmentTitle(garment(['blanco'])), 'Parte de arriba');
  assert.equal(garmentDetail(garment(['blanco'])), 'Blanco');
});

test('the collage always fills the same height, whatever the number of garments', () => {
  assert.deepEqual(collageRows([]), []);
  for (const count of [1, 2, 3, 4, 7]) {
    const rows = collageRows(Array.from({ length: count }, (_, i) => i));
    const height = rows.reduce((sum, row) => sum + row.height, 0) + COLLAGE_GAP * (rows.length - 1);
    assert.equal(height, COLLAGE_HEIGHT, count + ' garments');
    assert.equal(rows.flatMap((row) => row.items).length, Math.min(count, 4));
  }
});

test('saving and trying on stay available, and missing pieces never lead to a shop', () => {
  const screen = plainSource(readFileSync(new URL('../../src/features/inspiration/YourVersionScreen.tsx', import.meta.url), 'utf8'));
  assert.match(screen, /label="Guardar mi versión"/);
  assert.match(screen, /label="Probar el outfit"/);
  assert.match(screen, /Aún no está en tu armario/);
  assert.doesNotMatch(screen, /comprar|tienda|precio/i);
});
