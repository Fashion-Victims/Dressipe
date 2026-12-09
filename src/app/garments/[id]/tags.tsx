import { PlaceholderScreen } from '@/components/placeholder-screen';

export default function GarmentTagsScreen() {
  return (
    <PlaceholderScreen
      number={7}
      title="Etiquetas IA"
      story="US-07"
      links={[
        { label: 'Guardar prenda', href: { pathname: '/garments/[id]', params: { id: 'demo' } } },
      ]}
    />
  );
}
