/** US-12 (#90): download / share actions on the try-on result. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  exportErrorMessage,
  exportResultMessage,
  imageSourceUri,
  toastDuration,
} from '../../src/features/tryon/exportImage.ts';

const resolver = (module) => (module === 7 ? { uri: 'http://localhost/assets/tryon.png' } : null);

test('the try-on image becomes a URI for bundled demo assets and signed live images', () => {
  assert.equal(imageSourceUri(7, resolver), 'http://localhost/assets/tryon.png');
  assert.equal(
    imageSourceUri({ uri: 'https://x.supabase.co/signed/a.png?token=t' }, resolver),
    'https://x.supabase.co/signed/a.png?token=t',
  );
});

test('without an image there is nothing to download or share', () => {
  assert.equal(imageSourceUri(undefined, resolver), undefined);
  assert.equal(imageSourceUri(99, resolver), undefined);
  assert.equal(imageSourceUri({ uri: '' }, resolver), undefined);
});

test('only a finished download shows feedback; share and cancel stay quiet', () => {
  assert.equal(exportResultMessage('downloaded'), 'Imagen descargada.');
  assert.equal(exportResultMessage('shared'), undefined);
  assert.equal(exportResultMessage('cancelled'), undefined);
});

test('errors keep the adapter message or fall back to a recoverable one', () => {
  assert.equal(
    exportErrorMessage(
      { code: 'PERMISSION_DENIED', message: 'Permite guardar fotos.' },
      'download',
    ),
    'Permite guardar fotos.',
  );
  assert.match(exportErrorMessage(new Error(''), 'share'), /compartir/);
  assert.match(exportErrorMessage(undefined, 'download'), /descargar/);
});

test('download toasts close by themselves; error toasts wait for the user', () => {
  assert.equal(toastDuration('success'), 3000);
  assert.equal(toastDuration('error'), undefined);
});
