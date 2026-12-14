import { PlaceholderScreen } from '@/components/placeholder-screen';

export default function WhatToWearScreen() {
  return (
    <PlaceholderScreen
      number={9}
      title="¿Qué me pongo?"
      story="US-09"
      links={[{ label: 'Ver propuestas', href: '/outfits/suggestions' }]}
    />
  );
}
