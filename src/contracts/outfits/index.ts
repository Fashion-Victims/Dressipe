/**
 * Dominio C: contrato público v1.1 de outfits, propuestas, sustituciones y uso.
 *
 * Los formatos son copias estructurales del acuerdo de #1. C no importa código de
 * otros dominios: el armario y el perfil se reciben como puertos y se sustituyen
 * por dobles locales en las pruebas (#86).
 */
import { DomainError, parseCity, text } from '../weather/index.ts';
import type { CityRef } from '../weather/index.ts';

export { DomainError, result, unwrap, toFailure } from '../weather/index.ts';
export type { Failure, Result } from '../weather/index.ts';

export const CONTRACT_VERSION = 'v1.1';

export const OUTFIT_CATEGORIES = [
  'top',
  'bottom',
  'dress',
  'outerwear',
  'shoes',
  'bag',
  'accessory',
] as const;
export type OutfitCategory = (typeof OUTFIT_CATEGORIES)[number];

export const GARMENT_STATUSES = ['pending', 'ready', 'error'] as const;
export type GarmentStatus = (typeof GARMENT_STATUSES)[number];

export const CATEGORY_LABELS: Record<OutfitCategory, string> = {
  top: 'parte de arriba',
  bottom: 'parte de abajo',
  dress: 'vestido',
  outerwear: 'abrigo',
  shoes: 'calzado',
  bag: 'bolso',
  accessory: 'accesorio',
};

export const MAX_GARMENTS_PER_OUTFIT = 8;
export const MAX_SUGGESTIONS = 5;
export const MAX_IDEMPOTENCY_KEY = 100;
export const DEFAULT_SUGGESTION_LIMIT = 3;

export const OUTFIT_OCCASIONS = [
  'casual',
  'trabajo',
  'formal',
  'fiesta',
  'deporte',
  'viaje',
] as const;
export type OutfitOccasion = (typeof OUTFIT_OCCASIONS)[number];

/** Formato público acordado. `wornCount` se deriva de wear_events inmutables. */
export type OutfitRef = {
  id: string;
  userId: string;
  garmentIds: string[];
  occasion: string;
  explanation: string;
  wornCount: number;
};

/** Un outfit nuevo omite id y userId: la sesión autenticada aporta la propietaria. */
export type OutfitDraft = {
  garmentIds: string[];
  occasion: string;
  explanation?: string;
};

export type OutfitSuggestion = {
  occasion: string;
  explanation: string;
  garmentIds: string[];
};

export type SuggestOutfitsRequest = {
  occasion: string;
  city?: CityRef;
  limit?: number;
};

export type ReplaceGarmentRequest = {
  outfitId: string;
  fromGarmentId: string;
  toGarmentId: string;
};

export type MarkOutfitWornRequest = {
  outfitId: string;
  idempotencyKey: string;
};

/** Instantánea inmutable: no cambia si después se edita o archiva el outfit. */
export type WearEvent = {
  id: string;
  userId: string;
  outfitId: string;
  garmentIds: string[];
  occurredAt: string;
  idempotencyKey: string;
};

export type MarkedWear = {
  outfit: OutfitRef;
  event: WearEvent;
  replayed: boolean;
};

/** Vista mínima de B que C necesita; no se importa el módulo de B. */
export type GarmentRef = {
  id: string;
  userId: string;
  /** Nombre visible de la prenda; lo aporta el catálogo de B cuando existe. */
  name?: string;
  /** Usos acumulados de la prenda en wear_events; ausente cuando no hay dato. */
  wornCount?: number;
  imagePath?: string;
  category: OutfitCategory;
  colors: string[];
  seasons: string[];
  styleTags: string[];
  tryonable: boolean;
  status: GarmentStatus;
  archived?: boolean;
};

/** Vista mínima del perfil de A; C solo lee la ciudad y los gustos. */
export type ProfileRef = {
  userId: string;
  styleTags: string[];
  city: CityRef | null;
};

/** Copia estructural del contrato de A: C solo entrega la petición. */
export type TryonRequest = {
  outfitId?: string;
  garmentIds: string[];
};

/** Copia estructural del contrato de D: C solo entrega la petición. */
export type SaveLookRequest = {
  outfitId?: string;
  garmentIds: string[];
  imagePaths: string[];
  suggestedName?: string;
};

function object(value: unknown, message: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new DomainError('INVALID_DATA', message);
  }
  return value as Record<string, unknown>;
}

function rejectUnknown(raw: Record<string, unknown>, allowed: string[]): void {
  for (const key of Object.keys(raw)) {
    if (!allowed.includes(key)) {
      throw new DomainError('INVALID_INPUT', 'No se acepta el campo ' + key + '.');
    }
  }
}

function optionalText(value: unknown, field: string, max: number): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || value.length > max) {
    throw new DomainError('INVALID_DATA', 'El campo ' + field + ' no es válido.');
  }
  return value.trim();
}

