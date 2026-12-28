import {
  CATEGORY_LABELS,
  DomainError,
  MAX_IDEMPOTENCY_KEY,
  isGarmentAvailable,
  parseMarkOutfitWornRequest,
  parseReplaceGarmentRequest,
  parseSaveLookRequest,
  parseTryonRequest,
} from '../../contracts/outfits/index.ts';
import type {
  GarmentRef,
  MarkedWear,
  OutfitRef,
  ReplaceGarmentRequest,
  SaveLookRequest,
  TryonRequest,
} from '../../contracts/outfits/index.ts';
import { t, tWord } from '../../i18n/translate.ts';

/** US-11: detalle de outfit, cambio de prenda, uso idempotente y salida a Probar/Guardar. */

export type DetailGarment = {
  id: string;
  category: GarmentRef['category'] | null;
  label: string;
  /** Nombre visible de la prenda; si B no lo aporta se usa la categoría. */
  name: string;
  colors: string[];
  /** Usos de la prenda en el histórico; ausente cuando no hay dato. */
  wornCount?: number;
  imagePath?: string;
  /** La prenda existe en el catálogo propio. */
  present: boolean;
  archived: boolean;
  available: boolean;
};

export type OutfitDetailView = {
  id: string;
  occasion: string;
  title: string;
  explanation: string;
  wornCount: number;
  garments: DetailGarment[];
  missingIds: string[];
  archivedCount: number;
  hasArchived: boolean;
};

export type ReplacementOption = {
  id: string;
  category: GarmentRef['category'];
  label: string;
  name?: string;
  colors: string[];
  imagePath?: string;
  styleTags: string[];
};

/** En modo real `imagePath` es una ruta de Storage; solo las URI públicas o locales se pintan. */
export function isDisplayableImagePath(path: string | undefined): boolean {
  if (typeof path !== 'string') return false;
  return /^(https?:|data:|file:|blob:|\/)/i.test(path.trim());
}

export function capitalize(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return value;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/** El catálogo puede incluir prendas de otras usuarias: C solo usa las del outfit. */
export function ownGarments(garments: GarmentRef[], userId: string): GarmentRef[] {
  return garments.filter((garment) => garment.userId === userId);
}

export function colorsLabel(colors: string[]): string {
  const clean = colors.map((color) => color.trim()).filter(Boolean);
  if (clean.length === 0) return t('Sin colores');
  return clean.map((color) => capitalize(tWord(color))).join(', ');
}

export function wornCountLabel(count: number): string {
  if (count <= 0) return t('Sin usos todavía');
  return t(count === 1 ? '1 uso' : '{count} usos', { count });
}

/**
 * Nombre del look como en la maqueta («Sage & Denim»): colores de las prendas
 * en orden. Sin colores se conserva el título por ocasión («Look · Casual»).
 */
export function lookTitle(pieces: DetailGarment[], occasion: string): string {
  const colors: string[] = [];
  for (const piece of pieces) {
    if (!piece.present) continue;
    for (const raw of piece.colors) {
      const word = capitalize(tWord(raw.trim()));
      if (word && !colors.includes(word)) colors.push(word);
    }
  }
  if (colors.length >= 2) return colors.slice(0, 2).join(' & ');
  if (colors.length === 1) return colors[0];
  return 'Look · ' + capitalize(tWord(occasion));
}

export function buildOutfitDetailView(
  outfit: OutfitRef,
  garments: GarmentRef[],
): OutfitDetailView {
  const index = new Map<string, GarmentRef>();
  for (const garment of garments) {
    if (garment.userId !== outfit.userId) continue;
    index.set(garment.id, garment);
  }

  const pieces: DetailGarment[] = outfit.garmentIds.map((id) => {
    const garment = index.get(id);
    if (!garment) {
      return {
        id,
        category: null,
        label: t('Prenda no disponible'),
        name: '',
        colors: [],
        present: false,
        archived: false,
        available: false,
      };
    }
    const archived = garment.archived === true;
    const piece: DetailGarment = {
      id,
      category: garment.category,
      label: tWord(CATEGORY_LABELS[garment.category]),
      name: tWord(garment.name?.trim() ?? ''),
      colors: [...garment.colors],
      present: true,
      archived,
      available: isGarmentAvailable(garment),
    };
    if (garment.imagePath) piece.imagePath = garment.imagePath;
    if (garment.wornCount !== undefined) piece.wornCount = garment.wornCount;
    return piece;
  });

  const missingIds = pieces.filter((piece) => !piece.present).map((piece) => piece.id);
  const archivedCount = pieces.filter((piece) => piece.archived).length;
  const occasion = outfit.occasion.trim() || t('Sin ocasión');
  const explanation =
    t(outfit.explanation.trim()) ||
    t(
      pieces.length === 1
        ? 'Este look combina 1 prenda de tu armario.'
        : 'Este look combina {count} prendas de tu armario.',
      { count: pieces.length },
    );

  return {
    id: outfit.id,
    occasion,
    title: lookTitle(pieces, occasion),
    explanation,
    wornCount: outfit.wornCount,
    garments: pieces,
    missingIds,
    archivedCount,
    hasArchived: archivedCount > 0,
  };
}

function styleOverlap(from: GarmentRef, candidate: GarmentRef): number {
  const tags = new Set(from.styleTags.map((tag) => tag.toLowerCase()));
  return candidate.styleTags.filter((tag) => tags.has(tag.toLowerCase())).length;
}

/**
 * Alternativas para sustituir una prenda: prendas propias, listas y no archivadas de la
 * misma categoría que no estén ya en el outfit. Las archivadas se muestran en el detalle,
 * pero nunca se ofrecen como recambio ni entran en nuevas combinaciones.
 */
export function replacementOptions(
  outfit: OutfitRef,
  garments: GarmentRef[],
  fromGarmentId: string,
): ReplacementOption[] {
  if (!outfit.garmentIds.includes(fromGarmentId)) return [];
  const from = garments.find(
    (garment) => garment.id === fromGarmentId && garment.userId === outfit.userId,
  );
  if (!from) return [];

  const inOutfit = new Set(outfit.garmentIds);
  return garments
    .filter(
      (garment) =>
        garment.userId === outfit.userId &&
        garment.id !== from.id &&
        garment.category === from.category &&
        !inOutfit.has(garment.id) &&
        isGarmentAvailable(garment),
    )
    .map((garment) => ({
      garment,
      score: styleOverlap(from, garment),
    }))
    .sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score;
      return left.garment.id.localeCompare(right.garment.id);
    })
    .map(({ garment }) => {
      const option: ReplacementOption = {
        id: garment.id,
        category: garment.category,
        label: tWord(CATEGORY_LABELS[garment.category]),
        colors: [...garment.colors],
        styleTags: [...garment.styleTags],
      };
      if (garment.name?.trim()) option.name = tWord(garment.name.trim());
      if (garment.imagePath) option.imagePath = garment.imagePath;
      return option;
    });
}

