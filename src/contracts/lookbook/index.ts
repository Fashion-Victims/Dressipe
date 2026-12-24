export const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'bag', 'accessory'] as const;
export type Category = typeof CATEGORIES[number];
export type AssetRef = { bucket: string; path: string };
export type GarmentRef = {
  id: string; userId: string; imagePath: string; category: Category; name?: string;
  colors: string[]; seasons: string[]; styleTags: string[]; tryonable: boolean;
  status: 'pending' | 'ready' | 'error'; archived?: boolean; asset?: AssetRef;
};
export type InspirationPiece = { category: Category; colors: string[]; description: string };
export type InspirationRef = {
  id: string; userId: string; asset: AssetRef; pieces: InspirationPiece[];
  createdAt: string; mode: 'fixture' | 'real';
};
export type OutfitDraft = { userId: string; garmentIds: string[]; occasion: string; explanation: string; wornCount: number };
export type OutfitRef = OutfitDraft & { id: string };
export type Match = { piece: InspirationPiece; garmentId: string | null };
export type MatchResult = { inspirationId: string; matches: Match[]; explanation: string; mode: 'rules' | 'ai' };
export type SaveLookRequest = {
  outfitId?: string; garmentIds: string[]; imagePaths: string[]; assets?: AssetRef[];
  suggestedName?: string; idempotencyKey?: string;
};
export type LookRef = SaveLookRequest & { id: string; userId: string; name: string; createdAt: string; assets: AssetRef[] };
export type Failure = { code: string; message: string; retryable: boolean };
export type Result<T> = { ok: true; data: T } | { ok: false; error: Failure };
export type Session = { userId: string; accessToken: string };
export type DataStore = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };
export type ImageInput = { base64: string; mimeType: string; fileName?: string };
export interface WardrobePort { listGarments(): Promise<GarmentRef[]> }
export interface OutfitPort { saveOutfit(draft: OutfitDraft): Promise<OutfitRef> }
export interface DomainDPort {
  mode: 'fixture' | 'real'; userId: string;
  analyzeInspiration(input: { url?: string; image?: ImageInput; fixture?: boolean }): Promise<InspirationRef>;
  getInspiration(id: string): Promise<InspirationRef>;
  matchInspiration(inspiration: InspirationRef, garments: GarmentRef[]): Promise<MatchResult>;
  saveLook(request: SaveLookRequest & { name: string; idempotencyKey: string }): Promise<LookRef>;
  listLooks(): Promise<LookRef[]>;
  getLook(id: string): Promise<LookRef>;
  resolveAsset(asset: AssetRef): Promise<string>;
}

export class DomainError extends Error {
  code: string; retryable: boolean;
  constructor(code: string, message: string, retryable = false) { super(message); this.code = code; this.retryable = retryable; }
}
export function text(value: unknown, field: string, max = 200): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new DomainError('INVALID_INPUT', 'Revisa ' + field + '.');
  return value.trim();
}
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new DomainError('INVALID_INPUT', 'Datos no válidos.');
  return value as Record<string, unknown>;
}
export function stringArray(value: unknown, field: string, limit = 20): string[] {
  if (!Array.isArray(value) || value.length > limit) throw new DomainError('INVALID_INPUT', 'Revisa ' + field + '.');
  return [...new Set(value.map((v) => text(v, field)))];
}
export function parsePieces(value: unknown): InspirationPiece[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 12) throw new DomainError('INVALID_AI_RESPONSE', 'No hemos podido identificar las prendas. Prueba otra captura.', true);
  return value.map((v) => {
    const piece = object(v);
    if (!CATEGORIES.includes(piece.category as Category)) throw new DomainError('INVALID_AI_RESPONSE', 'La descripción contiene una categoría desconocida.', true);
    return { category: piece.category as Category, colors: stringArray(piece.colors, 'colores', 8), description: text(piece.description, 'descripción', 300) };
  });
}
export function parseAsset(value: unknown, userId?: string): AssetRef {
  const asset = object(value); const bucket = text(asset.bucket, 'bucket'); const path = text(asset.path, 'imagen', 500);
  if (!['inspiration-images', 'look-images', 'garment-images', 'tryon-images', 'body-photos'].includes(bucket)
      || path.includes('..') || /[\\%?:#]/.test(path) || path.startsWith('/') || (userId && !path.startsWith(userId + '/'))) {
    throw new DomainError('FORBIDDEN_ASSET', 'La imagen no pertenece a tu cuenta.');
  }
  return { bucket, path };
}
export function parseSaveLook(value: unknown, userId?: string): SaveLookRequest & { name: string; idempotencyKey: string; assets: AssetRef[] } {
  const v = object(value);
  const garmentIds = stringArray(v.garmentIds, 'prendas', 12);
  if (!garmentIds.length) throw new DomainError('EMPTY_LOOK', 'Elige al menos una prenda para guardar.');
  const imagePaths = stringArray(v.imagePaths ?? [], 'imágenes', 12);
  const rawAssets = v.assets ?? imagePaths.map((path) => ({ bucket: 'look-images', path }));
  if (!Array.isArray(rawAssets) || rawAssets.length > 12) throw new DomainError('INVALID_INPUT', 'Demasiadas imágenes.');
  const assets = rawAssets.map((a) => parseAsset(a, userId));
  return { name: text(v.name, 'nombre', 80), garmentIds, imagePaths: assets.map((a) => a.path), assets,
    idempotencyKey: text(v.idempotencyKey, 'identificador de guardado', 100),
    ...(v.outfitId ? { outfitId: text(v.outfitId, 'outfit') } : {}) };
}
export function errorMessage(error: unknown): string {
  return error instanceof DomainError ? error.message : 'No se ha podido completar la acción. Inténtalo de nuevo.';
}
export async function result<T>(operation: () => Promise<T>): Promise<Result<T>> {
  try { return { ok: true, data: await operation() }; }
  catch (error) { return { ok: false, error: error instanceof DomainError ? { code: error.code, message: error.message, retryable: error.retryable } : { code: 'UNAVAILABLE', message: errorMessage(error), retryable: true } }; }
}
