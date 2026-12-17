import { useLocalSearchParams } from 'expo-router';
import {
  OutfitDetailLoadError,
  OutfitDetailLoading,
  OutfitDetailView,
} from '@/features/outfits/OutfitDetailScreen';
import { useOutfitDetail } from '@/features/outfits/useOutfitDetail';

export default function OutfitDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const state = useOutfitDetail(id);
  if (state.status === 'loading') return <OutfitDetailLoading />;
  if (state.status === 'error') {
    return <OutfitDetailLoadError message={state.message} onRetry={state.retry} />;
  }
  return <OutfitDetailView state={state} />;
}
