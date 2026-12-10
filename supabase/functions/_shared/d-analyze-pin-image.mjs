import { Buffer } from 'node:buffer';
import { AnalyzePinError, MAX_INSPIRATION_IMAGE_BYTES, parseAnalyzePinRequest } from '../../../src/contracts/lookbook/analyzePin.ts';
import { fetchPublicResource, imageType } from './d-safe-url.mjs';

export function validatePinImage(image) {
  const parsed = parseAnalyzePinRequest({ image }).image;
  const bytes = Buffer.from(parsed.base64, 'base64');
  if (bytes.toString('base64') !== parsed.base64) {
    throw new AnalyzePinError('INVALID_IMAGE', 'La imagen no es válida.');
  }
  let actual;
  try { actual = imageType(bytes); } catch { /* WebP has a distinct RIFF container. */ }
  if (bytes.length >= 20 && bytes.toString('ascii', 0, 4) === 'RIFF'
    && bytes.toString('ascii', 8, 12) === 'WEBP'
    && ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('ascii', 12, 16))
    && bytes.readUInt32LE(4) + 8 === bytes.length) actual = 'image/webp';
  if (!actual || actual !== parsed.mimeType) {
    throw new AnalyzePinError('INVALID_IMAGE', 'El contenido no coincide con una imagen JPG, PNG o WebP.');
  }
  return parsed;
}

/** Only verified bytes reach vision; external image URLs are never handed to the provider. */
export async function resolvePinImage(input, loadResource = fetchPublicResource) {
  const parsed = parseAnalyzePinRequest(input);
  if ('image' in parsed) return { image: validatePinImage(parsed.image) };
  let resource;
  try {
    resource = await loadResource(parsed.url, { maxBytes: MAX_INSPIRATION_IMAGE_BYTES });
  } catch (error) {
    const unsafe = ['UNSAFE_URL', 'UNSAFE_ADDRESS'].includes(error?.message);
    const large = error?.message === 'RESOURCE_TOO_LARGE';
    throw new AnalyzePinError(unsafe ? 'FORBIDDEN_URL' : large ? 'IMAGE_TOO_LARGE' : 'IMPORT_FAILED',
      'No podemos obtener una imagen segura de ese enlace. Sube una captura del look.');
  }
  const mimeType = String(resource.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  return { image: validatePinImage({ base64: resource.bytes.toString('base64'), mimeType }) };
}
