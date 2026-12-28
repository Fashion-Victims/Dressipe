import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
  colors,
  styles,
} from './ui.tsx';
import { useGarments } from './useGarments.ts';
import { Text } from '../../ui/Text.tsx';
import { t } from '../../i18n/translate';

function pluralItems(total: number): string {
  return t(total === 1 ? '{count} prenda' : '{count} prendas', { count: total });
}

function FiltersButton({
  expanded,
  count,
  onPress,
}: {
  expanded: boolean;
  count: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={expanded ? t('Ocultar filtros') : t('Mostrar filtros')}
      onPress={onPress}
      style={{
        minHeight: 48,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: count > 0 ? colors.ink : colors.controlBorder,
        backgroundColor: count > 0 ? colors.tint : colors.card,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      }}
    >
      <Ionicons name="options-outline" size={18} color={colors.onPrimary} />
      <Text style={{ color: colors.onPrimary, fontSize: 13, fontWeight: '600' }}>
        {t('Filtros')}{count > 0 ? ' · ' + count : ''}
      </Text>
    </Pressable>
  );
}

/**
 * Stitch `my_closet`: round «+» button (56 px, charcoal) to add garments one after another
 * without going back to «Hoy». Floats over the grid when the wardrobe has garments; the
 * empty state already has its own «Añade tu primera prenda».
 */
function AddGarmentFab() {
  const [pressed, setPressed] = useState(false);
  return (
    <Link href="/garments/new" asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Añadir prenda')}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={{
          position: 'absolute',
          right: 20,
          bottom: 20,
          width: 56,
          height: 56,
          borderRadius: 28,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.ink,
          opacity: pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.95 : 1 }],
          shadowColor: colors.ink,
          shadowOpacity: 0.18,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 8 },
          elevation: 6,
        }}
      >
        <Ionicons name="add" size={28} color="#FFFFFF" />
      </Pressable>
    </Link>
  );
}

/**
 * `headerAside` is the profile avatar of the tab header, passed in by the route (the tab has no
 * top bar, like «Hoy» in Stitch); without it the screen keeps its own layout.
 */
export function WardrobeScreen({ headerAside }: { headerAside?: ReactNode } = {}) {
  const insets = useSafeAreaInsets();
  const wardrobe = useGarments();
  const [showFilters, setShowFilters] = useState(false);
  const isLoading = wardrobe.status === 'loading' && wardrobe.total === 0;
  const tools = wardrobe.total > 0;
  const showError = wardrobe.status === 'error' && wardrobe.error;
  const hasFilterOptions = wardrobe.facets.colors.length > 0 || wardrobe.facets.seasons.length > 0;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={styles.page}
        // Extra room so the floating «+» never covers the last row of garments.
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 24 },
          tools ? { paddingBottom: 96 } : null,
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.inner}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.eyebrow}>{t('Todo lo que ya tienes')}</Text>
              <Text accessibilityRole="header" style={styles.title}>
                {t('Mi armario')}
              </Text>
            </View>
            {headerAside ?? (tools && <CountPill>{pluralItems(wardrobe.total)}</CountPill>)}
          </View>

          {wardrobe.mode === 'fixture' && <DemoBadge />}

          {isLoading && <LoadingState />}

          {showError && wardrobe.total === 0 && (
            <ErrorState message={wardrobe.error!.message} onRetry={wardrobe.retry} />
          )}

          {!isLoading && wardrobe.total === 0 && wardrobe.status !== 'error' && <EmptyWardrobe />}

          {tools && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <SearchField
                    value={wardrobe.filters.query ?? ''}
                    onChangeText={wardrobe.setSearch}
                  />
                </View>
                {hasFilterOptions && (
                  <FiltersButton
                    expanded={showFilters}
                    count={wardrobe.filterCount}
                    onPress={() => setShowFilters((value) => !value)}
                  />
                )}
              </View>

              <CategoryChips
                categories={wardrobe.facets.categories}
                selected={wardrobe.filters.category}
                onSelect={wardrobe.setCategory}
              />

              {hasFilterOptions && showFilters && (
                <View style={styles.card}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                    }}
                  >
                    <Text style={styles.filterLabel}>{t('Color y temporada')}</Text>
                    {wardrobe.hasFilters && (
                      <Button label={t('Limpiar')} onPress={wardrobe.clearFilters} secondary />
                    )}
                  </View>
                  <ValueChips
                    title={t('Color')}
                    values={wardrobe.facets.colors}
                    selected={wardrobe.filters.colors ?? []}
                    onToggle={wardrobe.toggleColor}
                  />
                  <ValueChips
                    title={t('Temporada')}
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
                    ? wardrobe.garments.length + t(' de ') + pluralItems(wardrobe.total)
                    : pluralItems(wardrobe.total)}
                </Text>
                {wardrobe.filterCount > 1 && (
                  <Text style={styles.small}>{wardrobe.filterCount} {t('filtros activos')}</Text>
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
      {tools && <AddGarmentFab />}
    </View>
  );
}
