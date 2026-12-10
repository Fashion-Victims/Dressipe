import { useLocalSearchParams } from 'expo-router';
import { GarmentDetailScreen } from '@/features/wardrobe/GarmentDetailScreen';

export default function GarmentDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GarmentDetailScreen id={typeof id === 'string' ? id : ''} />;
}
