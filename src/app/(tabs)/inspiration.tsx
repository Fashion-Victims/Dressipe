import InspirationScreen from '../../features/inspiration/InspirationScreen';
import { TabProfileAvatar } from '../../integration/TabProfileAvatar';

export default function InspirationRoute() {
  return <InspirationScreen headerAside={<TabProfileAvatar />} />;
}
