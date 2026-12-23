import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  DomainError,
  MAX_GARMENT_IMAGE_BYTES,
  assertImageAsset,
} from '../../contracts/wardrobe/index.ts';
import type { GarmentImageInput, PreparedGarmentImage } from '../../contracts/wardrobe/index.ts';
import { base64Bytes, planResize, stripDataUrl } from './imagePlan.ts';

const INITIAL_QUALITY = 0.82;
const MIN_QUALITY = 0.25;

export async function prepareGarmentImage(input: GarmentImageInput): Promise<PreparedGarmentImage> {
  assertImageAsset(input);
  const target = planResize(input.width, input.height);
  let quality = INITIAL_QUALITY;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const context = ImageManipulator.manipulate(input.uri);
    if (target) context.resize(target);
    const image = await context.renderAsync();
    const saved = await image.saveAsync({
      compress: quality,
      format: SaveFormat.JPEG,
      base64: true,
    });
    const size = base64Bytes(saved.base64);
    if (size > 0 && size <= MAX_GARMENT_IMAGE_BYTES) {
      return {
        uri: saved.uri,
        mimeType: 'image/jpeg',
        size,
        width: saved.width,
        height: saved.height,
        base64: stripDataUrl(saved.base64 ?? ''),
      };
    }
    quality = Math.max(MIN_QUALITY, Math.round((quality - 0.18) * 100) / 100);
  }

  throw new DomainError(
    'IMAGE_TOO_LARGE',
    'No hemos podido comprimir la imagen por debajo de 4 MB. Prueba a recortarla.',
  );
}
