/**
 * US-16 (#90): display name chosen at sign-up and private profile picture.
 * Contract rules, fixture mock and the real Supabase adapter against a simulated fetch.
 * RLS on `avatars` and profiles.display_name is covered by pgTAP (supabase/tests).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AVATAR_BUCKET,
  DISPLAY_NAME_MAX,
  cleanDisplayName,
  parseAvatarUpload,
  parseProfile,
  parseProfileUpdate,
  validateSignUp,
} from '../../src/contracts/account/index.ts';
import { consumePublicProfile, publishProfilePort } from '../../src/contracts/account/ports.ts';
import { createMockProfile, demoAvatarUri } from '../../src/features/account/mock.ts';
import { createSupabaseProfile, mapProfileRow } from '../../src/features/account/profileApi.ts';
import { createDemoAccountStore, demoSignUpName } from '../../src/features/account/demoAccount.ts';
import { displayNameFor, avatarInitials } from '../../src/features/account/profileView.ts';
import { completeProfile } from '../../src/features/account/fixtures.ts';

const user = 'demo-user-001';
const session = { userId: user, email: 'demo@dressipe.app', accessToken: 'jwt', isDemo: false };
const photo = (size = 10, uri = 'file:///a.jpg') => ({
  uri,
  mimeType: 'image/jpeg',
  sizeBytes: size,
});
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('names are trimmed, inner spaces collapsed and limited to 40 characters', () => {
  assert.equal(cleanDisplayName('  Ana   María '), 'Ana María');
  assert.equal(cleanDisplayName(''), null);
  assert.equal(cleanDisplayName('   '), null);
  assert.equal(cleanDisplayName('a'.repeat(DISPLAY_NAME_MAX)), 'a'.repeat(DISPLAY_NAME_MAX));
  assert.equal(cleanDisplayName('a'.repeat(DISPLAY_NAME_MAX + 1)), null);
  assert.equal(cleanDisplayName('Ana\u0000'), null);
  assert.equal(cleanDisplayName(42), null);
});

test('sign-up requires a name; the profile edit accepts only a valid one', () => {
  assert.equal(
    validateSignUp({ email: 'A@B.co', password: 'secret123', displayName: ' Lu ' }).displayName,
    'Lu',
  );
  assert.throws(() => validateSignUp({ email: 'a@b.co', password: 'secret123' }), {
    code: 'INVALID_NAME',
  });
  assert.deepEqual(parseProfileUpdate({ displayName: '  Clara ' }), { displayName: 'Clara' });
  assert.throws(() => parseProfileUpdate({ displayName: '' }), { code: 'INVALID_INPUT' });
  assert.throws(() => parseProfileUpdate({ avatarAsset: { bucket: 'avatars', path: 'x' } }), {
    code: 'INVALID_INPUT',
  });
});

test('old v1.1 profiles without name or avatar stay valid; foreign avatars are rejected', () => {
  const legacy = {
    id: 'p',
    userId: user,
    styleTags: [],
    city: null,
    bodyPhotoPath: null,
    consent: null,
  };
  const parsed = parseProfile(legacy, user);
  assert.equal(parsed.displayName, null);
  assert.equal(parsed.avatarAsset, null);
  const withAvatar = parseProfile({ ...legacy, avatarPath: user + '/avatar-1.jpg' }, user);
  assert.deepEqual(withAvatar.avatarAsset, { bucket: AVATAR_BUCKET, path: user + '/avatar-1.jpg' });
  assert.throws(() => parseProfile({ ...legacy, avatarPath: 'other-user/avatar.jpg' }, user), {
    code: 'FORBIDDEN_ASSET',
  });
  assert.throws(
    () =>
      parseProfile(
        { ...legacy, avatarAsset: { bucket: 'body-photos', path: user + '/a.jpg' } },
        user,
      ),
    { code: 'FORBIDDEN_ASSET' },
  );
});

test('avatars are images up to 2 MB', () => {
  assert.equal(parseAvatarUpload(photo()).mimeType, 'image/jpeg');
  assert.throws(() => parseAvatarUpload(photo(2 * 1024 * 1024 + 1)), { code: 'PHOTO_TOO_LARGE' });
  assert.throws(() => parseAvatarUpload({ ...photo(), mimeType: 'image/gif' }), {
    code: 'INVALID_INPUT',
  });
});

test('demo: the sign-up name reaches the new profile, like handle_new_user()', async () => {
  const account = createDemoAccountStore();
  const outcome = await account.signUp({
    email: 'lu@example.com',
    password: 'secret123',
    displayName: ' Lu ',
  });
  assert.equal(demoSignUpName(outcome.session.userId), 'Lu');
  const profile = createMockProfile({
    scenario: 'empty',
    session: () => account.getSession(),
    signUpName: demoSignUpName,
  });
  assert.equal((await profile.getProfile()).displayName, 'Lu');
  assert.equal((await profile.updateProfile({ displayName: 'Lucía' })).displayName, 'Lucía');
});

test('demo: avatar upload replaces the old one and account deletion removes it', async () => {
  const profile = createMockProfile({ now: () => new Date('2026-12-20T10:00:00Z') });
  const first = await profile.uploadAvatar(photo(10, 'file:///first.jpg'));
  assert.equal(first.avatarAsset.bucket, 'avatars');
  assert.ok(first.avatarAsset.path.startsWith(user + '/avatar-'));
  assert.equal(demoAvatarUri(first.avatarAsset.path), 'file:///first.jpg');

  const cleared = await profile.deleteAvatar();
  assert.equal(cleared.avatarAsset, null);
  assert.equal(demoAvatarUri(first.avatarAsset.path), undefined);

  await profile.uploadAvatar(photo());
  assert.equal(profile.inspect().storedAvatars.length, 1);
  await profile.deleteAccount();
  assert.deepEqual(profile.inspect().storedAvatars, []);
});

test('the public port publishes uploadAvatar/deleteAvatar with the Result envelope', async () => {
  const port = publishProfilePort(createMockProfile());
  const tooBig = await port.uploadAvatar(photo(3 * 1024 * 1024));
  assert.equal(tooBig.ok, false);
  assert.equal(tooBig.error.code, 'PHOTO_TOO_LARGE');
  const ok = await consumePublicProfile(port).uploadAvatar(photo());
  assert.equal(ok.avatarAsset.bucket, 'avatars');
});

test('live: rows map display_name/avatar_path and the avatar goes to avatars/<user>/', async () => {
  const row = (changes = {}) => ({
    id: 'p-1',
    user_id: user,
    style_tags: [],
    city: null,
    body_photo_path: null,
    consent: null,
    display_name: 'Clara',
    avatar_path: user + '/avatar-old.jpg',
    ...changes,
  });
  assert.equal(mapProfileRow(row(), user).displayName, 'Clara');

  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? 'GET', body: init.body });
    if (String(url).startsWith('file:'))
      return new Response(
        new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }),
      );
    if (String(url).includes('/storage/')) return json({ Key: 'ok' });
    if (init.method === 'PATCH') return json([row(JSON.parse(init.body))]);
    return json([row()]);
  };
  const live = createSupabaseProfile({
    url: 'https://project.supabase.co',
    publishableKey: 'pk',
    fetcher,
    session: async () => session,
    now: () => new Date('2026-12-20T10:00:00Z'),
  });

  const renamed = await live.updateProfile({ displayName: '  Clara  B ' });
  assert.equal(renamed.displayName, 'Clara B');
  assert.deepEqual(JSON.parse(calls.find((c) => c.method === 'PATCH').body), {
    display_name: 'Clara B',
  });

  calls.length = 0;
  const updated = await live.uploadAvatar(photo());
  assert.equal(updated.avatarAsset.path, user + '/avatar-2026-12-20T100000000Z.jpg');
  const upload = calls.find((c) => c.method === 'POST' && c.url.includes('/storage/'));
  assert.equal(
    upload.url,
    'https://project.supabase.co/storage/v1/object/avatars/demo-user-001/avatar-2026-12-20T100000000Z.jpg',
  );
  assert.ok(
    calls.some(
      (c) => c.method === 'DELETE' && c.url.endsWith('/avatars/demo-user-001/avatar-old.jpg'),
    ),
  );

  calls.length = 0;
  await live.deleteAvatar();
  assert.ok(calls.some((c) => c.method === 'DELETE' && c.url.includes('/avatars/')));
  assert.deepEqual(JSON.parse(calls.find((c) => c.method === 'PATCH').body), { avatar_path: null });
});

test('the profile shows the chosen name, or one derived from the email as a fallback', () => {
  assert.equal(displayNameFor(completeProfile, 'demo@dressipe.app'), 'Clara');
  assert.equal(
    displayNameFor({ ...completeProfile, displayName: null }, 'ana.lopez@x.com'),
    'Ana Lopez',
  );
  assert.equal(avatarInitials('Ana María López'), 'AM');
  assert.equal(avatarInitials(''), '?');
});

test('the avatar crop is a centered square, scaled down to 512 px at most', async () => {
  const { planAvatarCrop } = await import('../../src/features/account/profileView.ts');
  assert.deepEqual(planAvatarCrop(1000, 1600), {
    crop: { originX: 0, originY: 300, width: 1000, height: 1000 },
    size: 512,
  });
  assert.deepEqual(planAvatarCrop(300, 200).crop, {
    originX: 50,
    originY: 0,
    width: 200,
    height: 200,
  });
  assert.equal(planAvatarCrop(300, 200).size, 200);
});
