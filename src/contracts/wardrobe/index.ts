export const CATEGORIES = [
  'top',
  'bottom',
  'dress',
  'outerwear',
  'shoes',
  'bag',
  'accessory',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  top: 'Parte de arriba',
  bottom: 'Parte de abajo',
  dress: 'Vestido',
  outerwear: 'Abrigo',
  shoes: 'Calzado',
  bag: 'Bolso',
  accessory: 'Accesorio',
};

export const GARMENT_STATUSES = ['pending', 'ready', 'error'] as const;
export type GarmentStatus = (typeof GARMENT_STATUSES)[number];

export type AssetRef = { bucket: string; path: string };

export type GarmentRef = {
  id: string;
  userId: string;
  name?: string;
  imagePath: string;
  asset?: AssetRef;
  imageUrl?: string;
  category: Category;
  colors: string[];
  seasons: string[];
  styleTags: string[];
  tryonable: boolean;
  status: GarmentStatus;
  archived?: boolean;
  createdAt?: string;
};

export type OutfitRef = {
  id: string;
  userId: string;
  garmentIds: string[];
  occasion?: string;
  explanation?: string;
  wornCount?: number;
};

export type GarmentUsage = {
  wornCount: number;
  lastWornAt?: string;
  outfits: OutfitRef[];
};

export type WearEventRef = {
  id: string;
  userId: string;
  outfitId: string;
  garmentIds: string[];
  occurredAt: string;
};

export type GarmentFilter = {
  category?: Category;
  colors?: string[];
  seasons?: string[];
  query?: string;
};

export type Failure = { code: string; message: string; retryable: boolean };
export type Result<T> = { ok: true; data: T } | { ok: false; error: Failure };
export type Session = { userId: string; accessToken: string };

export class DomainError extends Error {
  code: string;
  retryable: boolean;
  constructor(code: string, message: string, retryable = false) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.retryable = retryable;
  }
}

export function text(value: unknown, field: string, max = 200): string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > max) {
    throw new DomainError('INVALID_DATA', 'El campo ' + field + ' no es válido.');
  }
  return value.trim();
}

function stringList(value: unknown, field: string, limit = 20): string[] {
  if (!Array.isArray(value) || value.length > limit) {
    throw new DomainError('INVALID_DATA', 'El campo ' + field + ' no es válido.');
  }
  return [...new Set(value.map((item) => text(item, field)))];
}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new DomainError('INVALID_DATA', 'Los datos de la prenda no son válidos.');
  }
  return value as Record<string, unknown>;
}

const ALLOWED_BUCKETS = ['garment-images'];

