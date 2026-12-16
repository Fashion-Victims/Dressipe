import { TodayScreenView, TodayError, TodayLoading } from '@/features/outfits/TodayScreen';
import { useTodayScreen } from '@/features/outfits/useTodayScreen';

export default function TodayScreen() {
  const state = useTodayScreen();
  if (state.status === 'loading') return <TodayLoading />;
  if (state.status === 'error') return <TodayError message={state.message} onRetry={state.retry} />;
  return <TodayScreenView data={state.data} mode={state.mode} />;
}
