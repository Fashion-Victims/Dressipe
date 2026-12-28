// Tab headers like «Hoy» (24/12): Armario, Probador, Inspiración and Lookbook drop the top bar and
// show eyebrow + big title + profile avatar inside the screen, as in Stitch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainSource } from './plainSource.mjs';

const read = (path) => plainSource(readFileSync(new URL('../../src/' + path, import.meta.url), 'utf8'));

test('all five tabs hide the top bar and «Me pongo» is now called «Probador»', () => {
  const layout = read('app/(tabs)/_layout.tsx');
  assert.match(
    layout,
    /TAB_HEADER_SCREENS = \['today', 'wardrobe', 'what-to-wear', 'inspiration', 'lookbook'\]/,
  );
  assert.match(layout, /\{ name: 'what-to-wear', title: 'Probador'/);
  assert.doesNotMatch(layout, /Me pongo|BackButton|Generador de looks/);
});

test('the tab routes pass the profile avatar to their screens', () => {
  for (const [route, screen] of [
    ['wardrobe', 'WardrobeScreen'],
    ['what-to-wear', 'WhatToWearScreenView'],
    ['inspiration', 'InspirationScreen'],
    ['lookbook', 'LookbookScreen'],
  ]) {
    const source = read('app/(tabs)/' + route + '.tsx');
    assert.match(
      source,
      new RegExp('<' + screen + '[^>]* headerAside=\\{<TabProfileAvatar />\\} />'),
      route,
    );
  }
});

test('screens render the avatar next to their title and add the safe-area top padding', () => {
  const wardrobe = read('features/wardrobe/WardrobeScreen.tsx');
  assert.match(wardrobe, /\{headerAside \?\? \(tools && <CountPill>/);
  assert.match(wardrobe, /paddingTop: insets\.top \+ 24/);
  const probador = read('features/outfits/WhatToWearScreen.tsx');
  assert.match(probador, /paddingTop: insets\.top \+ spacing\.lg/);
  assert.match(probador, /\{headerAside\}/);
  const page = read('features/lookbook/ui.tsx');
  assert.match(page, /aside \? \{ paddingTop: insets\.top \+ spacing\.lg \} : null/);
  assert.match(page, /\{heading\}<\/View>\{aside\}/);
  assert.match(
    read('features/lookbook/LookbookScreen.tsx'),
    /eyebrow="Tus outfits guardados" title="Looks para repetir\." aside=\{headerAside\}/,
  );
  assert.match(
    read('features/inspiration/InspirationScreen.tsx'),
    /eyebrow="Combina la inspiración con tu armario" title="Un look que te gusta\. Un armario que ya tienes\." aside=\{headerAside\}/,
  );
});

test('the avatar button is shared UI and the photo is resolved in the integration layer', () => {
  const ui = read('ui/components.tsx');
  assert.match(ui, /export function ProfileAvatarButton/);
  assert.match(ui, /accessibilityLabel="Abrir perfil"/);
  assert.doesNotMatch(ui, /expo-router|features\//, 'shared UI stays free of routing and domains');
  const avatar = read('integration/TabProfileAvatar.tsx');
  assert.match(avatar, /runtime\.avatarUri\(profile\.avatarAsset\)/);
  assert.match(avatar, /useFocusEffect/);
  assert.match(avatar, /router\.push\('\/profile'\)/);
});
