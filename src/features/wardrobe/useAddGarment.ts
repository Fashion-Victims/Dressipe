import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { toFailure } from '../../contracts/wardrobe/index.ts';
import type { CreateGarmentInput, GarmentImageInput } from '../../contracts/wardrobe/index.ts';
import { createId } from './id.ts';
import { prepareGarmentImage } from './imageProcessing.ts';
import { initialIntakeState, intakeReducer, isProcessing } from './intakeMachine.ts';
import { pickGarmentImage, type ImageSource } from './picker.ts';
import { getWardrobeRuntime } from './runtime.ts';

const DEFAULT_CATEGORY = 'top' as const;

export function useAddGarment() {
  const [state, dispatch] = useReducer(intakeReducer, initialIntakeState);
  const [picking, setPicking] = useState(false);
  const picked = useRef<GarmentImageInput | null>(null);
  const navigated = useRef(false);
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const router = useRouter();

  const clearAutoTimer = useCallback(() => {
    if (autoTimer.current) {
      clearTimeout(autoTimer.current);
      autoTimer.current = null;
    }
  }, []);

  const process = useCallback(
    async (requestId: string, previewUri: string) => {
      const input = picked.current;
      if (!input) return;
      navigated.current = false;
      clearAutoTimer();
      dispatch({ type: 'start', previewUri, requestId });
      try {
        const runtime = getWardrobeRuntime();
        const prepared = await prepareGarmentImage(input);
        dispatch({ type: 'uploading' });
        const asset = await runtime.wardrobe.uploadGarmentImage({
          id: requestId,
          uri: prepared.uri,
          mimeType: prepared.mimeType,
          size: prepared.size,
          base64: prepared.base64,
        });
        dispatch({ type: 'saving' });
        const draft: CreateGarmentInput = {
          id: requestId,
          userId: runtime.userId,
          asset,
          category: DEFAULT_CATEGORY,
          status: 'pending',
        };
        const garment = await runtime.wardrobe.createGarment(draft);
        dispatch({ type: 'analyzing', garmentId: garment.id });
      } catch (error) {
        dispatch({ type: 'fail', error: toFailure(error) });
      }
    },
    [clearAutoTimer],
  );

  const select = useCallback(
    async (source: ImageSource) => {
      setPicking(true);
      try {
        const asset = await pickGarmentImage(source);
        if (!asset) return;
        picked.current = asset;
        await process(createId(), asset.uri);
      } catch (error) {
        dispatch({ type: 'fail', error: toFailure(error) });
      } finally {
        setPicking(false);
      }
    },
    [process],
  );

  const retry = useCallback(async () => {
    if (!picked.current || !state.requestId) return;
    await process(state.requestId, state.previewUri ?? picked.current.uri);
  }, [process, state.requestId, state.previewUri]);

  const reset = useCallback(() => {
    picked.current = null;
    navigated.current = false;
    clearAutoTimer();
    dispatch({ type: 'reset' });
  }, [clearAutoTimer]);

  const goToTags = useCallback(() => {
    if (!state.garmentId || navigated.current) return;
    navigated.current = true;
    clearAutoTimer();
    router.push({ pathname: '/garments/[id]/tags', params: { id: state.garmentId } });
  }, [router, state.garmentId, clearAutoTimer]);

  useEffect(() => {
    if (state.status !== 'analyzing' || !state.garmentId) return;
    autoTimer.current = setTimeout(() => goToTags(), 1800);
    return () => clearAutoTimer();
  }, [state.status, state.garmentId, goToTags, clearAutoTimer]);

  const cancel = useCallback(() => {
    reset();
    if (router.canGoBack()) router.back();
    else router.replace('/wardrobe');
  }, [reset, router]);

  return {
    ...state,
    picking,
    busy: isProcessing(state.status),
    select,
    retry,
    reset,
    cancel,
    goToTags,
  };
}
