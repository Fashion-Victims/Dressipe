import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { errorMessage, parseGarmentTags, toFailure } from '../../contracts/wardrobe/index.ts';
import type { GarmentRef, GarmentTags } from '../../contracts/wardrobe/index.ts';
import { toggleInList } from './filter.ts';
import { getWardrobeRuntime } from './runtime.ts';
import {
  emptyTags,
  initialTaggingState,
  tagsFromGarment,
  taggingReducer,
} from './taggingMachine.ts';

type TagListKey = 'colors' | 'seasons' | 'styleTags';

export function useGarmentTags(id: string) {
  const [garment, setGarment] = useState<GarmentRef | undefined>();
  const [state, dispatch] = useReducer(taggingReducer, initialTaggingState(emptyTags()));
  const [validation, setValidation] = useState<string | undefined>();
  const garmentRef = useRef<GarmentRef | undefined>(undefined);
  const router = useRouter();

  const analyze = useCallback(async () => {
    try {
      const runtime = getWardrobeRuntime();
      let loaded = garmentRef.current;
      try {
        loaded = await runtime.wardrobe.getGarment(id);
        garmentRef.current = loaded;
        setGarment(loaded);
      } catch {
        loaded = garmentRef.current;
      }
      try {
        const tags = await runtime.wardrobe.tagGarment(id);
        dispatch({ type: 'aiLoaded', tags });
      } catch (error) {
        const failure = toFailure(error);
        dispatch({
          type: 'fallback',
          tags: loaded ? tagsFromGarment(loaded) : emptyTags(),
          message: failure.message,
          code: failure.code,
        });
      }
    } catch (error) {
      const failure = toFailure(error);
      dispatch({
        type: 'fallback',
        tags: garmentRef.current ? tagsFromGarment(garmentRef.current) : emptyTags(),
        message: failure.message,
        code: failure.code,
      });
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void analyze();
    });
    return () => {
      active = false;
    };
  }, [analyze]);

  const update = useCallback(
    (patch: Partial<GarmentTags>) => {
      dispatch({ type: 'edit', tags: { ...state.tags, ...patch } });
    },
    [state.tags],
  );

  const toggle = useCallback(
    (key: TagListKey, value: string) => {
      dispatch({
        type: 'edit',
        tags: { ...state.tags, [key]: toggleInList(state.tags[key], value) },
      });
    },
    [state.tags],
  );

  const canSave = useMemo(() => {
    try {
      parseGarmentTags(state.tags);
      return true;
    } catch {
      return false;
    }
  }, [state.tags]);

  const save = useCallback(async () => {
    setValidation(undefined);
    let tags: GarmentTags;
    try {
      tags = parseGarmentTags(state.tags);
    } catch (error) {
      setValidation(errorMessage(error));
      return;
    }
    dispatch({ type: 'saving' });
    try {
      const runtime = getWardrobeRuntime();
      const saved = await runtime.wardrobe.updateGarmentTags({
        id,
        userId: runtime.userId,
        tags,
      });
      dispatch({ type: 'saved', garment: saved });
    } catch (error) {
      dispatch({ type: 'saveFail', error: toFailure(error) });
    }
  }, [id, state.tags]);

  const retryAi = useCallback(() => {
    dispatch({ type: 'reload' });
    void analyze();
  }, [analyze]);

  const goToCloset = useCallback(() => {
    router.replace('/wardrobe');
  }, [router]);

  return {
    ...state,
    garment,
    validation,
    canSave,
    update,
    toggleColor: (value: string) => toggle('colors', value),
    toggleSeason: (value: string) => toggle('seasons', value),
    toggleStyle: (value: string) => toggle('styleTags', value),
    setCategory: (category: GarmentTags['category']) => update({ category }),
    setTryonable: (tryonable: boolean) => update({ tryonable }),
    save,
    retryAi,
    goToCloset,
  };
}