export function parseAsset(value: unknown, userId?: string): AssetRef {
  const asset = object(value);
  const bucket = text(asset.bucket, 'bucket', 60);
  const path = text(asset.path, 'imagen', 500);
  if (
    !ALLOWED_BUCKETS.includes(bucket) ||
    path.includes('..') ||
    path.includes('\\') ||
    /[%?:#]/.test(path) ||
    path.startsWith('/') ||
    (userId !== undefined && !path.startsWith(userId + '/'))
  ) {
    throw new DomainError('FORBIDDEN_ASSET', 'La imagen no pertenece a tu armario.');
  }
  return { bucket, path };
}

export function isSafeImagePath(path: string, userId: string): boolean {
  return (
    path.startsWith(userId + '/') &&
    !path.includes('..') &&
    !path.includes('\\') &&
    !/^(https?:)?\/\//.test(path) &&
    !/[%?:#]/.test(path)
  );
}

export function parseGarment(value: unknown, expectedUserId?: string): GarmentRef {
  const raw = object(value);
  const userId = text(raw.userId, 'userId', 100);
  if (expectedUserId !== undefined && userId !== expectedUserId) {
    throw new DomainError('FORBIDDEN_ASSET', 'Esta prenda no pertenece a tu armario.');
  }
  const category = text(raw.category, 'categoría', 40);
  if (!CATEGORIES.includes(category as Category)) {
    throw new DomainError('INVALID_DATA', 'La categoría de la prenda no es válida.');
  }
  const status = text(raw.status, 'estado', 20);
  if (!GARMENT_STATUSES.includes(status as GarmentStatus)) {
    throw new DomainError('INVALID_DATA', 'El estado de la prenda no es válido.');
  }
  const imagePath = text(raw.imagePath, 'imagen', 500);
  if (!isSafeImagePath(imagePath, userId)) {
    throw new DomainError('FORBIDDEN_ASSET', 'La imagen no pertenece a tu armario.');
  }
  if (typeof raw.tryonable !== 'boolean') {
    throw new DomainError('INVALID_DATA', 'El campo tryonable no es válido.');
  }
  const garment: GarmentRef = {
    id: text(raw.id, 'id', 100),
    userId,
    imagePath,
    category: category as Category,
    colors: stringList(raw.colors ?? [], 'colores'),
    seasons: stringList(raw.seasons ?? [], 'temporadas'),
    styleTags: stringList(raw.styleTags ?? [], 'etiquetas'),
    tryonable: raw.tryonable,
    status: status as GarmentStatus,
  };
  if (raw.name !== undefined) garment.name = text(raw.name, 'nombre', 80);
  if (raw.createdAt !== undefined) garment.createdAt = text(raw.createdAt, 'fecha', 40);
  if (raw.archived === true) garment.archived = true;
  if (raw.asset !== undefined) garment.asset = parseAsset(raw.asset, userId);
  if (raw.imageUrl !== undefined) garment.imageUrl = text(raw.imageUrl, 'imagen', 1000);
  return garment;
}

export function parseGarmentFilter(value: unknown): GarmentFilter {
  if (value === undefined || value === null) return {};
  const raw = object(value);
  const filter: GarmentFilter = {};
  if (raw.category !== undefined && raw.category !== null && raw.category !== '') {
    const category = text(raw.category, 'categoría', 40);
    if (!CATEGORIES.includes(category as Category)) {
      throw new DomainError('INVALID_INPUT', 'La categoría del filtro no es válida.');
    }
    filter.category = category as Category;
  }
  if (raw.colors !== undefined) {
    const colors = stringList(raw.colors, 'colores');
    if (colors.length > 0) filter.colors = colors;
  }
  if (raw.seasons !== undefined) {
    const seasons = stringList(raw.seasons, 'temporadas');
    if (seasons.length > 0) filter.seasons = seasons;
  }
  if (raw.query !== undefined && raw.query !== null) {
    if (typeof raw.query === 'string' && raw.query.trim() !== '') {
      filter.query = text(raw.query, 'búsqueda', 80);
    }
  }
  return filter;
}

export function isGarmentVisible(garment: GarmentRef): boolean {
  return garment.status === 'ready' && garment.archived !== true;
}

export const MAX_GARMENT_IMAGE_BYTES = 4 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
] as const;

export type GarmentImageInput = {
  uri: string;
  width?: number;
  height?: number;
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
};

export type PreparedGarmentImage = {
  uri: string;
  mimeType: 'image/jpeg';
  size: number;
  width: number;
  height: number;
  /** JPEG bytes in base64 (no data: prefix). Uploading these avoids re-reading a native file URI. */
  base64?: string;
};

export type CreateGarmentInput = {
  id: string;
  userId: string;
  asset: AssetRef;
  category: Category;
  status: 'pending';
  name?: string;
  colors?: string[];
  seasons?: string[];
  styleTags?: string[];
  tryonable?: boolean;
};

export const SEASON_OPTIONS = ['primavera', 'verano', 'otoño', 'invierno'] as const;
export const COLOR_OPTIONS = [
  'blanco',
  'negro',
  'azul',
  'rosa',
  'beige',
  'marrón',
  'gris',
  'verde',
  'rojo',
  'amarillo',
  'lila',
] as const;
export const STYLE_TAG_OPTIONS = [
  'casual',
  'formal',
  'trabajo',
  'fiesta',
  'deporte',
  'básico',
  'elegante',
  'abrigo',
  'diario',
] as const;

export type GarmentTags = {
  category: Category;
  colors: string[];
  seasons: string[];
  styleTags: string[];
  tryonable: boolean;
};

export type UpdateGarmentTagsInput = {
  id: string;
  userId: string;
  tags: GarmentTags;
};

export const GARMENT_SUBJECTS = ['single_garment', 'no_garment', 'multiple_garments'] as const;
export type GarmentSubject = (typeof GARMENT_SUBJECTS)[number];

export function parseGarmentSubject(value: unknown): GarmentSubject {
  const raw = object(value);
  const subject = raw.subject;
  if (typeof subject !== 'string' || !GARMENT_SUBJECTS.includes(subject as GarmentSubject)) {
    throw new DomainError(
      'INVALID_AI_RESPONSE',
      'La respuesta de visión no es válida. Rellena las etiquetas a mano.',
      true,
    );
  }
  return subject as GarmentSubject;
}

export function parseGarmentTags(value: unknown): GarmentTags {
  const raw = object(value);
  const category = text(raw.category, 'categoría', 40);
  if (!CATEGORIES.includes(category as Category)) {
    throw new DomainError('INVALID_TAGS', 'La categoría detectada no es válida.');
  }
  const colors = stringList(raw.colors, 'colores');
  if (colors.length === 0) {
    throw new DomainError('INVALID_TAGS', 'Indica al menos un color.');
  }
  const seasons = stringList(raw.seasons, 'temporadas');
  if (seasons.length === 0) {
    throw new DomainError('INVALID_TAGS', 'Indica al menos una temporada.');
  }
  const styleTags = stringList(raw.styleTags ?? [], 'etiquetas');
  if (typeof raw.tryonable !== 'boolean') {
    throw new DomainError('INVALID_TAGS', 'No se ha podido determinar si la prenda es probable.');
  }
  return { category: category as Category, colors, seasons, styleTags, tryonable: raw.tryonable };
}

export function parseUpdateGarmentTags(
  value: unknown,
  expectedUserId?: string,
): UpdateGarmentTagsInput {
  const raw = object(value);
  const userId = text(raw.userId, 'userId', 100);
  if (expectedUserId !== undefined && userId !== expectedUserId) {
    throw new DomainError('FORBIDDEN_ASSET', 'Esta prenda no pertenece a tu armario.');
  }
  return { id: text(raw.id, 'id', 100), userId, tags: parseGarmentTags(raw.tags) };
}

export type UpdateGarmentInput = {
  id: string;
  userId: string;
  name?: string;
  category?: Category;
  colors?: string[];
  seasons?: string[];
  styleTags?: string[];
  tryonable?: boolean;
  status?: GarmentStatus;
  archived?: boolean;
};

export function parseUpdateGarment(value: unknown, expectedUserId?: string): UpdateGarmentInput {
  const raw = object(value);
  const userId = text(raw.userId, 'userId', 100);
  if (expectedUserId !== undefined && userId !== expectedUserId) {
    throw new DomainError('FORBIDDEN_ASSET', 'Esta prenda no pertenece a tu armario.');
  }
  const update: UpdateGarmentInput = { id: text(raw.id, 'id', 100), userId };
  let changes = 0;
  if (raw.name !== undefined) {
    update.name = text(raw.name, 'nombre', 80);
    changes += 1;
  }
  if (raw.category !== undefined) {
    const category = text(raw.category, 'categoría', 40);
    if (!CATEGORIES.includes(category as Category)) {
      throw new DomainError('INVALID_DATA', 'La categoría de la prenda no es válida.');
    }
    update.category = category as Category;
    changes += 1;
  }
  if (raw.colors !== undefined) {
    update.colors = stringList(raw.colors, 'colores');
    changes += 1;
  }
  if (raw.seasons !== undefined) {
    update.seasons = stringList(raw.seasons, 'temporadas');
    changes += 1;
  }
  if (raw.styleTags !== undefined) {
    update.styleTags = stringList(raw.styleTags, 'etiquetas');
    changes += 1;
  }
  if (raw.tryonable !== undefined) {
    if (typeof raw.tryonable !== 'boolean') {
      throw new DomainError('INVALID_DATA', 'El campo tryonable no es válido.');
    }
    update.tryonable = raw.tryonable;
    changes += 1;
  }
  if (raw.status !== undefined) {
    const status = text(raw.status, 'estado', 20);
    if (!GARMENT_STATUSES.includes(status as GarmentStatus)) {
      throw new DomainError('INVALID_DATA', 'El estado de la prenda no es válido.');
    }
    update.status = status as GarmentStatus;
    changes += 1;
  }
  if (raw.archived !== undefined) {
    if (typeof raw.archived !== 'boolean') {
      throw new DomainError('INVALID_DATA', 'El campo archived no es válido.');
    }
    update.archived = raw.archived;
    changes += 1;
  }
  if (changes === 0) {
    throw new DomainError('INVALID_INPUT', 'No hay cambios para guardar.');
  }
  return update;
}

export function assertImageAsset(input: GarmentImageInput): void {
  if (typeof input.uri !== 'string' || input.uri.trim() === '') {
    throw new DomainError('INVALID_IMAGE', 'No hemos podido leer la imagen. Prueba con otra.');
  }
  if (
    input.width !== undefined &&
    input.height !== undefined &&
    (!Number.isFinite(input.width) ||
      !Number.isFinite(input.height) ||
      input.width <= 0 ||
      input.height <= 0)
  ) {
    throw new DomainError('INVALID_IMAGE', 'Las dimensiones de la imagen no son válidas.');
  }
  if (input.mimeType !== undefined && input.mimeType !== null && input.mimeType !== '') {
    if (
      !ALLOWED_IMAGE_MIME_TYPES.includes(
        input.mimeType.toLowerCase() as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
      )
    ) {
      throw new DomainError('INVALID_IMAGE', 'El archivo debe ser una imagen JPG, PNG o WebP.');
    }
  }
  if (input.fileSize !== undefined && input.fileSize > MAX_GARMENT_IMAGE_BYTES * 6) {
    throw new DomainError(
      'IMAGE_TOO_LARGE',
      'La imagen original es demasiado grande. Prueba con otra.',
    );
  }
}

export function assertImageWithinLimit(size: number): void {
  if (!Number.isFinite(size) || size <= 0) {
    throw new DomainError('INVALID_IMAGE', 'No hemos podido leer la imagen. Prueba con otra.');
  }
  if (size > MAX_GARMENT_IMAGE_BYTES) {
    throw new DomainError(
      'IMAGE_TOO_LARGE',
      'La imagen supera los 4 MB. Prueba con otra o recórtala.',
    );
  }
}

export function parseCreateGarment(value: unknown, expectedUserId?: string): CreateGarmentInput {
  const raw = object(value);
  const userId = text(raw.userId, 'userId', 100);
  if (expectedUserId !== undefined && userId !== expectedUserId) {
    throw new DomainError('FORBIDDEN_ASSET', 'Esta prenda no pertenece a tu armario.');
  }
  const category = text(raw.category, 'categoría', 40);
  if (!CATEGORIES.includes(category as Category)) {
    throw new DomainError('INVALID_DATA', 'La categoría de la prenda no es válida.');
  }
  const status = raw.status ?? 'pending';
  if (status !== 'pending') {
    throw new DomainError('INVALID_DATA', 'Una prenda nueva debe empezar en estado pendiente.');
  }
  const input: CreateGarmentInput = {
    id: text(raw.id, 'id', 100),
    userId,
    asset: parseAsset(raw.asset, userId),
    category: category as Category,
    status: 'pending',
    colors: stringList(raw.colors ?? [], 'colores'),
    seasons: stringList(raw.seasons ?? [], 'temporadas'),
    styleTags: stringList(raw.styleTags ?? [], 'etiquetas'),
    tryonable: raw.tryonable === true,
  };
  if (raw.name !== undefined) input.name = text(raw.name, 'nombre', 80);
  return input;
}

export function errorMessage(error: unknown): string {
  return error instanceof DomainError
    ? error.message
    : 'No se ha podido cargar tu armario. Inténtalo de nuevo.';
}

export function toFailure(error: unknown): Failure {
  if (error instanceof DomainError) {
    return { code: error.code, message: error.message, retryable: error.retryable };
  }
  return {
    code: 'UNAVAILABLE',
    message: 'No se ha podido cargar tu armario. Inténtalo de nuevo.',
    retryable: true,
  };
}

export async function result<T>(operation: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await operation() };
  } catch (error) {
    return { ok: false, error: toFailure(error) };
  }
}
