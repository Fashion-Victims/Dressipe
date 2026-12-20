import { useLocalSearchParams } from 'expo-router';
import {
  SuggestionsLoadError,
  SuggestionsLoading,
  SuggestionsScreenView,
} from '@/features/outfits/SuggestionsScreen';
import { useSuggestionsScreen } from '@/features/outfits/useSuggestionsScreen';

export default function SuggestionsScreen() {
  const params = useLocalSearchParams<{ occasion?: string; mood?: string }>();
  const state = useSuggestionsScreen(undefined, params);
  if (state.status === 'loading') return <SuggestionsLoading />;
  if (state.status === 'error') {
    return <SuggestionsLoadError message={state.message} onRetry={state.retry} />;
  }
  return <SuggestionsScreenView state={state} />;
}
