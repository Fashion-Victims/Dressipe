import { PlaceholderScreen } from '@/components/placeholder-screen';

export default function OutfitDetailScreen() {
  return (
    <PlaceholderScreen
      number={11}
      title="Detalle de outfit"
      story="US-11"
      links={[{ label: 'Probar', href: { pathname: '/tryon/[id]', params: { id: 'demo' } } }]}
    />
  );
}
