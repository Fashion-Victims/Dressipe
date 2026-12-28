import { Stack } from 'expo-router';
import { ResetPasswordScreen } from '@/features/account/AuthLinkScreens';
import { t } from '../../i18n/translate';

export default function ResetPasswordRoute() {
  return (
    <>
      <Stack.Screen options={{ title: t('Contraseña') }} />
      <ResetPasswordScreen />
    </>
  );
}
