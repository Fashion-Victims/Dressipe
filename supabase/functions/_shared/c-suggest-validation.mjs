import {
  DomainError,
  MAX_GARMENTS_PER_OUTFIT,
  isGarmentAvailable,
} from '../../../src/contracts/outfits/index.ts';

function invalid(message) {
  return new DomainError('INVALID_AI_RESPONSE', message, true);
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function aiText(value, field, max) {
  if (typeof value !== 'string' || value.trim() === '' || value.length > max) {
    throw invalid('La respuesta de la IA no es válida: ' + field + '.');
  }
  return value.trim();
}

/**
 * Valida la salida del LLM contra el armario real de la sesión.
 * Solo se aceptan IDs propios, activos y combinables; nunca se corrigen inventando prendas.
 */
export function parseAiSuggestions(value, { garments, occasion, limit }) {
  if (!isRecord(value) || !Array.isArray(value.outfits) || value.outfits.length === 0) {
    throw invalid('La IA no ha devuelto propuestas.');
  }
  if (Object.keys(value).some((key) => key !== 'outfits')) {
    throw invalid('La IA ha devuelto campos inesperados.');
  }
  if (value.outfits.length > limit) {
    throw invalid('La IA ha devuelto más propuestas de las solicitadas.');
  }

  const byId = new Map(
    garments.filter(isGarmentAvailable).map((garment) => [garment.id, garment]),
  );
  const seen = new Set();

  return value.outfits.map((entry, index) => {
    if (!isRecord(entry)) throw invalid('Propuesta ' + (index + 1) + ' no válida.');
    const keys = Object.keys(entry).sort();
    if (keys.join(',') !== 'explanation,garmentIds') {
      throw invalid('Propuesta ' + (index + 1) + ' con campos inesperados.');
    }
    if (!Array.isArray(entry.garmentIds) || entry.garmentIds.length === 0) {
      throw invalid('Propuesta ' + (index + 1) + ' sin prendas.');
    }
    if (entry.garmentIds.length > MAX_GARMENTS_PER_OUTFIT) {
      throw invalid('Propuesta ' + (index + 1) + ' con demasiadas prendas.');
    }
    const garmentIds = entry.garmentIds.map((id) => aiText(id, 'id de prenda', 100));
    if (new Set(garmentIds).size !== garmentIds.length) {
      throw invalid('Propuesta ' + (index + 1) + ' con prendas repetidas.');
    }
    for (const id of garmentIds) {
      if (!byId.has(id)) {
        throw invalid('La IA ha usado una prenda que no está en tu armario.');
      }
    }
    const categories = garmentIds.map((id) => byId.get(id).category);
    const combinable =
      categories.includes('dress') ||
      (categories.includes('top') && categories.includes('bottom'));
    if (!combinable) {
      throw invalid('Propuesta ' + (index + 1) + ' no se puede combinar.');
    }
    const signature = [...garmentIds].sort().join('|');
    if (seen.has(signature)) {
      throw invalid('La IA ha repetido una propuesta.');
    }
    seen.add(signature);
    return {
      occasion,
      explanation: aiText(entry.explanation, 'explicación', 600),
      garmentIds,
    };
  });
}
