import { Stack } from 'expo-router';
import { SaveLookSheet } from '../../features/lookbook/SaveLookSheet';
import { t } from '../../i18n/translate';

export default function SaveLookRoute() {
  return <><Stack.Screen options={{ title: t('Guardar look') }} /><SaveLookSheet /></>;
}
