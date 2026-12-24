import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import {
  SuggestionsLoadError,
  SuggestionsLoading,
  SuggestionsScreenView,
} from '@/features/outfits/SuggestionsScreen';
import { useSuggestionsScreen } from '@/features/outfits/useSuggestionsScreen';
import { createSuggestionsDeps } from '@/integration/outfitsRuntime';

export default function SuggestionsScreen() {
  const params = useLocalSearchParams<{ occasion?: string; mood?: string }>();
  // En live: propuestas con las prendas reales de la usuaria, nunca con las de ejemplo.
  const deps = useMemo(() => createSuggestionsDeps(), []);
  const state = useSuggestionsScreen(deps, params);
  if (state.status === 'loading') return <SuggestionsLoading looks={state.looks} />;
  if (state.status === 'error') {
    return <SuggestionsLoadError message={state.message} onRetry={state.retry} />;
  }
  return <SuggestionsScreenView state={state} />;
}
