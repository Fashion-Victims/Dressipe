import { PlaceholderScreen } from '@/components/placeholder-screen';

export default function InspirationScreen() {
  return (
    <PlaceholderScreen
      number={13}
      title="Inspiración"
      story="US-13"
      links={[
        {
          label: 'Ver tu versión demo',
          href: { pathname: '/your-version/[id]', params: { id: 'demo' } },
        },
      ]}
    />
  );
}
