import { PlaceholderScreen } from '@/components/placeholder-screen';

export default function TodayScreen() {
  return (
    <PlaceholderScreen
      number={4}
      title="Hoy"
      story="US-04"
      links={[
        { label: '¿Qué me pongo?', href: '/what-to-wear' },
        { label: 'Añadir prenda', href: '/garments/new' },
      ]}
    />
  );
}