function stringList(value: unknown, field: string, limit = 20): string[] {
  if (!Array.isArray(value) || value.length > limit) {
    throw new DomainError('INVALID_DATA', 'El campo ' + field + ' no es válido.');
  }
  return [...new Set(value.map((item) => text(item, field, 60)))];
}

function garmentIdList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new DomainError('INVALID_INPUT', 'Elige al menos una prenda.');
  }
  if (value.length > MAX_GARMENTS_PER_OUTFIT) {
    throw new DomainError(
      'INVALID_INPUT',
      'Un outfit no puede tener más de ' + MAX_GARMENTS_PER_OUTFIT + ' prendas.',
    );
  }
  const ids = value.map((item) => text(item, 'prenda', 100));
  if (new Set(ids).size !== ids.length) {
    throw new DomainError('INVALID_INPUT', 'Hay prendas repetidas.');
  }
  return ids;
}

function integer(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new DomainError('INVALID_DATA', 'El campo ' + field + ' no es válido.');
  }
  return value;
}

export function parseOutfitRef(value: unknown, expectedUserId?: string): OutfitRef {
  const raw = object(value, 'Los datos del outfit no son válidos.');
  const userId = text(raw.userId, 'userId', 100);
  if (expectedUserId !== undefined && userId !== expectedUserId) {
    throw new DomainError('FORBIDDEN', 'Este outfit no es tuyo.');
  }
  const wornCount =
    raw.wornCount === undefined || raw.wornCount === null
      ? 0
      : integer(raw.wornCount, 'usos', 0, 1_000_000);
  return {
    id: text(raw.id, 'id', 100),
    userId,
    garmentIds: garmentIdList(raw.garmentIds),
    occasion: text(raw.occasion, 'ocasión', 60),
    explanation:
      raw.explanation === undefined ||
      raw.explanation === null ||
      (typeof raw.explanation === 'string' && raw.explanation.trim() === '')
        ? ''
        : text(raw.explanation, 'explicación', 600),
    wornCount,
  };
}

export function parseOutfitDraft(value: unknown): OutfitDraft {
  const raw = object(value, 'Los datos del outfit no son válidos.');
  rejectUnknown(raw, ['garmentIds', 'occasion', 'explanation']);
  const draft: OutfitDraft = {
    garmentIds: garmentIdList(raw.garmentIds),
    occasion: text(raw.occasion, 'ocasión', 60),
  };
  const explanation = optionalText(raw.explanation, 'explicación', 600);
  if (explanation !== undefined) draft.explanation = explanation;
  return draft;
}

export function parseSuggestOutfitsRequest(value: unknown): SuggestOutfitsRequest {
  const raw = object(value, 'La petición de propuestas no es válida.');
  rejectUnknown(raw, ['occasion', 'city', 'limit']);
  const request: SuggestOutfitsRequest = {
    occasion: text(raw.occasion, 'ocasión', 60),
  };
  if (raw.city !== undefined && raw.city !== null) {
    request.city = parseCity(raw.city);
  }
  if (raw.limit !== undefined && raw.limit !== null) {
    request.limit = integer(raw.limit, 'límite', 1, MAX_SUGGESTIONS);
  }
  return request;
}

export function parseReplaceGarmentRequest(value: unknown): ReplaceGarmentRequest {
  const raw = object(value, 'La sustitución no es válida.');
  rejectUnknown(raw, ['outfitId', 'fromGarmentId', 'toGarmentId']);
  const request: ReplaceGarmentRequest = {
    outfitId: text(raw.outfitId, 'outfitId', 100),
    fromGarmentId: text(raw.fromGarmentId, 'prenda actual', 100),
    toGarmentId: text(raw.toGarmentId, 'prenda nueva', 100),
  };
  if (request.fromGarmentId === request.toGarmentId) {
    throw new DomainError('INVALID_INPUT', 'Elige una prenda distinta para sustituirla.');
  }
  return request;
}

export function parseMarkOutfitWornRequest(value: unknown): MarkOutfitWornRequest {
  const raw = object(value, 'El registro de uso no es válido.');
  rejectUnknown(raw, ['outfitId', 'idempotencyKey']);
  const idempotencyKey = text(raw.idempotencyKey, 'clave de idempotencia', MAX_IDEMPOTENCY_KEY);
  return {
    outfitId: text(raw.outfitId, 'outfitId', 100),
    idempotencyKey,
  };
}

