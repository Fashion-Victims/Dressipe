import {
  DomainError,
  isGarmentAvailable,
  parseMarkOutfitWornRequest,
  parseOutfitDraft,
  parseReplaceGarmentRequest,
  parseSuggestOutfitsRequest,
} from '../../contracts/outfits/index.ts';
import type {
  GarmentRef,
  MarkedWear,
  OutfitRef,
  SuggestOutfitsRequest,
  WearEvent,
} from '../../contracts/outfits/index.ts';
import type { OutfitsPort } from '../../contracts/outfits/ports.ts';
import type { CityRef } from '../../contracts/weather/index.ts';
import type { WeatherPort } from '../../contracts/weather/ports.ts';
import { DEMO_USER, fixtureGarments, fixtureOutfits, fixtureWearEvents } from './fixtures.ts';
import { suggestOutfits } from './suggest.ts';

export type KitScenario = 'success' | 'empty' | 'error' | 'loading';
export const KIT_SCENARIOS: KitScenario[] = ['success', 'empty', 'error', 'loading'];

export type FixtureOutfitsOptions = {
  scenario?: KitScenario;
  delayMs?: number;
  userId?: string;
  garments?: GarmentRef[];
  outfits?: OutfitRef[];
  events?: WearEvent[];
  weather?: WeatherPort;
  city?: CityRef;
  now?: () => Date;
  newId?: () => string;
  newEventId?: () => string;
};

export type FixtureOutfits = OutfitsPort & {
  events(): WearEvent[];
  /** Outfits de la usuaria de la sesión: los usa la portada «Hoy». */
  listOutfits(): Promise<OutfitRef[]>;
  snapshot(): OutfitRef[];
};

function cloneOutfit(outfit: OutfitRef): OutfitRef {
  return { ...outfit, garmentIds: [...outfit.garmentIds] };
}

function cloneEvent(event: WearEvent): WearEvent {
  return { ...event, garmentIds: [...event.garmentIds] };
}

/**
 * Implementación en memoria del contrato C. Sin red, sin LLM y sin créditos:
 * sustituye al adaptador real sin cambiar las pantallas consumidoras.
 */