/**
 * Valida el cambio antes de tocar el puerto: misma categoría, propia, disponible y que no
 * esté ya en el outfit. Así el mock, el adaptador real y la UI aplican las mismas reglas.
 */
export function validateReplacement(
  outfit: OutfitRef,
  garments: GarmentRef[],
  request: ReplaceGarmentRequest,
): ReplaceGarmentRequest {
  const parsed = parseReplaceGarmentRequest(request);
  if (!outfit.garmentIds.includes(parsed.fromGarmentId)) {
    throw new DomainError('INVALID_INPUT', 'Esa prenda no forma parte del outfit.');
  }
  const from = garments.find(
    (garment) => garment.id === parsed.fromGarmentId && garment.userId === outfit.userId,
  );
  if (!from) {
    throw new DomainError('NOT_FOUND', 'No se ha encontrado la prenda actual.');
  }
  const target = garments.find((garment) => garment.id === parsed.toGarmentId);
  if (!target) {
    throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
  }
  if (target.userId !== outfit.userId) {
    throw new DomainError('FORBIDDEN', 'Esta prenda no es tuya.');
  }
  if (!isGarmentAvailable(target)) {
    throw new DomainError('INVALID_GARMENTS', 'Esta prenda ya no está disponible.');
  }
  if (outfit.garmentIds.includes(target.id)) {
    throw new DomainError('INVALID_INPUT', 'Esa prenda ya está en el outfit.');
  }
  if (target.category !== from.category) {
    throw new DomainError('INVALID_INPUT', 'Elige una prenda de la misma categoría.');
  }
  return parsed;
}

// -------------------- US-11.2: uso idempotente y navegación Probar / Guardar --------------------

/** Destino tipado de la ruta /tryon/[id]: el id es el del outfit. */
export type TryonTarget = { pathname: '/tryon/[id]'; params: { id: string } };

/** Destino de /lookbook/save: el contrato viaja como JSON en el parámetro `request`. */
export type SaveLookTarget = { pathname: '/lookbook/save'; params: { request: string } };

/**
 * Clave de idempotencia estable por intento de uso: si la petición falla o se reintenta se
 * reutiliza la misma clave (el servidor no duplica el evento); tras un éxito se descarta para
 * que un nuevo «Me lo he puesto» cuente como un uso distinto.
 */
