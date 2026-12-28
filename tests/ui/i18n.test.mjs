// The app is in Spanish and English. Spanish texts are the keys of src/i18n/en.ts.
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { en, enWords } from '../../src/i18n/en.ts';
import { setLanguage, t, tWord } from '../../src/i18n/translate.ts';
import { weatherText } from '../../src/i18n/weather.ts';
import { bodyPhotoLabel, isDeleteConfirmed } from '../../src/features/account/profileView.ts';
import { validatePickedPhoto } from '../../src/features/account/bodyPhotoOnboarding.ts';
import { validateCredentials, validateSignUp } from '../../src/contracts/account/index.ts';
import { parseDisplayName } from '../../src/contracts/account/profile.ts';
import { filterGarments } from '../../src/features/wardrobe/filter.ts';
import { garmentDetail, garmentTitle, pieceLabel, similarity } from '../../src/features/inspiration/yourVersion.ts';
import { generateLooksLabel, OCCASION_OPTIONS, MOOD_OPTIONS } from '../../src/features/outfits/whatToWearModel.ts';
import { CATEGORY_LABELS, COLOR_OPTIONS, SEASON_OPTIONS, STYLE_TAG_OPTIONS } from '../../src/contracts/wardrobe/index.ts';
import { STYLE_OPTIONS, FAVORITE_COLOR_OPTIONS } from '../../src/contracts/account/style.ts';
import { weatherLabel } from '../../src/contracts/weather/index.ts';

const root = fileURLToPath(new URL('../../src', import.meta.url));
const files = readdirSync(root, { recursive: true })
  .filter((file) => /\.tsx?$/.test(file) && !file.startsWith('i18n') && !file.includes('placeholder-screen'))
  .map((file) => join(root, file));
const has = (text) => Object.hasOwn(en, text);

/** String literals an expression can give: 'a', cond ? 'a' : 'b', x ?? 'a'. */
function literals(node) {
  if (ts.isStringLiteral(node)) return [node.text];
  if (ts.isParenthesizedExpression(node)) return literals(node.expression);
  if (ts.isConditionalExpression(node)) return [...literals(node.whenTrue), ...literals(node.whenFalse)];
  if (ts.isBinaryExpression(node) && node.operatorToken.kind !== ts.SyntaxKind.PlusToken) return literals(node.right);
  return [];
}
function visit(file, look) {
  const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, kind);
  const walk = (node) => { look(node); ts.forEachChild(node, walk); };
  walk(source);
}

afterEach(() => setLanguage('es'));

test('every text of the screens and every error message has an English version', () => {
  const missing = new Set();
  for (const file of files) {
    visit(file, (node) => {
      let texts = [];
      if (ts.isCallExpression(node) && ['t', 'translate'].includes(node.expression.getText()) && node.arguments[0]) texts = literals(node.arguments[0]);
      if (ts.isNewExpression(node) && /Error$/.test(node.expression.getText())) texts = (node.arguments ?? []).slice(0, 2).flatMap(literals).filter((text) => text.includes(' '));
      if (ts.isPropertyAssignment(node) && node.name.getText() === 'message') texts = literals(node.initializer);
      texts.filter((text) => text && !has(text)).forEach((text) => missing.add(relative(root, file) + ': ' + text));
    });
  }
  assert.deepEqual([...missing], []);
});

test('screens do not show texts outside t()', () => {
  const same = new Set(['Dressipe', 'Email', 'Demo', 'Look', 'Looks', 'Outfit', 'Lookbook', '°C']);
  const props = new Set(['title', 'label', 'subtitle', 'placeholder', 'accessibilityLabel', 'accessibilityHint', 'actionLabel', 'eyebrow', 'message']);
  const loose = [];
  for (const file of files.filter((name) => name.endsWith('.tsx'))) {
    visit(file, (node) => {
      let text = '';
      if (ts.isJsxText(node)) text = node.text.trim();
      else if (ts.isJsxAttribute(node) && props.has(node.name.getText()) && node.initializer && ts.isStringLiteral(node.initializer)) text = node.initializer.text;
      if (/[a-záéíóúñ]{2}/i.test(text) && !same.has(text) && !/^(https?:|\S+@)/.test(text)) loose.push(relative(root, file) + ': ' + text);
    });
  }
  assert.deepEqual(loose, []);
});

