// QA 24/12 (bloque C, fallos 1 y 2): en «Hoy» la tarjeta entera tiene que abrir la prenda.
// Antes solo la miniatura/flecha de 28 px era enlace; el resto de la card no respondía al toque.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainSource } from '../ui/plainSource.mjs';

const screen = plainSource(readFileSync(
  new URL('../../src/features/outfits/TodayScreen.tsx', import.meta.url),
  'utf8',
));

function section(from, to) {
  const start = screen.indexOf(from);
  assert.ok(start >= 0, 'missing ' + from);
  const end = screen.indexOf(to, start + from.length);
  assert.ok(end > start, 'missing ' + to);
  return screen.slice(start, end);
}

test('the whole «Olvidado en tu armario» card opens the garment detail', () => {
  const forgotten = section('function ForgottenSection', 'function HeroFrame');
  // La tarjeta completa es el enlace: Link envuelve un Pressable con etiqueta de accesibilidad.
  assert.match(
    forgotten,
    /<Link[\s\S]*?href=\{\{ pathname: '\/garments\/\[id\]', params: \{ id: garment\.id \} \}\}[\s\S]*?asChild[\s\S]*?<Pressable[\s\S]*?accessibilityLabel=\{'Abrir detalle de '/,
    'the card itself must be the link to /garments/[id]',
  );
  assert.match(forgotten, /accessibilityRole="button"/);
  // Style array rompe el <a> de web: Link asChild necesita un objeto plano.
  assert.match(
    forgotten,
    /style=\{StyleSheet\.flatten\(\[styles\.forgottenCard, \{ minHeight: 44 \}\]\)\}/,
  );
  assert.match(forgotten, /minHeight: 44/);
});

test('the whole «Último look guardado» floating card is the touch target, not only the 28px arrow', () => {
  const popover = section('function GarmentPopover', 'function LookCarouselCard');
  assert.match(
    popover,
    /<Link href=\{\{ pathname: '\/garments\/\[id\]', params: \{ id: garment\.id \} \}\} asChild>[\s\S]*?<Pressable[\s\S]*?accessibilityLabel=\{'Abrir detalle de '/,
    'the floating card must be the link to /garments/[id]',
  );
  assert.match(
    popover,
    /style=\{StyleSheet\.flatten\(\[styles\.popover, \{ minHeight: 44 \}\]\)\}/,
    'the card keeps a flat style and a >=44px target',
  );
  // La flecha queda como icono decorativo: ya no es un enlace de 28×28.
  assert.match(popover, /<View style=\{styles\.popoverArrow\} pointerEvents="none">/);
  assert.doesNotMatch(
    popover,
    /<Pressable[^>]*style=\{styles\.popoverArrow\}/,
    'the 28px arrow must not be the only pressable',
  );
  assert.ok(
    popover.indexOf('<Link') < popover.indexOf('popoverArrow'),
    'the link wraps the whole card before the arrow icon',
  );
});
