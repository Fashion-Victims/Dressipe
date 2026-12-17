import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DomainError } from '../../contracts/outfits/index.ts';
import type {
  GarmentRef,
  OutfitRef,
  ReplaceGarmentRequest,
} from '../../contracts/outfits/index.ts';
import { fixtureCities, fixtureGarments } from './fixtures.ts';
import { createFixtureOutfits } from './mock.ts';
import {
  buildOutfitDetailView,
  ownGarments,
  validateReplacement,
  type OutfitDetailView,
} from './outfitDetailModel.ts';
import { createFixtureWeather } from '../../lib/weather/mock.ts';

export type OutfitsMode = 'fixture' | 'live';

export type OutfitDetailDeps = {
  mode: OutfitsMode;
  getOutfit: (id: string) => Promise<OutfitRef>;
  listGarments: () => Promise<GarmentRef[]>;
  replaceGarment: (request: ReplaceGarmentRequest) => Promise<OutfitRef>;
};

export type OutfitDetailData = {
  outfit: OutfitRef;
  /** Catálogo propio (incluye archivadas para poder mostrarlas en el detalle). */
  garments: GarmentRef[];
  view: OutfitDetailView;
};

export type ChangeGarmentResult =
  | { ok: true; outfit: OutfitRef; view: OutfitDetailView }
  | { ok: false; message: string };

export type OutfitDetailState =
  | { status: 'loading'; mode: OutfitsMode }
  | { status: 'error'; message: string; retry: () => void; mode: OutfitsMode }
  | {
      status: 'ready';
      mode: OutfitsMode;
      outfit: OutfitRef;
      garments: GarmentRef[];
      view: OutfitDetailView;
      retry: () => void;
      changeGarment: (fromGarmentId: string, toGarmentId: string) => Promise<ChangeGarmentResult>;
    };

export function toDetailMessage(error: unknown): string {
  if (error instanceof DomainError) return error.message;
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof (error as { message: unknown }).message === 'string'
  ) {
    return (error as { message: string }).message;
  }
  return 'No se ha podido completar la acción. Inténtalo de nuevo.';
}

export function createFixtureOutfitDetailDeps(
  overrides: Partial<OutfitDetailDeps> = {},
): OutfitDetailDeps {
  const outfits = createFixtureOutfits({
    garments: fixtureGarments,
    weather: createFixtureWeather(),
    city: fixtureCities[0],
  });
  return {
    mode: 'fixture',
    getOutfit: (id) => outfits.getOutfit(id),
    async listGarments() {
      return fixtureGarments.map((garment) => structuredClone(garment));
    },
    replaceGarment: (request) => outfits.replaceGarment(request),
    ...overrides,
  };
}

export async function loadOutfitDetailData(
  deps: OutfitDetailDeps,
  outfitId: string,
): Promise<OutfitDetailData> {
  const id = typeof outfitId === 'string' ? outfitId.trim() : '';
  if (!id) {
    throw new DomainError('INVALID_INPUT', 'Falta el identificador del outfit.');
  }
  const [outfit, catalog] = await Promise.all([deps.getOutfit(id), deps.listGarments()]);
  const garments = ownGarments(catalog, outfit.userId);
  return { outfit, garments, view: buildOutfitDetailView(outfit, garments) };
}

/**
 * Cambia una prenda del outfit por otra de su categoría. Valida la elección antes de
 * llamar al puerto y devuelve el outfit actualizado para refrescar la vista.
 */
export async function changeOutfitGarment(
  deps: OutfitDetailDeps,
  data: OutfitDetailData,
  fromGarmentId: string,
  toGarmentId: string,
): Promise<ChangeGarmentResult> {
  try {
    const request = validateReplacement(data.outfit, data.garments, {
      outfitId: data.outfit.id,
      fromGarmentId,
      toGarmentId,
    });
    const outfit = await deps.replaceGarment(request);
    return { ok: true, outfit, view: buildOutfitDetailView(outfit, data.garments) };
  } catch (error) {
    return { ok: false, message: toDetailMessage(error) };
  }
}

type LoadedState =
  | { version: number; status: 'ready'; data: OutfitDetailData }
  | { version: number; status: 'error'; message: string };

export function useOutfitDetail(
  outfitId: string | undefined,
  deps?: OutfitDetailDeps,
): OutfitDetailState {
  const resolved = useMemo(() => deps ?? createFixtureOutfitDetailDeps(), [deps]);
  const id = Array.isArray(outfitId) ? (outfitId[0] ?? '') : (outfitId ?? '');
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<LoadedState | null>(null);
  const loadedRef = useRef<LoadedState | null>(null);
  const requestRef = useRef(0);

  const retry = useCallback(() => {
    setVersion((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const requestId = ++requestRef.current;
    void loadOutfitDetailData(resolved, id)
      .then((data) => {
        if (!active || requestRef.current !== requestId) return;
        const entry: LoadedState = { version, status: 'ready', data };
        loadedRef.current = entry;
        setLoaded(entry);
      })
      .catch((error) => {
        if (!active || requestRef.current !== requestId) return;
        const entry: LoadedState = {
          version,
          status: 'error',
          message: toDetailMessage(error),
        };
        loadedRef.current = entry;
        setLoaded(entry);
      });
    return () => {
      active = false;
    };
  }, [resolved, id, version]);

  const changeGarment = useCallback(
    async (fromGarmentId: string, toGarmentId: string): Promise<ChangeGarmentResult> => {
      const entry = loadedRef.current;
      if (!entry || entry.status !== 'ready') {
        return { ok: false, message: 'El outfit todavía no está cargado.' };
      }
      const result = await changeOutfitGarment(
        resolved,
        entry.data,
        fromGarmentId,
        toGarmentId,
      );
      if (result.ok) {
        const next: LoadedState = {
          version: entry.version,
          status: 'ready',
          data: { ...entry.data, outfit: result.outfit, view: result.view },
        };
        loadedRef.current = next;
        setLoaded(next);
      }
      return result;
    },
    [resolved],
  );

  if (!loaded || loaded.version !== version) {
    return { status: 'loading', mode: resolved.mode };
  }
  if (loaded.status === 'error') {
    return { status: 'error', message: loaded.message, retry, mode: resolved.mode };
  }
  return {
    status: 'ready',
    mode: resolved.mode,
    outfit: loaded.data.outfit,
    garments: loaded.data.garments,
    view: loaded.data.view,
    retry,
    changeGarment,
  };
}