test('Spanish texts kept in constants and models are in the dictionary too', () => {
  // Pieces of composed texts. The whole text is the key (checked in the next test).
  const units = new Set(['día', 'días', 'año', 'años', 'La contraseña debe tener al menos ', 'La foto es demasiado pequeña. Usa una de al menos ', ' píxeles.']);
  const loose = new Set();
  for (const file of files.filter((name) => /src\/(app|features|integration)\//.test(name) && !name.endsWith('/fixtures.ts'))) {
    visit(file, (node) => {
      if (!ts.isStringLiteral(node) || ts.isImportDeclaration(node.parent) || units.has(node.text)) return;
      const label = ts.isPropertyAssignment(node.parent) && ['title', 'label', 'hint'].includes(node.parent.name.getText());
      const spanish = /[áéíóúñ¿¡]/i.test(node.text) || / (de|la|el|tu|una?|para|con|que|en|no|este) /.test(' ' + node.text + ' ');
      if (!label && !spanish) return;
      if (!has(node.text) && !Object.hasOwn(enWords, node.text.toLocaleLowerCase('es'))) loose.add(relative(root, file) + ': ' + node.text);
    });
  }
  assert.deepEqual([...loose], []);
});

test('messages with a limit are translated with the current limit', () => {
  const message = (run) => { try { run(); } catch (error) { return error.message; } return assert.fail('no error'); };
  for (const text of [
    message(() => validateCredentials({ email: 'a@b.co', password: 'x' })),
    message(() => validateSignUp({ email: 'a@b.co', password: 'long-enough', displayName: '' })),
    message(() => parseDisplayName('')),
    message(() => validatePickedPhoto({ uri: 'x', mimeType: 'image/jpeg', width: 10, height: 20 })),
  ]) assert.ok(has(text), text);
  for (const unit of ['día', 'días', 'semana', 'semanas', 'mes', 'meses', 'año', 'años']) assert.ok(has('hace {count} ' + unit), unit);
});

test('translations keep the placeholders and the spaces used to join texts', () => {
  const marks = (text) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const [source, text] of Object.entries(en)) {
    assert.deepEqual(marks(text), marks(source), source);
    assert.equal(/^\s/.test(text), /^\s/.test(source), 'start: ' + source);
    assert.equal(/\s$/.test(text), /\s$/.test(source), 'end: ' + source);
    assert.doesNotMatch(text, /[ñ¿¡áéíóú]/i, source);
  }
});

test('the closed lists of the data have an English word', () => {
  const words = [...Object.values(CATEGORY_LABELS), ...COLOR_OPTIONS, ...SEASON_OPTIONS, ...STYLE_TAG_OPTIONS,
    ...[...OCCASION_OPTIONS, ...MOOD_OPTIONS].map((option) => option.label)];
  for (const word of words) assert.ok(Object.hasOwn(enWords, word.toLocaleLowerCase('es')), word);
  setLanguage('en');
  const same = ['Casual', 'Boho', 'Minimal'];
  for (const { label } of [...STYLE_OPTIONS, ...FAVORITE_COLOR_OPTIONS]) assert.ok(same.includes(label) || tWord(label) !== label, label);
  for (const code of ['0', '1', '2', '3', '45', '48', '51', '61', '63', '65', '71', '80', '95', '99', '??']) assert.ok(has(weatherLabel(code)), code);
});

test('Spanish is the source and does not change', () => {
  assert.equal(t('Volver'), 'Volver');
  assert.equal(tWord('Blanco'), 'Blanco');
  assert.equal(t('Generar {looks} looks', { looks: 3 }), 'Generar 3 looks');
});

test('English texts, numbers, dates and stored words', () => {
  setLanguage('en');
  assert.equal(t('Volver'), 'Back');
  assert.equal(t('Un texto sin traducir'), 'Un texto sin traducir');
  assert.equal(tWord('Blanco'), 'White');
  assert.equal(tWord('otoño'), 'autumn');
  assert.equal(tWord('fucsia'), 'fucsia');
  assert.equal(generateLooksLabel(3), 'Create 3 looks');
  const weather = { city: { name: 'Girona' }, temperatureC: 12.4, weatherCode: '61', precipitationMm: 1, observedAt: '' };
  assert.equal(weatherText(weather), 'Light rain · 12 °C, with rain');
  const photo = { bodyPhotoPath: 'u/body-2026-12-03T101500000Z.jpg' };
  assert.equal(bodyPhotoLabel(photo, new Date('2026-12-24T12:00:00Z')), 'Updated 3 weeks ago');
  assert.equal(isDeleteConfirmed('delete'), true);
  assert.equal(isDeleteConfirmed('eliminar'), false);
});

test('in English the wardrobe can be searched with the words on screen, and still in Spanish', () => {
  const garment = { id: 'g', userId: 'u', category: 'top', colors: ['blanco'], seasons: ['verano'], styleTags: [], status: 'ready', archived: false, name: 'Camiseta blanca' };
  setLanguage('en');
  for (const query of ['white', 'summer', 'T-shirt', 'blanca']) assert.equal(filterGarments([garment], { query }).length, 1, query);
  setLanguage('es');
  assert.equal(filterGarments([garment], { query: 'white' }).length, 0);
});

test('«Your version» shows English pieces and the same similarity', () => {
  const piece = { category: 'bag', colors: ['beige'], description: 'Bolso pequeño de tono arena' };
  const garment = { category: 'top', colors: ['blanco'], name: 'Camiseta blanca' };
  const shirt = { category: 'top', colors: ['blanco'], description: 'Camiseta blanca de corte relajado' };
  assert.equal(pieceLabel(piece), 'Bolso pequeño de tono arena');
  const before = similarity(shirt, garment);
  setLanguage('en');
  assert.equal(pieceLabel(piece), 'Beige bag');
  assert.equal(garmentTitle(garment), 'White T-shirt');
  assert.equal(garmentDetail(garment), 'Top · White');
  assert.equal(similarity(shirt, garment), before);
});
