import { ScrollView, Text, View } from 'react-native';
import {
  Button,
  CategoryChips,
  CountPill,
  DemoBadge,
  EmptyWardrobe,
  ErrorState,
  GarmentGrid,
  LoadingState,
  NoResults,
  SearchField,
  ValueChips,
  styles,
} from './ui.tsx';
import { useGarments } from './useGarments.ts';

function pluralItems(total: number): string {
  return total + (total === 1 ? ' prenda' : ' prendas');
}

export function WardrobeScreen() {
  const wardrobe = useGarments();
  const isLoading = wardrobe.status === 'loading' && wardrobe.total === 0;
  const tools = wardrobe.total > 0;
  const showError = wardrobe.status === 'error' && wardrobe.error;
  const hasFilterOptions = wardrobe.facets.colors.length > 0 || wardrobe.facets.seasons.length > 0;

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.inner}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 16 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.eyebrow}>Todo lo que ya tienes</Text>
            <Text accessibilityRole="header" style={styles.title}>
              Mi armario
            </Text>
          </View>
          {tools && <CountPill>{pluralItems(wardrobe.total)}</CountPill>}
        </View>

        {wardrobe.mode === 'fixture' && <DemoBadge />}

        {isLoading && <LoadingState />}

        {showError && wardrobe.total === 0 && (
          <ErrorState message={wardrobe.error!.message} onRetry={wardrobe.retry} />
        )}

        {!isLoading && wardrobe.total === 0 && wardrobe.status !== 'error' && <EmptyWardrobe />}

        {tools && (
          <>
            <SearchField value={wardrobe.filters.query ?? ''} onChangeText={wardrobe.setSearch} />

            <CategoryChips
              categories={wardrobe.facets.categories}
              selected={wardrobe.filters.category}
              onSelect={wardrobe.setCategory}
            />

            {hasFilterOptions && (
              <View style={styles.card}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <Text style={styles.filterLabel}>Filtros</Text>
                  {wardrobe.hasFilters && (
                    <Button label="Limpiar" onPress={wardrobe.clearFilters} secondary />
                  )}
                </View>
                <ValueChips
                  title="Color"
                  values={wardrobe.facets.colors}
                  selected={wardrobe.filters.colors ?? []}
                  onToggle={wardrobe.toggleColor}
                />
                <ValueChips
                  title="Temporada"
                  values={wardrobe.facets.seasons}
                  selected={wardrobe.filters.seasons ?? []}
                  onToggle={wardrobe.toggleSeason}
                />
              </View>
            )}

            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <Text style={styles.body}>
                {wardrobe.hasFilters
                  ? wardrobe.garments.length + ' de ' + pluralItems(wardrobe.total)
                  : pluralItems(wardrobe.total)}
              </Text>
              {wardrobe.filterCount > 1 && (
                <Text style={styles.small}>{wardrobe.filterCount} filtros activos</Text>
              )}
            </View>

            {showError && wardrobe.total > 0 && (
              <ErrorState message={wardrobe.error!.message} onRetry={wardrobe.retry} />
            )}

            {wardrobe.isFilteredEmpty ? (
              <NoResults onClear={wardrobe.clearFilters} />
            ) : (
              <GarmentGrid garments={wardrobe.garments} />
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
}
