import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { DomainError } from '../../contracts/wardrobe/index.ts';
import type { GarmentImageInput } from '../../contracts/wardrobe/index.ts';

export type ImageSource = 'camera' | 'library';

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

async function launch(kind: 'camera' | 'library'): Promise<GarmentImageInput | null> {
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
    if (!permission.granted) {
      throw new DomainError(
        'PERMISSION_DENIED',
        'Necesitamos permiso para usar la cámara. Actívalo en los ajustes y vuelve a intentarlo.',
      );
    }
    return launch('camera');
  }

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new DomainError(
      'PERMISSION_DENIED',
      'Necesitamos permiso para acceder a tus fotos. Actívalo en los ajustes y vuelve a intentarlo.',
    );
  }
  return launch('library');
}
