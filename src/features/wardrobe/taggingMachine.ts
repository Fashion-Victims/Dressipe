import type { Failure, GarmentRef, GarmentTags } from '../../contracts/wardrobe/index.ts';

export type TaggingStatus = 'loading' | 'editing' | 'saving' | 'saved' | 'error';
export type TaggingSource = 'ai' | 'manual';

export type TaggingState = {
  status: TaggingStatus;
  source: TaggingSource;
  tags: GarmentTags;
  notice?: string;
  noticeCode?: string;
  error?: Failure;
};

export type TaggingAction =
  | { type: 'reload' }
  | { type: 'aiLoaded'; tags: GarmentTags }
  | { type: 'fallback'; tags: GarmentTags; message: string; code?: string }
  | { type: 'edit'; tags: GarmentTags }
  | { type: 'saving' }
  | { type: 'saved'; garment: GarmentRef }
  | { type: 'saveFail'; error: Failure };

/**
 * Categories Clothsy can dress. «Prueba virtual» is no longer a switch: every wearable garment
 * can be tried on, and shoes, bags and accessories never can (same rule as the AI prompt).
 */
const TRYONABLE_CATEGORIES: readonly GarmentTags['category'][] = [
  'top',
  'bottom',
  'dress',
  'outerwear',
];

export function tryonableFor(category: GarmentTags['category']): boolean {
  return TRYONABLE_CATEGORIES.includes(category);
}

/** Tags as saved: `tryonable` always follows the category. */
export function withDerivedTryonable(tags: GarmentTags): GarmentTags {
  return { ...tags, tryonable: tryonableFor(tags.category) };
}

export function emptyTags(category: GarmentTags['category'] = 'top'): GarmentTags {
  return { category, colors: [], seasons: [], styleTags: [], tryonable: tryonableFor(category) };
}

export function tagsFromGarment(garment: GarmentRef): GarmentTags {
  return {
    category: garment.category,
    colors: garment.colors,
    seasons: garment.seasons,
    styleTags: garment.styleTags,
    tryonable: garment.tryonable,
  };
}

export function initialTaggingState(tags: GarmentTags): TaggingState {
  return { status: 'loading', source: 'manual', tags };
}

export function taggingReducer(state: TaggingState, action: TaggingAction): TaggingState {
  switch (action.type) {
    case 'reload':
      return {
        ...state,
        status: 'loading',
        error: undefined,
        notice: undefined,
        noticeCode: undefined,
      };
    case 'aiLoaded':
      return { status: 'editing', source: 'ai', tags: action.tags };
    case 'fallback':
      return {
        status: 'editing',
        source: 'manual',
        tags: action.tags,
        notice: action.message,
        noticeCode: action.code,
      };
    case 'edit':
      return { ...state, tags: action.tags, error: undefined };
    case 'saving':
      return { ...state, status: 'saving', error: undefined };
    case 'saved':
      return {
        status: 'saved',
        source: state.source,
        tags: tagsFromGarment(action.garment),
        notice: state.notice,
        noticeCode: state.noticeCode,
      };
    case 'saveFail':
      return { ...state, status: 'error', error: action.error };
    default:
      return state;
  }
}
