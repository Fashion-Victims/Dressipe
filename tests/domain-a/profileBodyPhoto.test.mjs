// Live demo (24/12): the profile showed an icon instead of the user's own body photo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMockProfile, demoBodyPhotoUri } from '../../src/features/account/mock.ts';

const read = (file) =>
  readFileSync(new URL('../../src/features/account/' + file, import.meta.url), 'utf8');
const photo = (uri) => ({ uri, mimeType: 'image/jpeg', sizeBytes: 10 });

test('demo: the profile can show the uploaded body photo until it is replaced or deleted', async () => {
  let time = '2026-12-24T10:00:00Z';
  const profile = createMockProfile({ now: () => new Date(time) });
  const first = await profile.uploadBodyPhoto(photo('file:///first.jpg'));
  assert.equal(demoBodyPhotoUri(first.bodyPhotoAsset.path), 'file:///first.jpg');

  time = '2026-12-24T11:00:00Z';
  const second = await profile.uploadBodyPhoto(photo('file:///second.jpg'));
  assert.equal(demoBodyPhotoUri(first.bodyPhotoAsset.path), undefined);
  assert.equal(demoBodyPhotoUri(second.bodyPhotoAsset.path), 'file:///second.jpg');

  await profile.deleteBodyPhoto();
  assert.equal(demoBodyPhotoUri(second.bodyPhotoAsset.path), undefined);
});

test('live signs the private photo; the card shows it whole and falls back to the icon', () => {
  assert.match(read('profileRuntime.ts'), /bodyPhotoUri: \(asset\) => lookups\.signedUrl\(asset\)/);
  const screen = read('ProfileScreen.tsx');
  assert.match(
    screen,
    /<BodyPhotoThumb key=\{screen\.bodyPhotoUri\} uri=\{screen\.bodyPhotoUri\} \/>/,
  );
  assert.match(screen, /resizeMode="contain"\s+onError=\{\(\) => setFailed\(true\)\}/);
  assert.match(screen, /name="accessibility-new"/);
});

test('the profile refreshes when the user comes back from changing the photo', () => {
  assert.match(read('useProfileScreen.ts'), /useFocusEffect\(/);
});
