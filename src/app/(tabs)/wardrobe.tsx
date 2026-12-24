import { WardrobeScreen } from '@/features/wardrobe/WardrobeScreen';
import { TabProfileAvatar } from '@/integration/TabProfileAvatar';

export default function WardrobeRoute() {
  return <WardrobeScreen headerAside={<TabProfileAvatar />} />;
}
