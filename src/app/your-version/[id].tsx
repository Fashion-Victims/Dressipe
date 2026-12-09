import { PlaceholderScreen } from '@/components/placeholder-screen';

export default function YourVersionScreen() {
  return (
    <PlaceholderScreen
      number={14}
      title="Tu versión"
      story="US-14"
      links={[{ label: 'Probar', href: { pathname: '/tryon/[id]', params: { id: 'demo' } } }]}
    />
  );
}
