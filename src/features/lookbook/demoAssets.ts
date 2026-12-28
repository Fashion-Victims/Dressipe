import { DomainError, parseAsset, type AssetRef } from '../../contracts/lookbook/index.ts';

// C names fixture images after the garment id. Match the corresponding wardrobe illustration.
const outfitFiles = new Map([
  ['demo-garment-top-001.png', 'tee'],
  ['demo-garment-top-002.png', 'shirt'],
  ['demo-garment-bottom-001.png', 'jeans'],
  ['demo-garment-bottom-002.png', 'pantalon-negro'],
  ['demo-garment-dress-001.png', 'dress'],
  ['demo-garment-outerwear-001.png', 'jacket'],
  ['demo-garment-shoes-001.png', 'sneakers'],
  ['demo-garment-shoes-002.png', 'botas-marron'],
  ['demo-garment-accessory-001.png', 'bufanda-verde'],
] as const);

const garmentFiles = new Map<string, string>(outfitFiles);
for (const name of [...outfitFiles.values(), 'top', 'bottom', 'shoes', 'alternate']) {
  garmentFiles.set(name + '.png', name);
}

/** Only resolve known, bundled demo assets. Live images always use D's signed URL service. */
export function demoAssetKey(asset: AssetRef, userId: string): string {
  const { bucket, path } = parseAsset(asset, userId);
  const file = path.slice(userId.length + 1);
  if (bucket === 'inspiration-images' && file === 'inspiration.png') return 'inspiration';
  if (
    bucket === 'tryon-images' &&
    (file === 'tryon-demo.jpeg' || /^tryon-mock-tryon-\d{3,}\.png$/.test(file))
  ) {
    // The mock creates one path per job. The offline result is a single bundled JPEG.
    return 'tryon';
  }
  if (bucket === 'garment-images' || bucket === 'look-images') {
    const key = garmentFiles.get(file);
    if (key) return key;
  }
  throw new DomainError('NOT_FOUND', 'Imagen no disponible.');
}
