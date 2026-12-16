import { describeWeather } from '../../../src/contracts/weather/index.ts';

export const SUGGEST_SYSTEM = [
  'Eres un estilista que crea looks solo con el armario de la usuaria.',
  'Nunca inventes prendas ni uses IDs que no estén en la lista recibida.',
  'Devuelve únicamente JSON con la forma {"outfits":[{"garmentIds":["id"],"explanation":"texto"}]}.',
  'Cada outfit debe tener parte de arriba y abajo, o bien un vestido.',
  'La explicación debe ser corta, en español y mencionar la ocasión y el tiempo recibido.',
  'Si no hay datos de tiempo, dilo explícitamente; no inventes la meteorología.',
].join(' ');

const MAX_PROMPT_GARMENTS = 80;

/** Prompt acotado: la lista de IDs permitidos viaja tal cual para poder validarla después. */
export function buildSuggestPrompt({ occasion, weather, garments, profile, limit }) {
  const allowed = garments.slice(0, MAX_PROMPT_GARMENTS).map((garment) => ({
    id: garment.id,
    category: garment.category,
    colors: garment.colors,
    seasons: garment.seasons,
    styleTags: garment.styleTags,
    tryonable: garment.tryonable,
  }));
  const payload = {
    occasion,
    limit,
    weather: weather ? describeWeather(weather) : 'sin datos de tiempo',
    wardrobe: allowed,
    styleTags: profile?.styleTags ?? [],
  };
  return [
    'Elige hasta ' + limit + ' outfits distintos y devuelve solo el JSON acordado.',
    'Datos de la usuaria (todos los garmentIds permitidos están en wardrobe):',
    JSON.stringify(payload),
  ].join('\n');
}
