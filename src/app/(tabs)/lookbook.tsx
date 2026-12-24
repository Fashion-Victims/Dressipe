import LookbookScreen from '../../features/lookbook/LookbookScreen';
import { TabProfileAvatar } from '../../integration/TabProfileAvatar';

export default function LookbookRoute() {
  return <LookbookScreen headerAside={<TabProfileAvatar />} />;
}
