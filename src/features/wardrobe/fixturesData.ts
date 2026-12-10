import type { Category, GarmentRef, GarmentTags } from '../../contracts/wardrobe/index.ts';
import { DEMO_USER } from './demoUser.ts';

export type GarmentSeed = {
  id: string;
  name: string;
  file: string;
  category: Category;
  colors: string[];
  seasons: string[];
  styleTags: string[];
  tryonable: boolean;
  archived?: boolean;
};

export const GARMENT_SEEDS: GarmentSeed[] = [
  {
    id: 'demo-garment-top-001',
    name: 'Camiseta blanca',
    file: 'tee',
    category: 'top',
    colors: ['blanco'],
    seasons: ['primavera', 'verano', 'otoño', 'invierno'],
    styleTags: ['básico', 'casual'],
    tryonable: true,
  },
  {
    id: 'demo-garment-top-002',
    name: 'Camisa azul',
    file: 'shirt',
    category: 'top',
    colors: ['azul'],
    seasons: ['primavera', 'otoño'],
    styleTags: ['trabajo', 'formal'],
    tryonable: true,
  },
  {
    id: 'demo-garment-bottom-001',
    name: 'Vaquero recto',
    file: 'jeans',
    category: 'bottom',
    colors: ['azul'],
    seasons: ['otoño', 'invierno'],
    styleTags: ['casual', 'diario'],
    tryonable: true,
  },
  {
    id: 'demo-garment-dress-001',
    name: 'Vestido midi',
    file: 'dress',
    category: 'dress',
    colors: ['rosa'],
    seasons: ['primavera', 'verano'],
    styleTags: ['fiesta', 'elegante'],
    tryonable: true,
  },
  {
    id: 'demo-garment-outerwear-001',
    name: 'Chaqueta de entretiempo',
    file: 'jacket',
    category: 'outerwear',
    colors: ['beige'],
    seasons: ['otoño', 'invierno'],
    styleTags: ['casual', 'abrigo'],
    tryonable: true,
  },
  {
    id: 'demo-garment-shoes-001',
    name: 'Zapatillas blancas',
    file: 'sneakers',
    category: 'shoes',
    colors: ['blanco'],
    seasons: ['primavera', 'verano', 'otoño', 'invierno'],
    styleTags: ['casual', 'deporte'],
    tryonable: false,
  },
  {
    id: 'demo-garment-bag-001',
    name: 'Bolso de mano',
    file: 'bag',
    category: 'bag',
    colors: ['marrón'],
    seasons: ['primavera', 'verano', 'otoño', 'invierno'],
    styleTags: ['diario', 'complemento'],
    tryonable: false,
  },
  {
    id: 'demo-garment-top-003',
    name: 'Jersey de lana',
    file: 'tee',
    category: 'top',
    colors: ['gris'],
    seasons: ['invierno'],
    styleTags: ['abrigo'],
    tryonable: true,
    archived: true,
  },
  {
    id: 'demo-garment-top-004',
    name: 'Blusa verde',
    file: 'blusa-verde',
    category: 'top',
    colors: ['verde'],
    seasons: ['primavera', 'verano'],
    styleTags: ['casual', 'trabajo'],
    tryonable: true,
  },
  {
    id: 'demo-garment-top-005',
    name: 'Top negro',
    file: 'top-negro',
    category: 'top',
    colors: ['negro'],
    seasons: ['verano'],
    styleTags: ['fiesta', 'elegante'],
    tryonable: true,
  },
  {
    id: 'demo-garment-top-006',
    name: 'Sudadera beige',
    file: 'sudadera-beige',
    category: 'top',
    colors: ['beige'],
    seasons: ['otoño', 'invierno'],
    styleTags: ['casual', 'abrigo'],
    tryonable: true,
  },
  {
    id: 'demo-garment-bottom-002',
    name: 'Pantalón negro',
    file: 'pantalon-negro',
    category: 'bottom',
    colors: ['negro'],
    seasons: ['otoño', 'invierno'],
    styleTags: ['formal', 'trabajo'],
    tryonable: true,
  },
  {
    id: 'demo-garment-bottom-003',
    name: 'Falda denim',
    file: 'falda-denim',
    category: 'bottom',
    colors: ['azul'],
    seasons: ['primavera', 'verano'],
    styleTags: ['casual', 'diario'],
    tryonable: true,
  },
  {
    id: 'demo-garment-bottom-004',
    name: 'Shorts beige',
    file: 'shorts-beige',
    category: 'bottom',
    colors: ['beige'],
    seasons: ['verano'],
    styleTags: ['casual', 'deporte'],
    tryonable: true,
  },
  {
    id: 'demo-garment-dress-002',
    name: 'Vestido negro',
    file: 'vestido-negro',
    category: 'dress',
    colors: ['negro'],
    seasons: ['otoño', 'invierno'],
    styleTags: ['fiesta', 'elegante'],
    tryonable: true,
  },
  {
    id: 'demo-garment-dress-003',
    name: 'Vestido floral',
    file: 'vestido-floral',
    category: 'dress',
    colors: ['azul'],
    seasons: ['primavera', 'verano'],
    styleTags: ['fiesta', 'casual'],
    tryonable: true,
  },
  {
    id: 'demo-garment-outerwear-002',
    name: 'Abrigo gris',
    file: 'abrigo-gris',
    category: 'outerwear',
    colors: ['gris'],
    seasons: ['otoño', 'invierno'],
    styleTags: ['abrigo', 'formal'],
    tryonable: true,
  },
  {
    id: 'demo-garment-outerwear-003',
    name: 'Cazadora negra',
    file: 'cazadora-negra',
    category: 'outerwear',
    colors: ['negro'],
    seasons: ['primavera', 'otoño'],
    styleTags: ['casual', 'diario'],
    tryonable: true,
  },
  {
    id: 'demo-garment-shoes-002',
    name: 'Botas marrón',
    file: 'botas-marron',
    category: 'shoes',
    colors: ['marrón'],
    seasons: ['otoño', 'invierno'],
    styleTags: ['casual', 'abrigo'],
    tryonable: false,
  },
  {
    id: 'demo-garment-shoes-003',
    name: 'Sandalias beige',
    file: 'sandalias-beige',
    category: 'shoes',
    colors: ['beige'],
    seasons: ['verano'],
    styleTags: ['casual', 'fiesta'],
    tryonable: false,
  },
  {
    id: 'demo-garment-bag-002',
    name: 'Tote negro',
    file: 'tote-negro',
    category: 'bag',
    colors: ['negro'],
    seasons: ['primavera', 'verano', 'otoño', 'invierno'],
    styleTags: ['trabajo', 'diario'],
    tryonable: false,
  },
  {
    id: 'demo-garment-bag-003',
    name: 'Bolso rosa',
    file: 'bolso-rosa',
    category: 'bag',
    colors: ['rosa'],
    seasons: ['primavera', 'verano'],
    styleTags: ['fiesta', 'complemento'],
    tryonable: false,
  },
  {
    id: 'demo-garment-accessory-001',
    name: 'Bufanda verde',
    file: 'bufanda-verde',
    category: 'accessory',
    colors: ['verde'],
    seasons: ['otoño', 'invierno'],
    styleTags: ['abrigo', 'complemento'],
    tryonable: false,
  },
  {
    id: 'demo-garment-accessory-002',
    name: 'Cinturón negro',
    file: 'cinturon-negro',
    category: 'accessory',
    colors: ['negro'],
    seasons: ['primavera', 'verano', 'otoño', 'invierno'],
    styleTags: ['formal', 'complemento'],
    tryonable: false,
  },
  {
    id: 'demo-garment-accessory-003',
    name: 'Gorra azul',
    file: 'gorra-azul',
    category: 'accessory',
    colors: ['azul'],
    seasons: ['primavera', 'verano'],
    styleTags: ['casual', 'deporte'],
    tryonable: false,
  },
];

