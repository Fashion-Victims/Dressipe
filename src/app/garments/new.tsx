import { PlaceholderScreen } from '@/components/placeholder-screen';

export default function NewGarmentScreen() {
  return (
    <PlaceholderScreen
      number={6}
      title="Añadir prenda"
      story="US-06"
      links={[
        {
          label: 'Analizar con IA',
          href: { pathname: '/garments/[id]/tags', params: { id: 'demo' } },
        },
      ]}
    />
  );
}
