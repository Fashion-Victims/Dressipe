import type { AssetRef } from '../../contracts/wardrobe/index.ts';
import { DEMO_USER, fixtureAssets } from './fixtures.ts';

export function localDemoImage(asset?: AssetRef): number | undefined {
  if (!asset || asset.bucket !== 'garment-images' || !asset.path.startsWith(DEMO_USER + '/')) {
    return undefined;
  }
  const file = asset.path
    .split('/')
    .pop()
    ?.replace(/\.png$/i, '');
  if (!file || !Object.hasOwn(fixtureAssets, file)) return undefined;
  return fixtureAssets[file as keyof typeof fixtureAssets];
}
