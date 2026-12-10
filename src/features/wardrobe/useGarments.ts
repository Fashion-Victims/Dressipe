import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { isGarmentVisible, toFailure } from '../../contracts/wardrobe/index.ts';
import type { Category, GarmentFilter } from '../../contracts/wardrobe/index.ts';
import type { WardrobeReadPort } from '../../contracts/wardrobe/ports.ts';
import {
  activeFilterCount,
  deriveFacets,
  filterGarments,
  hasActiveFilters,
  toggleInList,
} from './filter.ts';
import {
  initialWardrobeState,
  isFilteredEmpty,
  isInitialEmpty,
  wardrobeReducer,
} from './machine.ts';
import { getWardrobeRuntime, type WardrobeMode } from './runtime.ts';

function currentMode(port?: WardrobeReadPort): WardrobeMode {
  if (port) return 'live';
  try {
    return getWardrobeRuntime().mode;
  } catch {
    return 'live';
  }
}

export function useGarments(port?: WardrobeReadPort) {
  const [state, dispatch] = useReducer(wardrobeReducer, initialWardrobeState);
  const [filters, setFilters] = useState<GarmentFilter>({});
  const requestId = useRef(0);
  const mode = useMemo(() => currentMode(port), [port]);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    dispatch({ type: 'load' });
    try {
      const wardrobe = port ?? getWardrobeRuntime().wardrobe;
      const garments = await wardrobe.listGarments();
      if (id === requestId.current) dispatch({ type: 'success', garments });
    } catch (error) {
      if (id === requestId.current) dispatch({ type: 'failure', error: toFailure(error) });
    }
  }, [port]);

  useEffect(() => {
    void load();
  }, [load]);

  const available = useMemo(() => state.garments.filter(isGarmentVisible), [state.garments]);
  const garments = useMemo(() => filterGarments(available, filters), [available, filters]);
  const facets = useMemo(() => deriveFacets(available), [available]);
  const filterCount = activeFilterCount(filters);

  const setCategory = useCallback((category?: Category) => {
    setFilters((prev) => ({ ...prev, category }));
  }, []);

  const toggleColor = useCallback((color: string) => {
    setFilters((prev) => ({ ...prev, colors: toggleInList(prev.colors, color) }));
  }, []);

  const toggleSeason = useCallback((season: string) => {
    setFilters((prev) => ({ ...prev, seasons: toggleInList(prev.seasons, season) }));
  }, []);

  const setSearch = useCallback((query: string) => {
    setFilters((prev) => ({ ...prev, query: query.trim() ? query : undefined }));
  }, []);

  const clearFilters = useCallback(() => {
    setFilters({});
  }, []);

  return {
    status: state.status,
    error: state.error,
    mode,
    garments,
    total: available.length,
    facets,
    filters,
    filterCount,
    hasFilters: hasActiveFilters(filters),
    isInitialEmpty: isInitialEmpty(state),
    isFilteredEmpty: isFilteredEmpty(state, garments.length),
    setCategory,
    toggleColor,
    toggleSeason,
    setSearch,
    clearFilters,
    retry: load,
  };
}
