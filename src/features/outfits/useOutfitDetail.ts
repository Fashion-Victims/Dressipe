import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DomainError } from '../../contracts/outfits/index.ts';
import type {
  GarmentRef,
  MarkedWear,
  MarkOutfitWornRequest,
  OutfitRef,
  ReplaceGarmentRequest,
  SaveLookRequest,
  TryonRequest,
} from '../../contracts/outfits/index.ts';
import type {
  SaveLookRequestPort,
  TryonRequestPort,
} from '../../contracts/outfits/ports.ts';
import { fixtureCities, fixtureGarments } from './fixtures.ts';
import { resolveGarmentImages } from './garmentImages.ts';
import { createFakeSaveLookRequests, createFakeTryonRequests } from './doubles.ts';
import { requestTryonForOutfit, saveOutfitAsLook } from './handoff.ts';
import { createFixtureOutfits } from './mock.ts';
import {
  buildMarkWornRequest,
  buildOutfitDetailView,
  createWearKey,
  createWearKeyStore,
  describeWear,
  ownGarments,
  planSaveLook,
  planTryon,
  validateReplacement,
  type OutfitDetailView,
  type SaveLookTarget,
  type TryonTarget,
  type WearKeyStore,
} from './outfitDetailModel.ts';
import { createFixtureWeather } from '../../lib/weather/mock.ts';

export type OutfitsMode = 'fixture' | 'live';

export type OutfitDetailDeps = {
  mode: OutfitsMode;
  getOutfit: (id: string) => Promise<OutfitRef>;
  listGarments: () => Promise<GarmentRef[]>;
  replaceGarment: (request: ReplaceGarmentRequest) => Promise<OutfitRef>;
  markOutfitWorn: (request: MarkOutfitWornRequest) => Promise<MarkedWear>;
  /** Receptor local de A para TryonRequest; en vivo apunta al puerto público de A. */
  tryonPort: TryonRequestPort;
  /** Receptor local de D para SaveLookRequest; en vivo apunta al puerto público de D. */
  saveLookPort: SaveLookRequestPort;
  /** URL mostrable de una prenda cuya imagen es una ruta de Storage (B la firma). */
  resolveGarmentImage?: (garment: GarmentRef) => Promise<string | undefined>;
  now?: () => number;
  newWearKey?: (outfitId: string) => string;
};

export type OutfitDetailData = {
  outfit: OutfitRef;
  /** Catálogo propio (incluye archivadas para poder mostrarlas en el detalle). */
  garments: GarmentRef[];
  /** URLs mostrables (firmadas en live) de las prendas del outfit; vacías en fixture. */
  garmentImages: Record<string, string>;
  view: OutfitDetailView;
};

export type ChangeGarmentResult =
  | { ok: true; outfit: OutfitRef; view: OutfitDetailView }
  | { ok: false; message: string };

export type WearResult =
  | {
      ok: true;
      outfit: OutfitRef;
      view: OutfitDetailView;
      marked: MarkedWear;
      replayed: boolean;
      message: string;
    }
  | { ok: false; message: string };

export type TryonActionResult =
  | { ok: true; href: TryonTarget; request: TryonRequest }
  | { ok: false; message: string };

export type SaveLookActionResult =
  | { ok: true; href: SaveLookTarget; request: SaveLookRequest }
  | { ok: false; message: string };

