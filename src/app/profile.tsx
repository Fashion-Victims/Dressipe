import { PlaceholderScreen } from '@/components/placeholder-screen';

export default function ProfileScreen() {
  return (
    <PlaceholderScreen
      number={16}
      title="Perfil y privacidad"
      story="US-16"
      links={[{ label: 'Cerrar sesión', href: '/welcome' }]}
    />
  );
}