export function parseWearEvent(value: unknown, expectedUserId?: string): WearEvent {
  const raw = object(value, 'El evento de uso no es válido.');
  const userId = text(raw.userId, 'userId', 100);
  if (expectedUserId !== undefined && userId !== expectedUserId) {
    throw new DomainError('FORBIDDEN', 'Este evento no es tuyo.');
  }
  if (typeof raw.occurredAt !== 'string' || !Number.isFinite(Date.parse(raw.occurredAt))) {
    throw new DomainError('INVALID_DATA', 'La fecha del uso no es válida.');
  }
  return {
    id: text(raw.id, 'id', 100),
    userId,
    outfitId: text(raw.outfitId, 'outfitId', 100),
    garmentIds: garmentIdList(raw.garmentIds),
    occurredAt: new Date(raw.occurredAt).toISOString(),
    idempotencyKey: text(raw.idempotencyKey, 'clave de idempotencia', MAX_IDEMPOTENCY_KEY),
  };
}

export function parseGarmentForOutfit(value: unknown, expectedUserId?: string): GarmentRef {
  const raw = object(value, 'Los datos de la prenda no son válidos.');
  const userId = text(raw.userId, 'userId', 100);
  if (expectedUserId !== undefined && userId !== expectedUserId) {
    throw new DomainError('FORBIDDEN', 'Esta prenda no es tuya.');
  }
  const category = text(raw.category, 'categoría', 40);
  if (!OUTFIT_CATEGORIES.includes(category as OutfitCategory)) {
    throw new DomainError('INVALID_DATA', 'La categoría de la prenda no es válida.');
  }
  const status = text(raw.status, 'estado', 20);
  if (!GARMENT_STATUSES.includes(status as GarmentStatus)) {
    throw new DomainError('INVALID_DATA', 'El estado de la prenda no es válido.');
  }
  if (typeof raw.tryonable !== 'boolean') {
    throw new DomainError('INVALID_DATA', 'El campo tryonable no es válido.');
  }
  const garment: GarmentRef = {
    id: text(raw.id, 'id', 100),
    userId,
    category: category as OutfitCategory,
    colors: stringList(raw.colors ?? [], 'colores'),
    seasons: stringList(raw.seasons ?? [], 'temporadas'),
    styleTags: stringList(raw.styleTags ?? [], 'etiquetas'),
    tryonable: raw.tryonable,
    status: status as GarmentStatus,
  };
  if (raw.imagePath !== undefined && raw.imagePath !== null) {
    garment.imagePath = text(raw.imagePath, 'imagen', 500);
  }
  if (raw.name !== undefined && raw.name !== null) {
    const name = optionalText(raw.name, 'nombre', 80);
    if (name) garment.name = name;
  }
  if (raw.wornCount !== undefined && raw.wornCount !== null) {
    garment.wornCount = integer(raw.wornCount, 'usos', 0, 1_000_000);
  }
  if (raw.archived === true) garment.archived = true;
  return garment;
}

export function isGarmentAvailable(garment: GarmentRef): boolean {
  return garment.status === 'ready' && garment.archived !== true;
}

export function parseProfileForOutfits(value: unknown, expectedUserId?: string): ProfileRef {
  const raw = object(value, 'Los datos del perfil no son válidos.');
  const userId = text(raw.userId, 'userId', 100);
  if (expectedUserId !== undefined && userId !== expectedUserId) {
    throw new DomainError('FORBIDDEN', 'Este perfil no es tuyo.');
  }
  const profile: ProfileRef = {
    userId,
    styleTags: stringList(raw.styleTags ?? [], 'estilos'),
    city: null,
  };
  if (raw.city !== undefined && raw.city !== null) {
    profile.city = parseCity(raw.city);
  }
  return profile;
}

export function parseTryonRequest(value: unknown): TryonRequest {
  const raw = object(value, 'La petición de prueba virtual no es válida.');
  rejectUnknown(raw, ['outfitId', 'garmentIds']);
  const request: TryonRequest = { garmentIds: garmentIdList(raw.garmentIds) };
  if (raw.outfitId !== undefined && raw.outfitId !== null) {
    request.outfitId = text(raw.outfitId, 'outfitId', 100);
  }
  return request;
}

export function parseSaveLookRequest(value: unknown): SaveLookRequest {
  const raw = object(value, 'La petición de guardado no es válida.');
  rejectUnknown(raw, ['outfitId', 'garmentIds', 'imagePaths', 'suggestedName']);
  if (!Array.isArray(raw.imagePaths) || raw.imagePaths.length === 0) {
    throw new DomainError('INVALID_INPUT', 'Falta la imagen del look.');
  }
  const request: SaveLookRequest = {
    garmentIds: garmentIdList(raw.garmentIds),
    imagePaths: raw.imagePaths.map((item) => text(item, 'imagen', 500)),
  };
  if (raw.outfitId !== undefined && raw.outfitId !== null) {
    request.outfitId = text(raw.outfitId, 'outfitId', 100);
  }
  const suggestedName = optionalText(raw.suggestedName, 'nombre', 80);
  if (suggestedName !== undefined) request.suggestedName = suggestedName;
  return request;
}
