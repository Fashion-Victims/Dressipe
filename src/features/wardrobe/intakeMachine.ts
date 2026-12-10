import type { Failure } from '../../contracts/wardrobe/index.ts';

export type IntakeStatus = 'idle' | 'preparing' | 'uploading' | 'saving' | 'analyzing' | 'error';

export type IntakeState = {
  status: IntakeStatus;
  previewUri?: string;
  requestId?: string;
  garmentId?: string;
  error?: Failure;
};

export type IntakeAction =
  | { type: 'start'; previewUri: string; requestId: string }
  | { type: 'uploading' }
  | { type: 'saving' }
  | { type: 'analyzing'; garmentId: string }
  | { type: 'fail'; error: Failure }
  | { type: 'reset' };

export const initialIntakeState: IntakeState = { status: 'idle' };

export function intakeReducer(state: IntakeState, action: IntakeAction): IntakeState {
  switch (action.type) {
    case 'start':
      return {
        status: 'preparing',
        previewUri: action.previewUri,
        requestId: action.requestId,
      };
    case 'uploading':
      return { ...state, status: 'uploading', error: undefined };
    case 'saving':
      return { ...state, status: 'saving', error: undefined };
    case 'analyzing':
      return { ...state, status: 'analyzing', garmentId: action.garmentId, error: undefined };
    case 'fail':
      return { ...state, status: 'error', error: action.error };
    case 'reset':
      return initialIntakeState;
    default:
      return state;
  }
}

export function isProcessing(status: IntakeStatus): boolean {
  return status === 'preparing' || status === 'uploading' || status === 'saving';
}

export const INTAKE_COPY: Record<IntakeStatus, string> = {
  idle: '',
  preparing: 'Preparando la imagen…',
  uploading: 'Subiendo tu prenda…',
  saving: 'Guardando en tu armario…',
  analyzing: 'Analizando tu prenda…',
  error: '',
};
