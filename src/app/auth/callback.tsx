import { Stack } from 'expo-router';
import { AuthCallbackScreen } from '@/features/account/AuthLinkScreens';
import { t } from '../../i18n/translate';

export default function AuthCallbackRoute() {
  return (
    <>
      <Stack.Screen options={{ title: t('Confirmar cuenta') }} />
      <AuthCallbackScreen />
    </>
  );
}
