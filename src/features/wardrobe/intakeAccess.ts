import { DomainError } from '../../contracts/wardrobe/index.ts';

export type ImageSource = 'camera' | 'library';

export function permissionDenied(source: ImageSource): DomainError {
  const message =
    source === 'camera'
      ? 'Necesitamos permiso para usar la cámara. Actívalo en los ajustes y vuelve a intentarlo.'
      : 'Necesitamos permiso para acceder a tus fotos. Actívalo en los ajustes y vuelve a intentarlo.';
  return new DomainError('PERMISSION_DENIED', message);
}
