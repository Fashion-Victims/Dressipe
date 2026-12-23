// US-03 (#17, #18): camera or gallery picker and JPEG compression for the body photo.
// Device-only (Expo modules); the rules it applies live in bodyPhotoOnboarding.ts.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { BODY_CHECK_MAX_DIMENSION, DomainError } from '../../contracts/account/index.ts';
import type { BodyCheckRequest, BodyPhotoUpload } from '../../contracts/account/index.ts';
import {
  BODY_PHOTO_QUALITIES,
  base64ByteLength,
  fitsBodyPhotoLimit,
  planBodyPhotoResize,
  type PickedPhoto,
} from './bodyPhotoOnboarding.ts';
import { stripDataUrl } from './photoBytes.ts';

export type PhotoSource = 'camera' | 'library';

/** True when the device can open the camera (on web the browser shows a file picker). */
export const cameraAvailable = Platform.OS !== 'web';

/** Returns null when the person closes the picker without choosing. */
export async function pickBodyPhoto(source: PhotoSource): Promise<PickedPhoto | null> {
  const useCamera = source === 'camera' && cameraAvailable;
  const permission = useCamera
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new DomainError(
      'PERMISSION_DENIED',
      useCamera
        ? 'Dressipe no tiene permiso para usar la cámara. Actívalo en los ajustes del móvil.'
        : 'Dressipe no tiene permiso para ver tus fotos. Actívalo en los ajustes del móvil.',
    );
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 1,
    exif: false,
  };
  const picked = useCamera
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  const asset = picked.canceled ? undefined : picked.assets?.[0];
  if (!asset) return null;
  return {
    uri: asset.uri,
    width: asset.width,
    height: asset.height,
    mimeType: asset.mimeType ?? undefined,
    fileSize: asset.fileSize ?? undefined,
  };
}

/** Small JPEG copy (768 px) for the full-body check: cheaper and faster than the full photo. */
export async function prepareCheckCopy(photo: PickedPhoto): Promise<BodyCheckRequest> {
  const target = planBodyPhotoResize(photo.width, photo.height, BODY_CHECK_MAX_DIMENSION);
  const context = ImageManipulator.manipulate(photo.uri);
  if (target) context.resize(target);
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
  const data = (saved.base64 ?? '').replace(/^data:[^,]*,/, '');
  if (!data)
    throw new DomainError('INVALID_PHOTO', 'No hemos podido leer la foto. Prueba con otra.');
  return { imageBase64: data, mimeType: 'image/jpeg' };
}

/** Resizes and re-encodes as JPEG, lowering quality until it fits in 4 MB (#18). */
export async function prepareBodyPhoto(photo: PickedPhoto): Promise<BodyPhotoUpload> {
  const target = planBodyPhotoResize(photo.width, photo.height);
  for (const quality of BODY_PHOTO_QUALITIES) {
    const context = ImageManipulator.manipulate(photo.uri);
    if (target) context.resize(target);
    const image = await context.renderAsync();
    const saved = await image.saveAsync({
      compress: quality,
      format: SaveFormat.JPEG,
      base64: true,
    });
    const sizeBytes = base64ByteLength(saved.base64);
    if (fitsBodyPhotoLimit(sizeBytes)) {
      return {
        uri: saved.uri,
        mimeType: 'image/jpeg',
        sizeBytes,
        base64: stripDataUrl(saved.base64 ?? ''),
      };
    }
  }
  throw new DomainError(
    'PHOTO_TOO_LARGE',
    'No hemos podido dejar la foto por debajo de 4 MB. Prueba con otra.',
  );
}
