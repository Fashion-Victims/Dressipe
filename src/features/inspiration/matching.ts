import { DomainError } from '../../contracts/lookbook/index.ts';
import type { GarmentRef, InspirationRef, MatchResult, OutfitDraft } from '../../contracts/lookbook/index.ts';

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export function matchByAttributes(inspiration: InspirationRef, wardrobe: GarmentRef[], userId: string): MatchResult {
  if (inspiration.userId !== userId) throw new DomainError('FORBIDDEN', 'No puedes acceder a esta inspiración.');
  const available = wardrobe.filter((g) => g.userId === userId && g.status === 'ready' && !g.archived);
  const used = new Set<string>();
  const matches = inspiration.pieces.map((piece) => {
    const ranked = available.filter((g) => !used.has(g.id) && g.category === piece.category)
      .map((g) => ({ g, score: g.colors.filter((c) => piece.colors.map(normalize).includes(normalize(c))).length }))
      .sort((a, b) => b.score - a.score || a.g.id.localeCompare(b.g.id));
    const garmentId = ranked[0]?.g.id ?? null;
    if (garmentId) used.add(garmentId);
    return { piece, garmentId };
  });
  return { inspirationId: inspiration.id, matches, explanation: 'Combinación por categoría y color con prendas de tu armario.', mode: 'rules' };
}
export function replaceMatch(match: MatchResult, index: number, garmentId: string, wardrobe: GarmentRef[], userId: string): MatchResult {
  const target = match.matches[index]; const garment = wardrobe.find((g) => g.id === garmentId && g.userId === userId && g.status === 'ready' && !g.archived);
  if (!target || !garment || garment.category !== target.piece.category || match.matches.some((m, i) => i !== index && m.garmentId === garmentId)) throw new DomainError('INVALID_GARMENT', 'Elige una prenda disponible de la misma categoría.');
  return { ...match, matches: match.matches.map((m, i) => i === index ? { ...m, garmentId } : m) };
}
export function outfitFromMatch(match: MatchResult, wardrobe: GarmentRef[], userId: string): OutfitDraft {
  const garmentIds = match.matches.flatMap((m) => m.garmentId ? [m.garmentId] : []);
  if (!garmentIds.length) throw new DomainError('EMPTY_LOOK', 'Añade prendas a tu armario para crear tu versión.');
  if (garmentIds.some((id) => !wardrobe.some((g) => g.id === id && g.userId === userId && g.status === 'ready' && !g.archived))) throw new DomainError('INVALID_GARMENT', 'Una prenda ya no está disponible. Actualiza la combinación.');
  return { userId, garmentIds, occasion: 'Inspiración', explanation: match.explanation, wornCount: 0 };
}
