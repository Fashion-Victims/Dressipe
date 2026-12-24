/** Device side of the capture: gallery, crop and JPEG under the 4 MB limit of the service. */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { DomainError } from '../../contracts/lookbook';
import type { ImageInput } from '../../contracts/lookbook';
import { cropPixels, fitLongestSide } from './captureCrop';
import type { Crop } from './captureCrop';

export type Capture = { uri: string; width: number; height: number };
const MAX_BYTES = 4 * 1024 * 1024;

/** Null when the user closes the gallery. The copy has the rotation applied, so the crop matches what is seen. */
export async function pickCapture(): Promise<Capture | null> {
  const selected = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false });
  const asset = selected.canceled ? undefined : selected.assets[0];
  if (!asset) return null;
  try {
    const context = ImageManipulator.manipulate(asset.uri);
    const size = fitLongestSide(asset);
    if (size) context.resize(size);
    const { uri, width, height } = await (await context.renderAsync()).saveAsync({ compress: 0.9, format: SaveFormat.JPEG });
    return { uri, width, height };
  } catch { throw new DomainError('INVALID_IMAGE', 'No hemos podido abrir esa imagen. Prueba con otra captura.'); }
}

export async function cropCapture(capture: Capture, crop: Crop): Promise<{ uri: string; image: ImageInput }> {
  const context = ImageManipulator.manipulate(capture.uri);
  context.crop(cropPixels(crop, capture));
  const saved = await (await context.renderAsync()).saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true });
  const base64 = (saved.base64 ?? '').replace(/^data:[^,]*,/, '');
  if (!base64 || base64.length * 0.75 > MAX_BYTES) throw new DomainError('INVALID_IMAGE', 'La imagen ocupa demasiado. Recórtala un poco más.');
  return { uri: saved.uri, image: { base64, mimeType: 'image/jpeg', fileName: 'inspiracion.jpg' } };
}
