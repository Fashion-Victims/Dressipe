import { WhatToWearScreenView, WhatToWearError, WhatToWearLoading } from '@/features/outfits/WhatToWearScreen';
import { useWhatToWearScreen } from '@/features/outfits/useWhatToWear';

export default function WhatToWearScreen() {
  const state = useWhatToWearScreen();
  if (state.status === 'loading') return <WhatToWearLoading />;
  if (state.status === 'error') return <WhatToWearError message={state.message} onRetry={state.retry} />;
  return <WhatToWearScreenView data={state.data} mode={state.mode} />;
}
