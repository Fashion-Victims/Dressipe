import { Alert, Platform } from 'react-native';
import type { AssetRef } from '../../contracts/lookbook';
import { t } from '../../i18n/translate';

/** Asks before exporting an image that contains the user's body photo; other images go straight on. */
export function withPhotoConsent(asset: AssetRef | undefined, run: () => void) {
  if (asset?.bucket !== 'body-photos') { run(); return; }
  const note = t('Esta imagen incluye tu foto corporal. ¿Quieres continuar?');
  if (Platform.OS === 'web') { if (window.confirm(note)) run(); }
  else Alert.alert(t('Foto personal'), note, [{ text: t('Cancelar'), style: 'cancel' }, { text: t('Continuar'), onPress: run }]);
}
