import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { errorMessage, toFailure } from '../../contracts/wardrobe/index.ts';
import type { Failure, GarmentRef, GarmentUsage } from '../../contracts/wardrobe/index.ts';
import { getWardrobeRuntime } from './runtime.ts';

type DetailState =
  | { status: 'loading' }
  | { status: 'error'; error: Failure }
  | { status: 'ready'; garment: GarmentRef; usage: GarmentUsage };

type ActionState = { busy?: 'archive' | 'delete'; error?: string };

export function useGarmentDetail(id: string) {
  const [state, setState] = useState<DetailState>({ status: 'loading' });
  const [action, setAction] = useState<ActionState>({});
  const router = useRouter();

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const runtime = getWardrobeRuntime();
      const [garment, usage] = await Promise.all([
        runtime.wardrobe.getGarment(id),
        runtime.wardrobe.getGarmentUsage(id),
      ]);
      setState({ status: 'ready', garment, usage });
    } catch (error) {
      setState({ status: 'error', error: toFailure(error) });
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  const archive = useCallback(async () => {
    setAction({ busy: 'archive' });
    try {
      const runtime = getWardrobeRuntime();
      const garment = await runtime.wardrobe.archiveGarment(id);
      setState((current) =>
        current.status === 'ready' ? { ...current, garment } : current,
      );
      setAction({});
    } catch (error) {
      setAction({ error: errorMessage(error) });
    }
  }, [id]);

  const remove = useCallback(async () => {
    setAction({ busy: 'delete' });
    try {
      const runtime = getWardrobeRuntime();
      await runtime.wardrobe.deleteGarment(id);
      router.replace('/wardrobe');
    } catch (error) {
      setAction({ error: errorMessage(error) });
    }
  }, [id, router]);

  return { ...state, action, retry: load, archive, remove };
}
