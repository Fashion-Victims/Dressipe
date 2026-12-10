import type { AssetRef } from '../../contracts/account/index.ts';
import { DEMO_USER } from './fixtures.ts';

/** Synthetic body silhouette (no real person). Only used in fixture mode. */
export const demoBodyPhoto = require('../../../assets/account/body-demo.png');

/** In fixture mode every demo-user body photo (including mock uploads) shows the silhouette. */
export function localBodyPhoto(asset?: AssetRef | null): number | undefined {
  if (!asset || asset.bucket !== 'body-photos' || !asset.path.startsWith(DEMO_USER + '/')) {
    return undefined;
  }
  return demoBodyPhoto;
}
