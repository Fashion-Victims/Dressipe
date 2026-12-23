// US-16 (#90): profile picture. Gallery or camera, centered square crop, 512 px JPEG under 2 MB.
// Device-only (Expo modules); the crop rule lives in profileView.ts (planAvatarCrop).
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { AVATAR_MAX_BYTES, DomainError } from '../../contracts/account/index.ts';
import type { BodyPhotoUpload } from '../../contracts/account/index.ts';
import { base64ByteLength, type PickedPhoto } from './bodyPhotoOnboarding.ts';
import { pickBodyPhoto, type PhotoSource } from './bodyPhotoImage.ts';
import { stripDataUrl } from './photoBytes.ts';
import { planAvatarCrop } from './profileView.ts';

const AVATAR_QUALITIES = [0.85, 0.7, 0.55];

/** Same picker and permission messages as the body photo; null when the person cancels. */
export function pickAvatar(source: PhotoSource): Promise<PickedPhoto | null> {
  return pickBodyPhoto(source);
}

export async function prepareAvatar(photo: PickedPhoto): Promise<BodyPhotoUpload> {
  const plan = planAvatarCrop(photo.width, photo.height);
  for (const quality of AVATAR_QUALITIES) {
    const context = ImageManipulator.manipulate(photo.uri);
    context.crop(plan.crop);
    context.resize({ width: plan.size, height: plan.size });
    const image = await context.renderAsync();
    const saved = await image.saveAsync({
      compress: quality,
      format: SaveFormat.JPEG,
      base64: true,
    });
    const sizeBytes = base64ByteLength(saved.base64);
    if (sizeBytes > 0 && sizeBytes <= AVATAR_MAX_BYTES) {
      return {
        uri: saved.uri,
        mimeType: 'image/jpeg',
        sizeBytes,
        base64: stripDataUrl(saved.base64 ?? ''),
      };
    }
  }
  throw new DomainError('PHOTO_TOO_LARGE', 'No hemos podido preparar la foto. Prueba con otra.');
}
