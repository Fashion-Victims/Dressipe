import { Stack } from 'expo-router';
import YourVersionScreen from '../../features/inspiration/YourVersionScreen';

export default function YourVersionRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <YourVersionScreen />
    </>
  );
}
