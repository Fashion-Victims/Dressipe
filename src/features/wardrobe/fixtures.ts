import { DEMO_USER } from './demoUser.ts';

export { DEMO_USER };
export {
  GARMENT_SEEDS,
  buildGarment,
  fixtureTagsFor,
  garmentFixtures as fixtureGarments,
} from './fixturesData.ts';

export const fixtureAssets = {
  tee: require('../../../assets/wardrobe/tee.png'),
  shirt: require('../../../assets/wardrobe/shirt.png'),
  jeans: require('../../../assets/wardrobe/jeans.png'),
  dress: require('../../../assets/wardrobe/dress.png'),
  jacket: require('../../../assets/wardrobe/jacket.png'),
  sneakers: require('../../../assets/wardrobe/sneakers.png'),
  bag: require('../../../assets/wardrobe/bag.png'),
};
