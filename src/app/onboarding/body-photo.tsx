import { PlaceholderScreen } from '@/components/placeholder-screen';

export default function BodyPhotoScreen() {
  return (
    <PlaceholderScreen
      number={3}
      title="Foto de cuerpo y consentimiento"
      story="US-03"
      links={[{ label: 'Terminar', href: '/today' }]}
    />
  );
}
