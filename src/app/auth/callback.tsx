import { Stack } from 'expo-router';
import { AuthCallbackScreen } from '@/features/account/AuthLinkScreens';

export default function AuthCallbackRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Confirmar cuenta' }} />
      <AuthCallbackScreen />
    </>
  );
}
