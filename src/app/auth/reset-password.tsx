import { Stack } from 'expo-router';
import { ResetPasswordScreen } from '@/features/account/AuthLinkScreens';

export default function ResetPasswordRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Contraseña' }} />
      <ResetPasswordScreen />
    </>
  );
}
