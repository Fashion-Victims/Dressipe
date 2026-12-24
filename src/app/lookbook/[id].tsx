import { Stack } from 'expo-router';
import LookDetailScreen from '../../features/lookbook/LookDetailScreen';
import { t } from '../../i18n/translate';

export default function LookDetailRoute() {
  return <><Stack.Screen options={{ title: t('Tu look') }} /><LookDetailScreen /></>;
}
