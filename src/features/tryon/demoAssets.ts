import type { AssetRef } from '../../contracts/tryon/index.ts';
import { DEMO_USER } from '../../contracts/account/index.ts';

/** Demo try-on result photo (no provider call). Only used in fixture mode. */
export const demoTryonImage = require('../../../assets/tryon/tryon-demo.jpeg');

export function localTryonImage(asset?: AssetRef): number | undefined {
  if (!asset || asset.bucket !== 'tryon-images' || !asset.path.startsWith(DEMO_USER + '/')) {
    return undefined;
  }
  return demoTryonImage;
}
