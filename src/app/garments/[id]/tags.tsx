import { useLocalSearchParams } from 'expo-router';
import { GarmentTagsScreen } from '@/features/wardrobe/GarmentTagsScreen';

export default function GarmentTagsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GarmentTagsScreen id={typeof id === 'string' ? id : ''} />;
}
