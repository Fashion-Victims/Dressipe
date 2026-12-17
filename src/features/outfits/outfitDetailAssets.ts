/**
 * Miniaturas estáticas de las prendas demo de C para el detalle de outfit (US-11.1).
 * Solo se importa desde componentes Expo; los tests puros no cargan assets.
 * En modo real la prenda se dibuja con su imagePath si es una URI pública o, si no,
 * con el marcador de su categoría.
 */
export const garmentAssets: Record<string, number> = {
  'demo-garment-top-001': require('../../../assets/wardrobe/tee.png'),
  'demo-garment-bottom-001': require('../../../assets/wardrobe/jeans.png'),
  'demo-garment-top-002': require('../../../assets/wardrobe/shirt.png'),
  'demo-garment-bottom-002': require('../../../assets/wardrobe/pantalon-negro.png'),
  'demo-garment-dress-001': require('../../../assets/wardrobe/dress.png'),
  'demo-garment-outerwear-001': require('../../../assets/wardrobe/jacket.png'),
  'demo-garment-shoes-001': require('../../../assets/wardrobe/sneakers.png'),
  'demo-garment-shoes-002': require('../../../assets/wardrobe/botas-marron.png'),
  'demo-garment-accessory-001': require('../../../assets/wardrobe/bufanda-verde.png'),
  'demo-garment-top-003': require('../../../assets/wardrobe/tee.png'),
  'demo-garment-top-004': require('../../../assets/wardrobe/blusa-verde.png'),
};
