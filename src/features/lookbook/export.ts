import { DomainError, result } from '../../contracts/lookbook/index.ts';
import type { DomainDPort } from '../../contracts/lookbook/index.ts';

export type ExportStatus = 'shared' | 'downloaded' | 'cancelled';
export type ExportOptions = { assetIndex?: number; bodyPhotoConsent?: boolean };
/** Platform effects are injected; the public boundary resolves ownership through the domain. */
export function createLookExportPort(domain: DomainDPort, exportImage: (uri: string, intent: 'share' | 'download') => Promise<ExportStatus>) {
  const perform = (id: string, intent: 'share' | 'download', options: ExportOptions = {}) => result(async () => {
    const look = await domain.getLook(id);
    const index = options.assetIndex ?? 0;
    const asset = Number.isInteger(index) && index >= 0 ? look.assets[index] : undefined;
    if (!asset) throw new DomainError('NO_IMAGE', 'Selecciona una imagen del look.');
    if (asset.bucket === 'body-photos' && options.bodyPhotoConsent !== true) throw new DomainError('CONSENT_REQUIRED', 'Confirma que quieres exportar tu foto corporal.');
    return exportImage(await domain.resolveAsset(asset), intent);
  });
  return {
    downloadLook: (id: string, options?: ExportOptions) => perform(id, 'download', options),
    shareLook: (id: string, options?: ExportOptions) => perform(id, 'share', options),
  };
}
