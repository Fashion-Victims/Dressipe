/**
 * Try-on screen state (#23/#24): loads the outfit, starts try-ons, polls them every ~2.5 s
 * and exposes the pills. Pure rules live in tryonPills.ts.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isTerminal, toFailure } from '../../contracts/tryon/index.ts';
import type { Failure, TryonGarment, TryonOutfit, TryonRef } from '../../contracts/tryon/index.ts';
import {
  TRYON_POLL_MS,
  buildPills,
  garmentsToTry,
  isCreating,
  pollTimedOut,
  type TryonPill,
} from './tryonPills.ts';
import type { TryonScreenRuntime } from './screenRuntime.ts';

type Loaded = { userId: string; outfit: TryonOutfit; garments: TryonGarment[] };

/** Replaces a try-on by id, or appends it (a retry adds a new one for the same garment). */
export function mergeTryons(list: TryonRef[], incoming: TryonRef[]): TryonRef[] {
  const next = [...list];
  for (const tryon of incoming) {
    const index = next.findIndex((item) => item.id === tryon.id);
    if (index === -1) next.push(tryon);
    else next[index] = tryon;
  }
  return next;
}

export function useTryonSession(outfitId: string, runtime: TryonScreenRuntime) {
  const [loadState, setLoadState] = useState<{ key: string; loaded?: Loaded; error?: Failure }>();
  const [actionError, setActionError] = useState<Failure>();
  const [tryons, setTryons] = useState<TryonRef[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [reloadKey, setReloadKey] = useState(0);
  const startedAt = useRef(new Map<string, number>());
  const autoStarted = useRef(false);

  const current = loadState?.key === outfitId + '#' + reloadKey ? loadState : undefined;
  const loaded = current?.loaded;
  const loadError = current?.error;

  const pills: TryonPill[] = useMemo(
    () => (loaded ? buildPills(loaded.garments, tryons, loaded.userId) : []),
    [loaded, tryons],
  );
  const selected = pills.find((pill) => pill.garmentId === selectedId) ?? pills[0];

  const start = useCallback(
    async (garmentIds: string[]) => {
      if (!loaded || garmentIds.length === 0) return;
      setBusy(true);
      setActionError(undefined);
      try {
        const created = await runtime.tryon.createTryon({
          outfitId: loaded.outfit.id,
          garmentIds,
        });
        const at = Date.now();
        for (const tryon of created) if (!isTerminal(tryon)) startedAt.current.set(tryon.id, at);
        setTryons((list) => mergeTryons(list, created));
        setSelectedId(garmentIds[0]);
      } catch (error) {
        setActionError(toFailure(error));
      } finally {
        setBusy(false);
      }
    },
    [loaded, runtime],
  );

  // Load outfit + garments. Results are keyed so a reload never shows stale data.
  const loadKey = outfitId + '#' + reloadKey;
  useEffect(() => {
    let active = true;
    Promise.all([runtime.userId(), runtime.loadOutfit(outfitId)])
      .then(([userId, data]) => {
        if (active) setLoadState({ key: loadKey, loaded: { userId, ...data } });
      })
      .catch((error) => {
        if (active) setLoadState({ key: loadKey, error: toFailure(error) });
      });
    return () => {
      active = false;
    };
  }, [outfitId, runtime, loadKey]);

  // First visit: try the first garment that can be tried (1 credit; a ready result is reused).
  useEffect(() => {
    if (!loaded || autoStarted.current) return;
    autoStarted.current = true;
    const first = garmentsToTry(buildPills(loaded.garments, [], loaded.userId))[0];
    if (first) queueMicrotask(() => void start([first]));
  }, [loaded, start]);

  // Poll unfinished try-ons; the provider usually needs < 30 s.
  const creating = isCreating(pills);
  useEffect(() => {
    if (!creating) return;
    let active = true;
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 500);
    const poll = setInterval(() => {
      const pending = pills.filter((pill) => pill.state === 'creating' && pill.tryon);
      for (const pill of pending) {
        const tryon = pill.tryon!;
        const since = startedAt.current.get(tryon.id) ?? Date.now();
        if (pollTimedOut(since, Date.now())) {
          setTryons((list) =>
            mergeTryons(list, [{ ...tryon, status: 'error', errorCode: 'TIMEOUT' }]),
          );
          continue;
        }
        runtime.tryon
          .getTryon(tryon.id)
          .then((next) => {
            if (active) setTryons((list) => mergeTryons(list, [next]));
          })
          .catch(() => {
            // A failed poll is retried on the next tick; the timeout above ends it.
          });
      }
    }, TRYON_POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
      clearInterval(poll);
    };
  }, [creating, pills, runtime]);

  // Keep polling ready try-ons whose copy to our storage is still missing.
  const unsavedIds = tryons
    .filter((t) => t.status === 'ready' && !t.imagePath && t.previewUrl)
    .map((t) => t.id)
    .join(',');
  useEffect(() => {
    if (!unsavedIds) return;
    const poll = setInterval(() => {
      for (const id of unsavedIds.split(',')) {
        runtime.tryon
          .getTryon(id)
          .then((next) => setTryons((list) => mergeTryons(list, [next])))
          .catch(() => {});
      }
    }, 15_000);
    return () => clearInterval(poll);
  }, [unsavedIds, runtime]);

  return {
    loaded,
    loadError,
    actionError,
    dismissError: () => setActionError(undefined),
    reload: () => setReloadKey((key) => key + 1),
    pills,
    selected,
    select: setSelectedId,
    tryons,
    busy,
    now,
    startedAt: (tryonId: string) => startedAt.current.get(tryonId),
    tryGarment: (garmentId: string) => start([garmentId]),
  };
}
