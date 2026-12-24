import type { GarmentRef, InspirationRef } from '../../contracts/lookbook/index.ts';
export const DEMO_USER = 'demo-user-001';
export const fixtureAssets = {
  inspiration: require('../../../assets/domain-d/inspiration.png'),
  top: require('../../../assets/domain-d/top.png'),
  bottom: require('../../../assets/domain-d/bottom.png'),
  shoes: require('../../../assets/domain-d/shoes.png'),
  alternate: require('../../../assets/domain-d/alternate.png'),
};
export const fixtureWardrobe: GarmentRef[] = [
  { id: 'demo-garment-top-001', category: 'top', name: 'Camiseta blanca', colors: ['blanco'], imagePath: DEMO_USER + '/top.png' },
  { id: 'demo-garment-bottom-001', category: 'bottom', name: 'Vaquero recto', colors: ['azul'], imagePath: DEMO_USER + '/bottom.png' },
  { id: 'demo-garment-shoes-001', category: 'shoes', name: 'Zapatillas blancas', colors: ['blanco'], imagePath: DEMO_USER + '/shoes.png' },
  { id: 'demo-garment-top-002', category: 'top', name: 'Camiseta verde', colors: ['verde'], imagePath: DEMO_USER + '/alternate.png' },
].map((g) => ({ ...g, category: g.category as GarmentRef['category'], userId: DEMO_USER, seasons: ['primavera'], styleTags: ['casual'], tryonable: ['top', 'bottom'].includes(g.category), status: 'ready', asset: { bucket: 'garment-images', path: g.imagePath } }));
export const fixtureInspiration: InspirationRef = {
  id: 'demo-inspiration-001', userId: DEMO_USER, asset: { bucket: 'inspiration-images', path: DEMO_USER + '/inspiration.png' },
  createdAt: '2026-12-09T12:00:00Z', mode: 'fixture',
  pieces: [
    { category: 'top', colors: ['blanco'], description: 'Camiseta blanca de corte relajado' },
    { category: 'bottom', colors: ['azul'], description: 'Pantalón azul de pierna recta' },
    { category: 'shoes', colors: ['blanco'], description: 'Zapatillas blancas sencillas' },
    { category: 'bag', colors: ['beige'], description: 'Bolso pequeño de tono arena' },
  ],
};