export type OutfitDetailState =
  | { status: 'loading'; mode: OutfitsMode }
  | { status: 'error'; message: string; retry: () => void; mode: OutfitsMode }
  | {
      status: 'ready';
      mode: OutfitsMode;
      outfit: OutfitRef;
      garments: GarmentRef[];
      garmentImages: Record<string, string>;
      view: OutfitDetailView;
      retry: () => void;
      changeGarment: (fromGarmentId: string, toGarmentId: string) => Promise<ChangeGarmentResult>;
      markWorn: () => Promise<WearResult>;
      probar: () => Promise<TryonActionResult>;
      guardar: () => Promise<SaveLookActionResult>;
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
  const tryonPort = createFakeTryonRequests();
  const saveLookPort = createFakeSaveLookRequests();
  return {
    mode: 'fixture',
    getOutfit: (id) => outfits.getOutfit(id),
    async listGarments() {
      return fixtureGarments.map((garment) => structuredClone(garment));
    },
    replaceGarment: (request) => outfits.replaceGarment(request),
    markOutfitWorn: (request) => outfits.markOutfitWorn(request),
    tryonPort,
    saveLookPort,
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
  // En live las rutas de Storage se firman aquí (puerto opcional); en fixture no hay firmado.
  const garmentImages = await resolveGarmentImages(deps.resolveGarmentImage, garments);
  return { outfit, garments, garmentImages, view: buildOutfitDetailView(outfit, garments) };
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

/**
 * Registra «Me lo he puesto» con la clave de idempotencia pendiente del outfit. Si el puerto
 * falla, la clave no se descarta: el siguiente intento reutiliza la misma y el servidor puede
 * responder `replayed` sin duplicar el evento ni el contador.
 */
export async function registerOutfitWear(
  deps: Pick<OutfitDetailDeps, 'markOutfitWorn'>,
  data: OutfitDetailData,
  keys: WearKeyStore,
): Promise<WearResult> {
  const outfitId = data.outfit.id;
  const idempotencyKey = keys.keyFor(outfitId);
  try {
    const request = buildMarkWornRequest(outfitId, idempotencyKey);
    const marked = await deps.markOutfitWorn(request);
    keys.settle(outfitId, idempotencyKey);
    return {
      ok: true,
      outfit: marked.outfit,
      view: buildOutfitDetailView(marked.outfit, data.garments),
      marked,
      replayed: marked.replayed,
      message: describeWear(marked),
    };
  } catch (error) {
    return { ok: false, message: toDetailMessage(error) };
  }
}

/** C → A: entrega TryonRequest al receptor y devuelve la ruta /tryon/[id] con el outfit. */
export async function requestOutfitTryon(
  deps: Pick<OutfitDetailDeps, 'tryonPort'>,
  outfit: OutfitRef,
): Promise<TryonActionResult> {
  const plan = planTryon(outfit);
  if (!plan.ok) return plan;
  try {
    await requestTryonForOutfit(outfit, deps.tryonPort);
    return { ok: true, href: plan.href, request: plan.request };
  } catch (error) {
    return { ok: false, message: toDetailMessage(error) };
  }
}

/**
 * C → D: construye el SaveLookRequest v1.1, lo entrega al receptor y devuelve la ruta
 * /lookbook/save con el contrato serializado en `request` para el receptor de la pantalla.
 */
export async function prepareOutfitLook(
  deps: Pick<OutfitDetailDeps, 'saveLookPort'>,
  outfit: OutfitRef,
  garments: GarmentRef[],
): Promise<SaveLookActionResult> {
  const plan = planSaveLook(outfit, garments);
  if (!plan.ok) return plan;
  try {
    await saveOutfitAsLook(
      outfit,
      plan.request.imagePaths,
      deps.saveLookPort,
      plan.request.suggestedName,
    );
    return { ok: true, href: plan.href, request: plan.request };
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
  const wearKeys = useMemo(
    () =>
      createWearKeyStore((outfitId) =>
        resolved.newWearKey
          ? resolved.newWearKey(outfitId)
          : createWearKey(outfitId, (resolved.now ?? Date.now)()),
      ),
    [resolved],
  );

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

  const markWorn = useCallback(async (): Promise<WearResult> => {
    const entry = loadedRef.current;
    if (!entry || entry.status !== 'ready') {
      return { ok: false, message: 'El outfit todavía no está cargado.' };
    }
    const result = await registerOutfitWear(resolved, entry.data, wearKeys);
    if (result.ok) {
      const latest = loadedRef.current;
      if (latest && latest.status === 'ready' && latest.data.outfit.id === result.outfit.id) {
        const next: LoadedState = {
          version: latest.version,
          status: 'ready',
          data: { ...latest.data, outfit: result.outfit, view: result.view },
        };
        loadedRef.current = next;
        setLoaded(next);
      }
    }
    return result;
  }, [resolved, wearKeys]);

  const probar = useCallback(async (): Promise<TryonActionResult> => {
    const entry = loadedRef.current;
    if (!entry || entry.status !== 'ready') {
      return { ok: false, message: 'El outfit todavía no está cargado.' };
    }
    return requestOutfitTryon(resolved, entry.data.outfit);
  }, [resolved]);

  const guardar = useCallback(async (): Promise<SaveLookActionResult> => {
    const entry = loadedRef.current;
    if (!entry || entry.status !== 'ready') {
      return { ok: false, message: 'El outfit todavía no está cargado.' };
    }
    return prepareOutfitLook(resolved, entry.data.outfit, entry.data.garments);
  }, [resolved]);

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
    garmentImages: loaded.data.garmentImages,
    view: loaded.data.view,
    retry,
    changeGarment,
    markWorn,
    probar,
    guardar,
  };
}
