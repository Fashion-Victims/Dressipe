import { PlaceholderScreen } from '@/components/placeholder-screen';

export default function SuggestionsScreen() {
  return (
    <PlaceholderScreen
      number={10}
      title="3 propuestas"
      story="US-10"
      links={[
        { label: 'Ver outfit demo', href: { pathname: '/outfits/[id]', params: { id: 'demo' } } },
      ]}
    />
  );
}
