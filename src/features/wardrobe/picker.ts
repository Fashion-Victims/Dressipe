import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { GarmentImageInput } from '../../contracts/wardrobe/index.ts';
import { permissionDenied, type ImageSource } from './intakeAccess.ts';

export type { ImageSource } from './intakeAccess.ts';

function toInput(asset: ImagePicker.ImagePickerAsset): GarmentImageInput {
  return {
    uri: asset.uri,
    width: asset.width,
    height: asset.height,
    mimeType: asset.mimeType ?? undefined,
    fileName: asset.fileName ?? undefined,
    fileSize: asset.fileSize ?? undefined,
  };
}

async function launch(kind: ImageSource): Promise<GarmentImageInput | null> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [3, 4],
    quality: 1,
  };
  const result =
    kind === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return null;
  const asset = result.assets?.[0];
  return asset ? toInput(asset) : null;
}

export async function pickGarmentImage(source: ImageSource): Promise<GarmentImageInput | null> {
  if (source === 'camera') {
    if (Platform.OS === 'web') {
      return launch('library');
    }
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw permissionDenied('camera');
    return launch('camera');
  }

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw permissionDenied('library');
  return launch('library');
}
