import { Platform } from 'react-native';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library';
import { File, Paths } from 'expo-file-system';
import { copyAsync } from 'expo-file-system/legacy';
import * as Crypto from 'expo-crypto';
import { DomainError } from '../../contracts/lookbook/index.ts';
import { t } from '../../i18n/translate.ts';

async function localImage(uri: string, bundledJpeg: boolean): Promise<{ uri: string; mimeType: string; cleanup: () => void }> {
  // Server and bundled assets preserve the extension corresponding to their validated MIME type.
  const jpeg = bundledJpeg || /\.jpe?g(?:\?|$)/i.test(uri);
  const mimeType = jpeg ? 'image/jpeg' : 'image/png';
  if (uri.startsWith('file://')) return { uri, mimeType, cleanup: () => undefined };
  // Android release bundles resolve images to drawable resource names, not files.
  // Sharing/MediaLibrary need an actual file; the legacy copier supports resources.
  if (Platform.OS === 'android' && /^[a-z][a-z0-9_]*$/.test(uri)) {
    const file = new File(Paths.cache, 'dressipe-' + Crypto.randomUUID() + (jpeg ? '.jpg' : '.png'));
    try { await copyAsync({ from: uri, to: file.uri }); }
    catch (error) { if (file.exists) file.delete(); throw error; }
    return { uri: file.uri, mimeType, cleanup: () => { if (file.exists) file.delete(); } };
  }
  if (!/^https?:\/\//.test(uri)) throw new DomainError('INVALID_ASSET', 'No se puede descargar esta imagen.');
  const file = await File.downloadFileAsync(uri, new File(Paths.cache, 'dressipe-' + Crypto.randomUUID() + (jpeg ? '.jpg' : '.png')));
  return { uri: file.uri, mimeType, cleanup: () => { if (file.exists) file.delete(); } };
}
export async function exportLookImage(uri: string, intent: 'share' | 'download', bundledJpeg = false): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (Platform.OS === 'web') {
    const response = await fetch(uri, { signal: AbortSignal.timeout(20000), credentials: 'omit' });
    if (!response.ok) throw new DomainError('DOWNLOAD_FAILED', 'No se ha podido descargar la imagen.', true);
    const blob = await response.blob();
    if (!['image/png', 'image/jpeg'].includes(blob.type) || blob.size > 4 * 1024 * 1024) throw new DomainError('INVALID_IMAGE', 'La imagen no es compatible.');
    const file = new globalThis.File([blob], 'dressipe-look.' + (blob.type === 'image/png' ? 'png' : 'jpg'), { type: blob.type });
    if (intent === 'share' && window.isSecureContext && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: t('Mi look · Dressipe') }); return 'shared'; }
      catch (error) { if (error instanceof Error && error.name === 'AbortError') return 'cancelled'; }
    }
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = objectUrl; a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 30000); return 'downloaded';
  }
  const image = await localImage(uri, bundledJpeg);
  try {
    if (intent === 'share' && await Sharing.isAvailableAsync()) { await Sharing.shareAsync(image.uri, { mimeType: image.mimeType, dialogTitle: t('Compartir mi look') }); return 'shared'; }
    const permission = await MediaLibrary.requestPermissionsAsync(true);
    if (!permission.granted) throw new DomainError('PERMISSION_DENIED', 'Permite guardar fotos en los ajustes del dispositivo, o utiliza Compartir.');
    await MediaLibrary.Asset.create(image.uri); return 'downloaded';
  } finally { image.cleanup(); }
}
