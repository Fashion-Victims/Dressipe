import { PlaceholderScreen } from '@/components/placeholder-screen';

export default function WardrobeScreen() {
  return (
    <PlaceholderScreen
      number={5}
      title="Mi armario"
      story="US-05"
      links={[
        { label: 'Añadir prenda', href: '/garments/new' },
        { label: 'Ver prenda demo', href: { pathname: '/garments/[id]', params: { id: 'demo' } } },
      ]}
    />
  );
}
