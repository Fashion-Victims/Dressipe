import { Stack } from 'expo-router';
import { SaveLookSheet } from '../../features/lookbook/SaveLookSheet';

export default function SaveLookRoute() {
  return <><Stack.Screen options={{ title: 'Guardar look' }} /><SaveLookSheet /></>;
}
