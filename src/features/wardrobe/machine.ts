import type { Failure, GarmentRef } from '../../contracts/wardrobe/index.ts';

export type WardrobeStatus = 'loading' | 'ready' | 'error';

export type WardrobeState = {
  status: WardrobeStatus;
  garments: GarmentRef[];
  error?: Failure;
};

export type WardrobeAction =
  | { type: 'load' }
  | { type: 'success'; garments: GarmentRef[] }
  | { type: 'failure'; error: Failure };

export const initialWardrobeState: WardrobeState = { status: 'loading', garments: [] };

export function wardrobeReducer(state: WardrobeState, action: WardrobeAction): WardrobeState {
  switch (action.type) {
    case 'load':
      return { status: 'loading', garments: state.garments };
    case 'success':
      return { status: 'ready', garments: action.garments };
    case 'failure':
      return { status: 'error', garments: state.garments, error: action.error };
    default:
      return state;
  }
}

export function isInitialEmpty(state: WardrobeState): boolean {
  return state.status === 'ready' && state.garments.length === 0;
}

export function isFilteredEmpty(state: WardrobeState, visibleCount: number): boolean {
  return state.status === 'ready' && state.garments.length > 0 && visibleCount === 0;
}
