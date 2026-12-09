import { PlaceholderScreen } from '@/components/placeholder-screen';

export default function WelcomeScreen() {
  return (
    <PlaceholderScreen
      number={1}
      title="Bienvenida y login"
      story="US-01"
      links={[
        { label: 'Crear cuenta', href: '/onboarding/style' },
        { label: 'Entrar con cuenta demo', href: '/today' },
      ]}
    />
  );
}
