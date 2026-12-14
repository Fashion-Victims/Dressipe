import { Stack } from 'expo-router';
import { StyleScreen } from '@/features/account/StyleScreen';

export default function StyleRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <StyleScreen />
    </>
  );
}
