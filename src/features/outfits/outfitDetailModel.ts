import {
  CATEGORY_LABELS,
  DomainError,
  isGarmentAvailable,
  parseReplaceGarmentRequest,
} from '../../contracts/outfits/index.ts';
import type {
  GarmentRef,
  OutfitRef,
  ReplaceGarmentRequest,
} from '../../contracts/outfits/index.ts';

/** US-11.1: detalle de outfit y cambio de una prenda por otra de su misma categoría. */

export type DetailGarment = {
  id: string;
  category: GarmentRef['category'] | null;
  label: string;
  colors: string[];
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
  if (clean.length === 0) return 'Sin colores';
  return clean.map(capitalize).join(', ');
}

export function wornCountLabel(count: number): string {
  if (count <= 0) return 'Sin usos todavía';
  return count === 1 ? '1 uso' : count + ' usos';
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
        label: 'Prenda no disponible',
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
      label: CATEGORY_LABELS[garment.category],
      colors: [...garment.colors],
      present: true,
      archived,
      available: isGarmentAvailable(garment),
    };
    if (garment.imagePath) piece.imagePath = garment.imagePath;
    return piece;
  });

  const missingIds = pieces.filter((piece) => !piece.present).map((piece) => piece.id);
  const archivedCount = pieces.filter((piece) => piece.archived).length;
  const occasion = outfit.occasion.trim() || 'Sin ocasión';
  const explanation =
    outfit.explanation.trim() ||
    'Este look combina ' +
      pieces.length +
      (pieces.length === 1 ? ' prenda de tu armario.' : ' prendas de tu armario.');

  return {
    id: outfit.id,
    occasion,
    title: 'Look · ' + capitalize(occasion),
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
        label: CATEGORY_LABELS[garment.category],
        colors: [...garment.colors],
        styleTags: [...garment.styleTags],
      };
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
