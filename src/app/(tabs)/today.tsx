import { useMemo } from 'react';
import { TodayScreenView, TodayError, TodayLoading } from '@/features/outfits/TodayScreen';
import { useTodayScreen } from '@/features/outfits/useTodayScreen';
import { createTodayDeps } from '@/integration/todayRuntime';

export default function TodayScreen() {
  // Saludo, ciudad, outfits y prendas salen de la sesión y el perfil reales.
  const deps = useMemo(() => createTodayDeps(), []);
  const state = useTodayScreen(deps);
  if (state.status === 'loading') return <TodayLoading />;
  if (state.status === 'error') return <TodayError message={state.message} onRetry={state.retry} />;
  return <TodayScreenView data={state.data} mode={state.mode} />;
}
