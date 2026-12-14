import { Stack } from 'expo-router';
import { ProfileScreen } from '@/features/account/ProfileScreen';

export default function ProfileRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ProfileScreen />
    </>
  );
}
