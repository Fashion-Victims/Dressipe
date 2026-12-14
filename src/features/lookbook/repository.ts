import { DomainError, parseSaveLook } from '../../contracts/lookbook/index.ts';
import type { DataStore, LookRef, SaveLookRequest } from '../../contracts/lookbook/index.ts';

export function createLocalLookRepository(store: DataStore, userId: string, newId: () => string) {
  const key = 'dressipe:domain-d:looks:' + userId;
  let queue: Promise<unknown> = Promise.resolve();
  async function read(): Promise<LookRef[]> {
    const raw = await store.getItem(key);
    if (!raw) return [];
    try { const values = JSON.parse(raw); if (!Array.isArray(values)) throw Error(); return values.filter((x: LookRef) => x.userId === userId); }
    catch { throw new DomainError('LOCAL_DATA_ERROR', 'No se han podido leer tus looks guardados.'); }
  }
  return {
    listLooks: async () => { await queue; return read(); },
    getLook: async (id: string) => { await queue; const look = (await read()).find((x) => x.id === id); if (!look) throw new DomainError('NOT_FOUND', 'No se ha encontrado este look.'); return look; },
    saveLook(request: SaveLookRequest & { name: string; idempotencyKey: string }): Promise<LookRef> {
      const task = queue.then(async () => {
        const parsed = parseSaveLook(request, userId); const looks = await read();
        const previous = looks.find((l) => l.idempotencyKey === parsed.idempotencyKey);
        const signature = (v: typeof parsed) => JSON.stringify([v.name, v.outfitId ?? null, [...v.garmentIds].sort(), v.assets]);
        if (previous) {
          if (signature(previous as typeof parsed) !== signature(parsed)) throw new DomainError('IDEMPOTENCY_CONFLICT', 'Este intento de guardado ya se usó para otro look.');
          return previous;
        }
        const look: LookRef = { ...parsed, id: newId(), userId, createdAt: new Date().toISOString() };
        await store.setItem(key, JSON.stringify([look, ...looks])); return look;
      });
      queue = task.catch(() => undefined); return task;
    },
  };
}
