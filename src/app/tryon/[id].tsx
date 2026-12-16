import { Stack } from 'expo-router';
import { TryonScreen } from '@/features/tryon/TryonScreen';

export default function TryOnRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <TryonScreen />
    </>
  );
}
