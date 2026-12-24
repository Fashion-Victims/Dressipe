import { WhatToWearScreenView, WhatToWearError, WhatToWearLoading } from '@/features/outfits/WhatToWearScreen';
import { useMemo } from 'react';
import { useWhatToWearScreen } from '@/features/outfits/useWhatToWear';
import { createWhatToWearDeps } from '@/integration/outfitsRuntime';
import { TabProfileAvatar } from '@/integration/TabProfileAvatar';

export default function WhatToWearScreen() {
  // En live: perfil, prendas y tiempo reales de la usuaria; en fixture, datos de ejemplo.
  const deps = useMemo(() => createWhatToWearDeps(), []);
  const state = useWhatToWearScreen(deps);
  if (state.status === 'loading') return <WhatToWearLoading />;
  if (state.status === 'error') return <WhatToWearError message={state.message} onRetry={state.retry} />;
  return (
    <WhatToWearScreenView data={state.data} mode={state.mode} headerAside={<TabProfileAvatar />} />
  );
}
