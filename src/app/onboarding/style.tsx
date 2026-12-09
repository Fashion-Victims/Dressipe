import { PlaceholderScreen } from '@/components/placeholder-screen';

export default function StyleScreen() {
  return (
    <PlaceholderScreen
      number={2}
      title="Tu estilo y ciudad"
      story="US-02"
      links={[{ label: 'Continuar', href: '/onboarding/body-photo' }]}
    />
  );
}
