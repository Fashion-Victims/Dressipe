import { result, unwrap } from './index.ts';
import type {
  GarmentRef,
  MarkedWear,
  MarkOutfitWornRequest,
  OutfitDraft,
  OutfitRef,
  OutfitSuggestion,
  ProfileRef,
  ReplaceGarmentRequest,
  Result,
  SaveLookRequest,
  SuggestOutfitsRequest,
  TryonRequest,
} from './index.ts';

/** Contexto autenticado inyectado; nunca se acepta un userId arbitrario del cliente. */
export type SessionSource = () => Promise<{ userId: string; accessToken?: string } | null>;

/** Puerto interno de C (excepciones), implementado por el mock y el adaptador real. */
export interface OutfitsPort {
  suggestOutfits(request: SuggestOutfitsRequest): Promise<OutfitSuggestion[]>;
  getOutfit(id: string): Promise<OutfitRef>;
  saveOutfit(draft: OutfitDraft): Promise<OutfitRef>;
  replaceGarment(request: ReplaceGarmentRequest): Promise<OutfitRef>;
  listOutfitsByGarment(garmentId: string): Promise<OutfitRef[]>;
  markOutfitWorn(request: MarkOutfitWornRequest): Promise<MarkedWear>;
}

/** Frontera pública acordada en #1: siempre devuelve Result<T>. */
export interface PublicOutfitsPort {
  suggestOutfits(request: SuggestOutfitsRequest): Promise<Result<OutfitSuggestion[]>>;
  getOutfit(id: string): Promise<Result<OutfitRef>>;
  saveOutfit(draft: OutfitDraft): Promise<Result<OutfitRef>>;
  replaceGarment(request: ReplaceGarmentRequest): Promise<Result<OutfitRef>>;
  listOutfitsByGarment(garmentId: string): Promise<Result<OutfitRef[]>>;
  markOutfitWorn(request: MarkOutfitWornRequest): Promise<Result<MarkedWear>>;
}

export function publishOutfitsPort(port: OutfitsPort): PublicOutfitsPort {
  return {
    suggestOutfits: (request) => result(() => port.suggestOutfits(request)),
    getOutfit: (id) => result(() => port.getOutfit(id)),
    saveOutfit: (draft) => result(() => port.saveOutfit(draft)),
    replaceGarment: (request) => result(() => port.replaceGarment(request)),
    listOutfitsByGarment: (garmentId) => result(() => port.listOutfitsByGarment(garmentId)),
    markOutfitWorn: (request) => result(() => port.markOutfitWorn(request)),
  };
}

export function consumePublicOutfits(port: PublicOutfitsPort): OutfitsPort {
  return {
    suggestOutfits: async (request) => unwrap(await port.suggestOutfits(request)),
    getOutfit: async (id) => unwrap(await port.getOutfit(id)),
    saveOutfit: async (draft) => unwrap(await port.saveOutfit(draft)),
    replaceGarment: async (request) => unwrap(await port.replaceGarment(request)),
    listOutfitsByGarment: async (garmentId) => unwrap(await port.listOutfitsByGarment(garmentId)),
    markOutfitWorn: async (request) => unwrap(await port.markOutfitWorn(request)),
  };
}

// -------------------- Puertos ajenos que C consume --------------------

/** B → listGarments/getGarment. C solo lee los campos de GarmentRef. */
export interface GarmentCatalogPort {
  listGarments(): Promise<Result<GarmentRef[]>>;
  getGarment(id: string): Promise<Result<GarmentRef>>;
}

/** A → getProfile. C solo lee la ciudad y los gustos del perfil. */
export interface ProfileLookupPort {
  getProfile(): Promise<Result<ProfileRef>>;
}

/** A ← TryonRequest. C solo entrega la petición; A es dueña de /tryon/[id]. */
export interface TryonRequestPort {
  requestTryon(request: TryonRequest): Promise<Result<{ requested: true }>>;
}

/** D ← SaveLookRequest. C solo entrega la petición; D es dueña de /lookbook/save. */
export interface SaveLookRequestPort {
  saveLook(request: SaveLookRequest): Promise<Result<{ accepted: true }>>;
}
