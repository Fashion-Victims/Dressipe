import { Stack } from 'expo-router';
import LookDetailScreen from '../../features/lookbook/LookDetailScreen';

export default function LookDetailRoute() {
  return <><Stack.Screen options={{ title: 'Tu look' }} /><LookDetailScreen /></>;
}
