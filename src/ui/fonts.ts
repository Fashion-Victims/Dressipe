import { fonts } from './theme.ts';

/** Font files loaded by the root layout. Keys are the `fontFamily` names used by the theme. */
export const latoFonts = {
  [fonts.regular]: require('../../assets/fonts/Lato-Regular.ttf'),
  [fonts.bold]: require('../../assets/fonts/Lato-Bold.ttf'),
};
