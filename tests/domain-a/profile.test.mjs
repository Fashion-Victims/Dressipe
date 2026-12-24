import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DELETE_CONFIRM_WORD,
  PRIVACY_POINTS,
  bodyPhotoLabel,
  citySummary,
  displayNameFromEmail,
  hasBodyPhoto,
  initialsFromEmail,
  isDeleteConfirmed,
  preferenceSummary,
  styleSummary,
} from '../../src/features/account/profileView.ts';
import { bodyPhotoPathFor } from '../../src/contracts/account/profile.ts';
import { createMockProfile } from '../../src/features/account/mock.ts';
import { completeProfile, demoSession, emptyProfile } from '../../src/features/account/fixtures.ts';

test('the profile name and initials come from the email safely', () => {
  assert.equal(displayNameFromEmail('elena.almansa@example.com'), 'Elena Almansa');
  assert.equal(displayNameFromEmail('demo@dressipe.app'), 'Demo');
  assert.equal(displayNameFromEmail('x_y-z@example.com'), 'X Y Z');
  assert.equal(displayNameFromEmail('@example.com'), 'Tu cuenta');
  assert.equal(initialsFromEmail('elena.almansa@example.com'), 'EA');
  assert.equal(initialsFromEmail('@example.com'), 'TC');
});

test('style, city and body photo summaries handle complete and empty profiles', () => {
  assert.equal(styleSummary(completeProfile), 'Casual · Minimal');
  assert.equal(
    styleSummary({ ...completeProfile, styleTags: ['sporty', 'classic'] }),
    'Deportivo · Clásico',
  );
  assert.equal(citySummary(completeProfile), 'Barcelona');
  assert.equal(preferenceSummary(completeProfile), 'Casual · Minimal · Barcelona');
  assert.equal(hasBodyPhoto(completeProfile), true);
  assert.equal(bodyPhotoLabel(completeProfile), 'Foto añadida');

  assert.equal(styleSummary(emptyProfile), 'Sin estilo todavía');
  assert.equal(citySummary(emptyProfile), 'Sin ciudad todavía');
  assert.equal(hasBodyPhoto(emptyProfile), false);
  assert.equal(bodyPhotoLabel(emptyProfile), 'Añade una foto de cuerpo entero');
});

test('the body photo label says when the photo was updated', () => {
  const now = new Date(2026, 11, 24, 12);
  const label = (year, month, day) =>
    bodyPhotoLabel(
      {
        ...completeProfile,
        bodyPhotoPath: bodyPhotoPathFor(
          completeProfile.userId,
          'image/jpeg',
          new Date(year, month - 1, day, 12).toISOString(),
        ),
      },
      now,
    );
  assert.equal(label(2026, 12, 24), 'Actualizada hoy');
  assert.equal(label(2026, 12, 23), 'Actualizada ayer');
  assert.equal(label(2026, 12, 20), 'Actualizada hace 4 días');
  assert.equal(label(2026, 12, 17), 'Actualizada hace 1 semana');
  assert.equal(label(2026, 12, 3), 'Actualizada hace 3 semanas');
  assert.equal(label(2026, 11, 20), 'Actualizada hace 1 mes');
  assert.equal(label(2025, 10, 1), 'Actualizada hace 1 año');
});

test('privacy copy covers consent, AI, Clothsy and 24-hour expiry', () => {
  const text = PRIVACY_POINTS.join(' ');
  assert.match(text, /18/);
  assert.match(text, /IA/);
  assert.match(text, /Clothsy/);
  assert.match(text, /24 h/);
  assert.match(text, /privados/);
});

test('the fixture profile supports the account-delete flow used by the screen', async () => {
  const profile = createMockProfile({ session: async () => demoSession });
  assert.equal((await profile.getProfile()).id, completeProfile.id);
  await profile.deleteAccount();
  assert.equal(profile.inspect().deleted, true);
  await assert.rejects(
    () => profile.getProfile(),
    (error) => {
      assert.equal(error.code, 'SESSION_REQUIRED');
      return true;
    },
  );
});

test('account deletion needs the confirmation word typed exactly', () => {
  assert.equal(DELETE_CONFIRM_WORD, 'ELIMINAR');
  assert.equal(isDeleteConfirmed('ELIMINAR'), true);
  assert.equal(isDeleteConfirmed('  eliminar '), true);
  assert.equal(isDeleteConfirmed(''), false);
  assert.equal(isDeleteConfirmed('ELIMINA'), false);
  assert.equal(isDeleteConfirmed('ELIMINAR YA'), false);
});
