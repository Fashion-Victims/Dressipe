import { PlaceholderScreen } from '@/components/placeholder-screen';
import { useLocalSearchParams } from 'expo-router';

export default function OutfitDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <PlaceholderScreen
      number={11}
      title="Detalle de outfit"
      story="US-11"
      links={id ? [{ label: 'Probar', href: { pathname: '/tryon/[id]', params: { id } } }] : []}
    />
  );
}
