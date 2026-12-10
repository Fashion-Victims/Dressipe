import type { GarmentRef } from '../../contracts/wardrobe/index.ts';
import { DEMO_USER } from './demoUser.ts';

export { DEMO_USER };

export const fixtureAssets = {
  tee: require('../../../assets/wardrobe/tee.png'),
  shirt: require('../../../assets/wardrobe/shirt.png'),
  jeans: require('../../../assets/wardrobe/jeans.png'),
  dress: require('../../../assets/wardrobe/dress.png'),
  jacket: require('../../../assets/wardrobe/jacket.png'),
  sneakers: require('../../../assets/wardrobe/sneakers.png'),
  bag: require('../../../assets/wardrobe/bag.png'),
};

type Fixture = Omit<GarmentRef, 'userId' | 'asset' | 'status'> & {
  file: keyof typeof fixtureAssets;
};

const fixtures: Fixture[] = [
  {
    id: 'demo-garment-top-001',
    name: 'Camiseta blanca',
    imagePath: DEMO_USER + '/tee.png',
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
    imagePath: DEMO_USER + '/shirt.png',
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
    imagePath: DEMO_USER + '/jeans.png',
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
    imagePath: DEMO_USER + '/dress.png',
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
    imagePath: DEMO_USER + '/jacket.png',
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
    imagePath: DEMO_USER + '/sneakers.png',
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
    imagePath: DEMO_USER + '/bag.png',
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
    imagePath: DEMO_USER + '/tee.png',
    file: 'tee',
    category: 'top',
    colors: ['gris'],
    seasons: ['invierno'],
    styleTags: ['abrigo'],
    tryonable: true,
    archived: true,
  },
];

export const fixtureGarments: GarmentRef[] = fixtures.map(({ file, ...garment }) => ({
  ...garment,
  userId: DEMO_USER,
  status: 'ready',
  asset: { bucket: 'garment-images', path: garment.imagePath },
  createdAt: '2026-12-09T12:00:00Z',
}));
