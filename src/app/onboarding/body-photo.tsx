import { Stack } from 'expo-router';
import { BodyPhotoScreen } from '@/features/account/BodyPhotoScreen';

export default function BodyPhotoRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <BodyPhotoScreen />
    </>
  );
}