export function buildGarment(seed: GarmentSeed): GarmentRef {
  const imagePath = DEMO_USER + '/' + seed.file + '.png';
  const garment: GarmentRef = {
    id: seed.id,
    userId: DEMO_USER,
    name: seed.name,
    imagePath,
    asset: { bucket: 'garment-images', path: imagePath },
    category: seed.category,
    colors: [...seed.colors],
    seasons: [...seed.seasons],
    styleTags: [...seed.styleTags],
    tryonable: seed.tryonable,
    status: 'ready',
    createdAt: '2026-12-09T12:00:00Z',
  };
  if (seed.archived) garment.archived = true;
  return garment;
}

export const garmentFixtures: GarmentRef[] = GARMENT_SEEDS.map(buildGarment);

const TAG_DEFAULTS: Record<
  Category,
  { colors: string[]; seasons: string[]; styleTags: string[]; tryonable: boolean }
> = {
  top: {
    colors: ['blanco'],
    seasons: ['primavera', 'verano'],
    styleTags: ['casual', 'básico'],
    tryonable: true,
  },
  bottom: {
    colors: ['azul'],
    seasons: ['otoño', 'invierno'],
    styleTags: ['casual', 'diario'],
    tryonable: true,
  },
  dress: {
    colors: ['rosa'],
    seasons: ['primavera', 'verano'],
    styleTags: ['fiesta', 'elegante'],
    tryonable: true,
  },
  outerwear: {
    colors: ['beige'],
    seasons: ['otoño', 'invierno'],
    styleTags: ['abrigo', 'casual'],
    tryonable: true,
  },
  shoes: {
    colors: ['blanco'],
    seasons: ['primavera', 'verano', 'otoño', 'invierno'],
    styleTags: ['casual', 'deporte'],
    tryonable: false,
  },
  bag: {
    colors: ['marrón'],
    seasons: ['primavera', 'verano', 'otoño', 'invierno'],
    styleTags: ['diario', 'complemento'],
    tryonable: false,
  },
  accessory: {
    colors: ['negro'],
    seasons: ['primavera', 'verano', 'otoño', 'invierno'],
    styleTags: ['complemento'],
    tryonable: false,
  },
};

export function fixtureTagsFor(garment: GarmentRef): GarmentTags {
  const defaults = TAG_DEFAULTS[garment.category];
  return {
    category: garment.category,
    colors: garment.colors.length > 0 ? garment.colors : defaults.colors,
    seasons: garment.seasons.length > 0 ? garment.seasons : defaults.seasons,
    styleTags: garment.styleTags.length > 0 ? garment.styleTags : defaults.styleTags,
    tryonable: defaults.tryonable,
  };
}
