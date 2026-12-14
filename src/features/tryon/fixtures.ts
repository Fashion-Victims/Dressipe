import { DEMO_USER } from '../../contracts/account/index.ts';
import type { Failure, TryonGarment, TryonOutfit, TryonRef } from '../../contracts/tryon/index.ts';
import type { AsyncState } from '../account/fixtures.ts';

/** Shared demo IDs from #1. Garment/outfit data are A's own copies, not B/C fixtures. */
export const DEMO_OUTFIT_ID = 'demo-outfit-001';
export const DEMO_TOP_ID = 'demo-garment-top-001';
export const DEMO_BOTTOM_ID = 'demo-garment-bottom-001';
export const DEMO_SHOES_ID = 'demo-garment-shoes-001';
/** Offline demo of #24: the fake provider rejects this blouse once, then «Reintentar» works. */
export const DEMO_REJECTED_ID = 'demo-garment-blouse-001';

export const fixtureGarments: TryonGarment[] = [
  {
    id: DEMO_TOP_ID,
    userId: DEMO_USER,
    name: 'Cárdigan de punto',
    imagePath: DEMO_USER + '/tee.png',
    category: 'top',
    tryonable: true,
    status: 'ready',
  },
  {
    id: DEMO_BOTTOM_ID,
    userId: DEMO_USER,
    name: 'Vaqueros rectos',
    imagePath: DEMO_USER + '/jeans.png',
    category: 'bottom',
    tryonable: true,
    status: 'ready',
  },
  {
    id: DEMO_SHOES_ID,
    userId: DEMO_USER,
    name: 'Zapatillas blancas',
    imagePath: DEMO_USER + '/sneakers.png',
    category: 'shoes',
    tryonable: false,
    status: 'ready',
  },
  {
    id: 'other-user-garment-001',
    userId: 'other-user-002',
    imagePath: 'other-user-002/tee.png',
    category: 'top',
    tryonable: true,
    status: 'ready',
  },
  {
    id: DEMO_REJECTED_ID,
    userId: DEMO_USER,
    name: 'Blusa verde',
    imagePath: DEMO_USER + '/blusa-verde.png',
    category: 'top',
    tryonable: true,
    status: 'ready',
  },
];

export const fixtureOutfits: TryonOutfit[] = [
  {
    id: DEMO_OUTFIT_ID,
    userId: DEMO_USER,
    garmentIds: [DEMO_TOP_ID, DEMO_BOTTOM_ID, DEMO_REJECTED_ID, DEMO_SHOES_ID],
  },
];

export const DEMO_TRYON_IMAGE = DEMO_USER + '/tryon-demo.jpeg';

export const readyTryons: TryonRef[] = [
  {
    id: 'demo-tryon-001',
    userId: DEMO_USER,
    garmentId: DEMO_TOP_ID,
    outfitId: DEMO_OUTFIT_ID,
    status: 'ready',
    imagePath: DEMO_TRYON_IMAGE,
    asset: { bucket: 'tryon-images', path: DEMO_TRYON_IMAGE },
  },
  {
    id: 'demo-tryon-002',
    userId: DEMO_USER,
    garmentId: DEMO_BOTTOM_ID,
    outfitId: DEMO_OUTFIT_ID,
    status: 'rejected',
    errorCode: 'GARMENT_REJECTED',
  },
];

const failure: Failure = {
  code: 'PROVIDER_ERROR',
  message: 'La prueba virtual no está disponible. Inténtalo más tarde.',
  retryable: true,
};

export const tryonStates: Record<AsyncState<TryonRef[]>['status'], AsyncState<TryonRef[]>> = {
  loading: { status: 'loading' },
  empty: { status: 'empty' },
  error: { status: 'error', error: failure },
  success: { status: 'success', data: readyTryons },
};
