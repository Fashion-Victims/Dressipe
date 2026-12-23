import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import {
  OutfitDetailLoadError,
  OutfitDetailLoading,
  OutfitDetailView,
} from '@/features/outfits/OutfitDetailScreen';
import { useOutfitDetail } from '@/features/outfits/useOutfitDetail';
import { createOutfitDetailDeps } from '@/integration/outfitsRuntime';

export default function OutfitDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // En live: el outfit guardado y las prendas reales de la usuaria.
  const deps = useMemo(() => createOutfitDetailDeps(), []);
  const state = useOutfitDetail(id, deps);
  if (state.status === 'loading') return <OutfitDetailLoading />;
  if (state.status === 'error') {
    return <OutfitDetailLoadError message={state.message} onRetry={state.retry} />;
  }
  return <OutfitDetailView state={state} />;
}
