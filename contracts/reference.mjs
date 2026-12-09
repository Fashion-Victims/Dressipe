import manifest from './manifest.json' with { type: 'json' };

function nonempty(value, field) {
  if (typeof value !== 'string' || value.trim() === '') throw new TypeError(field + ' must be a non-empty string');
}
function immutable(value) {
  const copy = structuredClone(value);
  function freeze(item) {
    if (item && typeof item === 'object') {
      Object.values(item).forEach(freeze);
      Object.freeze(item);
    }
    return item;
  }
  return freeze(copy);
}

/** Pure contract reference; database authorization and atomic writes belong to C. */
export function recordWear(existing, request) {
  if (!Array.isArray(existing)) throw new TypeError('events must be an array');
  for (const field of ['id', 'userId', 'outfitId', 'occurredAt', 'idempotencyKey']) nonempty(request[field], field);
  if (!Number.isFinite(Date.parse(request.occurredAt))) throw new TypeError('invalid occurredAt');
  if (!Array.isArray(request.garmentIds) || request.garmentIds.length === 0) throw new TypeError('garmentIds must not be empty');
  request.garmentIds.forEach((id) => nonempty(id, 'garmentId'));
  if (new Set(request.garmentIds).size !== request.garmentIds.length) throw new TypeError('duplicate garmentId');
  const sameRequest = existing.find((e) => e.userId === request.userId && e.idempotencyKey === request.idempotencyKey);
  if (sameRequest) {
    const ids = (value) => JSON.stringify([...value].sort());
    if (sameRequest.outfitId !== request.outfitId || ids(sameRequest.garmentIds) !== ids(request.garmentIds)) {
      throw new Error('IDEMPOTENCY_CONFLICT');
    }
    return immutable({ events: existing, event: sameRequest, replayed: true });
  }
  if (existing.some((e) => e.id === request.id)) throw new Error('EVENT_ID_CONFLICT');
  const event = Object.fromEntries(manifest.wearEvent.required.map((field) => [field, request[field]]));
  return immutable({ events: [...existing, event], event, replayed: false });
}

/** Historical counts are independent of later edits, archives and deleted images. */
export function usageCounts(events, userId) {
  nonempty(userId, 'userId');
  const counts = Object.create(null);
  for (const event of events) {
    if (event.userId !== userId) continue;
    for (const id of event.garmentIds) counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}

export function routeFor(name, id) {
  if (!Object.hasOwn(manifest.routes, name)) throw new Error('UNKNOWN_ROUTE');
  const route = manifest.routes[name];
  if (route.includes('[id]')) {
    nonempty(id, manifest.routeIds[name]);
    return route.replace('[id]', encodeURIComponent(id));
  }
  if (id !== undefined) throw new TypeError('route takes no id');
  return route;
}

/** Capability policy only: native/browser I/O remains in the domain D adapter. */
export function sharePolicy({ platform, available, secureContext = false }) {
  if (!['web', 'android', 'ios'].includes(platform)) throw new TypeError('unsupported platform');
  const canShare = available === true && (platform !== 'web' || secureContext === true);
  return Object.freeze({ action: canShare ? 'share' : 'download', allowLocalFileUri: platform !== 'web' });
}