export function createWearKey(
  outfitId: string,
  now: number = Date.now(),
  nonce: string = Math.random().toString(36).slice(2, 10),
): string {
  const cleanNonce = nonce.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'k';
  const base = 'wear-' + outfitId + '-' + Math.abs(Math.trunc(now)).toString(36) + '-' + cleanNonce;
  return base.slice(0, MAX_IDEMPOTENCY_KEY);
}

export type WearKeyStore = {
  keyFor: (outfitId: string) => string;
  settle: (outfitId: string, key: string) => void;
};

export function createWearKeyStore(
  newKey: (outfitId: string) => string = (outfitId) => createWearKey(outfitId),
): WearKeyStore {
  let pending: { outfitId: string; key: string } | null = null;
  return {
    keyFor(outfitId) {
      if (pending && pending.outfitId === outfitId) return pending.key;
      pending = { outfitId, key: newKey(outfitId) };
      return pending.key;
    },
    settle(outfitId, key) {
      if (pending && pending.outfitId === outfitId && pending.key === key) pending = null;
    },
  };
}

export function buildTryonRequest(outfit: OutfitRef): TryonRequest {
  return parseTryonRequest({ outfitId: outfit.id, garmentIds: [...outfit.garmentIds] });
}

export function tryonHref(outfitId: string): TryonTarget {
  return { pathname: '/tryon/[id]', params: { id: outfitId } };
}

/** Solo rutas de Storage propias (userId/...) sirven como imagen para el lookbook. */
function isOwnStoragePath(path: string | undefined, userId: string): path is string {
  if (typeof path !== 'string') return false;
  const trimmed = path.trim();
  if (!trimmed || trimmed.includes('..')) return false;
  if (/^(https?:|data:|file:|blob:|\/)/i.test(trimmed)) return false;
  return trimmed.startsWith(userId + '/');
}

export function saveLookImagePaths(outfit: OutfitRef, garments: GarmentRef[]): string[] {
  const index = new Map<string, GarmentRef>();
  for (const garment of garments) {
    if (garment.userId !== outfit.userId) continue;
    index.set(garment.id, garment);
  }
  const paths: string[] = [];
  for (const id of outfit.garmentIds) {
    const garment = index.get(id);
    if (!garment || !isOwnStoragePath(garment.imagePath, outfit.userId)) continue;
    if (!paths.includes(garment.imagePath.trim())) paths.push(garment.imagePath.trim());
  }
  return paths;
}

export function buildSaveLookRequest(
  outfit: OutfitRef,
  garments: GarmentRef[],
  suggestedName?: string,
): SaveLookRequest {
  const imagePaths = saveLookImagePaths(outfit, garments);
  if (imagePaths.length === 0) {
    throw new DomainError(
      'INVALID_INPUT',
      'Este outfit no tiene imágenes guardadas para enviar al lookbook.',
    );
  }
  const name = (suggestedName ?? 'Look · ' + capitalize(tWord(outfit.occasion))).trim().slice(0, 80);
  return parseSaveLookRequest({
    outfitId: outfit.id,
    garmentIds: [...outfit.garmentIds],
    imagePaths,
    ...(name ? { suggestedName: name } : {}),
  });
}

export function saveLookHref(request: SaveLookRequest): SaveLookTarget {
  return { pathname: '/lookbook/save', params: { request: JSON.stringify(request) } };
}

export type TryonPlan =
  | { ok: true; request: TryonRequest; href: TryonTarget }
  | { ok: false; message: string };

export function planTryon(outfit: OutfitRef): TryonPlan {
  try {
    const request = buildTryonRequest(outfit);
    return { ok: true, request, href: tryonHref(outfit.id) };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof DomainError ? error.message : t('No se puede probar este outfit.'),
    };
  }
}

export type SaveLookPlan =
  | { ok: true; request: SaveLookRequest; href: SaveLookTarget }
  | { ok: false; message: string };

export function planSaveLook(outfit: OutfitRef, garments: GarmentRef[]): SaveLookPlan {
  try {
    const request = buildSaveLookRequest(outfit, garments);
    return { ok: true, request, href: saveLookHref(request) };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof DomainError
          ? error.message
          : t('No se ha podido preparar el look para guardarlo.'),
    };
  }
}

export function describeWear(marked: MarkedWear): string {
  if (marked.replayed) return t('Este uso ya estaba registrado: no se ha sumado otro.');
  const count = marked.outfit.wornCount;
  if (count === 1) return t('Registrado. Lo has usado 1 vez.');
  return t('Registrado. Lo has usado {count} veces.', { count });
}

/** Valida la petición de uso antes de salir al puerto con la clave de idempotencia indicada. */
export function buildMarkWornRequest(outfitId: string, idempotencyKey: string) {
  return parseMarkOutfitWornRequest({ outfitId, idempotencyKey });
}
