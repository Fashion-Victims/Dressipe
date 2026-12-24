import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { TodayScreenView, TodayError, TodayLoading } from '@/features/outfits/TodayScreen';
import { useTodayScreen } from '@/features/outfits/useTodayScreen';
import { createTodayDeps } from '@/integration/todayRuntime';

export default function TodayScreen() {
  // Saludo, ciudad, outfits y prendas salen de la sesión y el perfil reales.
  const deps = useMemo(() => createTodayDeps(), []);
  const state = useTodayScreen(deps);
  // La pestaña sigue montada al cambiar de pantalla: al volver (p. ej. tras registrar un uso
  // o guardar un look) se recargan los datos. El primer foco ya lo cubre la carga inicial.
  // Se guarda en una ref para que el efecto solo dependa del foco, no de cada carga.
  const refresh = useRef<(() => void) | undefined>(undefined);
  const latestRefresh = state.status === 'ready' ? state.refresh : undefined;
  useEffect(() => {
    refresh.current = latestRefresh;
  }, [latestRefresh]);
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      refresh.current?.();
    }, []),
  );
  if (state.status === 'loading') return <TodayLoading />;
  if (state.status === 'error') return <TodayError message={state.message} onRetry={state.retry} />;
  return <TodayScreenView data={state.data} mode={state.mode} />;
}