export function createFixtureOutfits(options: FixtureOutfitsOptions = {}): FixtureOutfits {
  const scenario = options.scenario ?? 'success';
  const userId = options.userId ?? DEMO_USER;
  const garments: GarmentRef[] = (
    options.garments ?? (scenario === 'empty' ? [] : fixtureGarments)
  ).map((garment) => structuredClone(garment));
  const outfits: OutfitRef[] = (
    options.outfits ?? (scenario === 'empty' ? [] : fixtureOutfits)
  ).map(cloneOutfit);
  const events: WearEvent[] = (
    options.events ?? (scenario === 'empty' ? [] : fixtureWearEvents)
  ).map(cloneEvent);
  let outfitCounter = outfits.length;
  let eventCounter = events.length;

  async function wait(): Promise<void> {
    if (scenario !== 'loading') return;
    await new Promise((resolve) => setTimeout(resolve, options.delayMs ?? 25));
  }

  function guard(): void {
    if (scenario === 'error') {
      throw new DomainError('KIT_ERROR', 'El kit está configurado para fallar.', true);
    }
  }

  function findGarment(id: string): GarmentRef {
    const garment = garments.find((item) => item.id === id);
    if (!garment) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
    if (garment.userId !== userId) throw new DomainError('FORBIDDEN', 'Esta prenda no es tuya.');
    if (!isGarmentAvailable(garment)) {
      throw new DomainError('INVALID_GARMENTS', 'Esta prenda ya no está disponible.');
    }
    return garment;
  }

  function ensureGarments(ids: string[]): GarmentRef[] {
    return ids.map(findGarment);
  }

  function findOutfit(id: string): OutfitRef {
    const outfit = outfits.find((item) => item.id === id && item.userId === userId);
    if (!outfit) throw new DomainError('NOT_FOUND', 'No se ha encontrado este outfit.');
    return outfit;
  }

  function nextOutfitId(): string {
    if (options.newId) return options.newId();
    outfitCounter += 1;
    return 'fixture-outfit-' + String(outfitCounter).padStart(3, '0');
  }

  function nextEventId(): string {
    if (options.newEventId) return options.newEventId();
    eventCounter += 1;
    return 'fixture-wear-' + String(eventCounter).padStart(3, '0');
  }

  async function resolveWeather(request: SuggestOutfitsRequest) {
    const city = request.city ?? options.city;
    if (!options.weather || !city) return undefined;
    try {
      return await options.weather.getWeather(city);
    } catch {
      // Alternativa explícita: se proponen outfits sin presentar clima inventado.
      return undefined;
    }
  }

  return {
    async suggestOutfits(request) {
      guard();
      await wait();
      const parsed = parseSuggestOutfitsRequest(request);
      const weather = await resolveWeather(parsed);
      return suggestOutfits({
        // El mock puede recibir prendas de varias usuarias: solo propone con las propias.
        garments: garments.filter((garment) => garment.userId === userId),
        occasion: parsed.occasion,
        weather,
        limit: parsed.limit,
      }).map((suggestion) => ({
        ...suggestion,
        garmentIds: [...suggestion.garmentIds],
      }));
    },

    async getOutfit(id) {
      guard();
      await wait();
      return cloneOutfit(findOutfit(id));
    },

    async saveOutfit(draft) {
      guard();
      await wait();
      const parsed = parseOutfitDraft(draft);
      ensureGarments(parsed.garmentIds);
      const id = nextOutfitId();
      if (outfits.some((item) => item.id === id)) {
        throw new DomainError('CONFLICT', 'Ya existe un outfit con ese identificador.');
      }
      const outfit: OutfitRef = {
        id,
        userId,
        garmentIds: [...parsed.garmentIds],
        occasion: parsed.occasion,
        explanation: parsed.explanation ?? '',
        wornCount: 0,
      };
      outfits.unshift(outfit);
      return cloneOutfit(outfit);
    },

    async replaceGarment(request) {
      guard();
      await wait();
      const parsed = parseReplaceGarmentRequest(request);
      const outfit = findOutfit(parsed.outfitId);
      if (!outfit.garmentIds.includes(parsed.fromGarmentId)) {
        throw new DomainError('INVALID_INPUT', 'Esa prenda no forma parte del outfit.');
      }
      if (outfit.garmentIds.includes(parsed.toGarmentId)) {
        throw new DomainError('INVALID_INPUT', 'Esa prenda ya está en el outfit.');
      }
      findGarment(parsed.toGarmentId);
      outfit.garmentIds = outfit.garmentIds.map((id) =>
        id === parsed.fromGarmentId ? parsed.toGarmentId : id,
      );
      return cloneOutfit(outfit);
    },

    async listOutfitsByGarment(garmentId) {
      guard();
      await wait();
      if (typeof garmentId !== 'string' || garmentId.trim() === '') {
        throw new DomainError('INVALID_INPUT', 'Falta el identificador de la prenda.');
      }
      return outfits
        .filter((item) => item.userId === userId && item.garmentIds.includes(garmentId))
        .map(cloneOutfit);
    },

    async markOutfitWorn(request) {
      guard();
      await wait();
      const parsed = parseMarkOutfitWornRequest(request);
      const outfit = findOutfit(parsed.outfitId);
      ensureGarments(outfit.garmentIds);
      const previous = events.find(
        (event) => event.userId === userId && event.idempotencyKey === parsed.idempotencyKey,
      );
      if (previous) {
        if (previous.outfitId !== parsed.outfitId) {
          throw new DomainError(
            'IDEMPOTENCY_CONFLICT',
            'Esa clave de idempotencia ya se usó con otro outfit.',
          );
        }
        return {
          outfit: cloneOutfit(outfit),
          event: cloneEvent(previous),
          replayed: true,
        } satisfies MarkedWear;
      }
      const event: WearEvent = {
        id: nextEventId(),
        userId,
        outfitId: parsed.outfitId,
        garmentIds: [...outfit.garmentIds],
        occurredAt: (options.now?.() ?? new Date()).toISOString(),
        idempotencyKey: parsed.idempotencyKey,
      };
      events.push(event);
      outfit.wornCount += 1;
      return {
        outfit: cloneOutfit(outfit),
        event: cloneEvent(event),
        replayed: false,
      } satisfies MarkedWear;
    },

    async listOutfits() {
      guard();
      await wait();
      return outfits.filter((item) => item.userId === userId).map(cloneOutfit);
    },

    events: () => events.map(cloneEvent),
    snapshot: () => outfits.map(cloneOutfit),
  };
}

export function emptyFixtureOutfits(): FixtureOutfits {
  return createFixtureOutfits({ scenario: 'empty' });
}

export function failingFixtureOutfits(): FixtureOutfits {
  return createFixtureOutfits({ scenario: 'error' });
}

export function loadingFixtureOutfits(delayMs = 25): FixtureOutfits {
  return createFixtureOutfits({ scenario: 'loading', delayMs });
}
