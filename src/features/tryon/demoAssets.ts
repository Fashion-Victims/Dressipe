import type { AssetRef } from '../../contracts/tryon/index.ts';
import { DEMO_USER } from '../../contracts/account/index.ts';

/** Demo try-on result photo (no provider call). Only used in fixture mode. */
export const demoTryonImage = require('../../../assets/tryon/tryon-demo.jpeg');

/** Garment thumbnails of the offline demo outfit (fixtures.ts), by file name. */
const demoGarmentImages: Record<string, number> = {
  'tee.png': require('../../../assets/dressipe_images/garments/oat-cardigan.jpeg'),
  'jeans.png': require('../../../assets/wardrobe/jeans.png'),
  'sneakers.png': require('../../../assets/wardrobe/sneakers.png'),
  'blusa-verde.png': require('../../../assets/wardrobe/blusa-verde.png'),
};

export function localTryonImage(asset?: AssetRef): number | undefined {
  if (!asset || asset.bucket !== 'tryon-images' || !asset.path.startsWith(DEMO_USER + '/')) {
    return undefined;
  }
  return demoTryonImage;
}

export function localGarmentImage(imagePath: string): number | undefined {
  if (!imagePath.startsWith(DEMO_USER + '/')) return undefined;
  return demoGarmentImages[imagePath.slice(DEMO_USER.length + 1)];
}
