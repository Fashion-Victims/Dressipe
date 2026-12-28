import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from 'expo-router';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Card, StatusBanner, colors, radius, spacing } from '@/ui';
import type { CityRef } from '../../contracts/weather/index.ts';
import {
  DEFAULT_MOOD,
  DEFAULT_OCCASION,
  MOOD_OPTIONS,
  OCCASION_OPTIONS,
  cityLabel,
  formatObservedAt,
  generateLooksLabel,
  possibleLookCount,
  weatherAdvice,
  weatherIcon,
  weatherSummary,
  weatherTitle,
} from './whatToWearModel.ts';
import type { WeatherUiState, WhatToWearData } from './useWhatToWear.ts';
import { t, tWord } from '../../i18n/translate';

type IconName = ComponentProps<typeof Ionicons>['name'];

const OCCASION_ICONS: Record<string, IconName> = {
  trabajo: 'business',
  cita: 'heart',
  casual: 'fitness',
  fiesta: 'sparkles',
  deporte: 'bicycle',
};

const MOOD_ICONS: Record<string, IconName> = {
  comodo: 'leaf',
  audaz: 'flame',
  elegante: 'diamond',
};

const WEATHER_ICONS: Record<ReturnType<typeof weatherIcon>, IconName> = {
  sunny: 'sunny',
  rainy: 'rainy',
  cloudy: 'cloudy',
};

function SelectorChip({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon?: IconName;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected ? styles.chipSelected : styles.chipIdle]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={18}
          color={selected ? colors.onPrimary : colors.ink}
          style={styles.chipIcon}
        />
      ) : null}
      <AppText variant="labelMd" tone={selected ? 'onPrimary' : 'ink'}>
        {label}
      </AppText>
    </Pressable>
  );
}

function WeatherCard({ weather, city }: { weather: WeatherUiState; city: CityRef | null }) {
  const cityName = cityLabel(city) ?? t('tu ciudad');
  const editButton = (
    <Link href="/profile" asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Editar tiempo y ubicación')}
        style={styles.weatherEdit}
      >
        <Ionicons name="create-outline" size={18} color={colors.ink} />
      </Pressable>
    </Link>
  );

  let icon: IconName = 'cloudy';
  let title = t('Tiempo');
  let detail = '';

  if (weather.status === 'no-city') {
    title = t('Sin ciudad guardada');
    detail = t('Añade tu ciudad para cargar el tiempo automáticamente.');
  } else if (weather.status === 'loading') {
    title = t('Cargando tiempo…');
    detail = t('Consultando el tiempo para ') + cityName + '.';
  } else if (weather.status === 'error') {
    title = t('Tiempo no disponible');
    detail = t(weather.message);
    if (weather.fallback) {
      detail += ` ${t('Último dato: ')}${weatherSummary(weather.fallback.weather)} · ${formatObservedAt(weather.fallback.fetchedAt)}.`;
    }
  } else {
    icon = WEATHER_ICONS[weatherIcon(weather.weather)];
    title = `${Math.round(weather.weather.temperatureC)}°C · ${weatherTitle(weather.weather)}`;
    detail = `${cityLabel(weather.weather.city) ?? cityName} · ${weatherAdvice(weather.weather)}`;
    if (weather.source === 'cache') detail += t(' · último dato ') + formatObservedAt(weather.fetchedAt);
  }

  return (
    <Card tone="tint" style={styles.weatherCard}>
      <View style={styles.weatherIcon}>
        <Ionicons name={icon} size={24} color={colors.ink} />
      </View>
      <View style={styles.weatherBody}>
        <AppText variant="titleMd" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="bodySm" tone="muted">
          {detail}
        </AppText>
      </View>
      {editButton}
    </Card>
  );
}

/**
 * `headerAside` is the profile avatar of the tab header, passed in by the route: the «Probador»
 * tab has no top bar, like «Hoy», so the screen adds the safe-area top padding itself.
 */
export function WhatToWearScreenView({
  data,
  mode,
  headerAside,
}: {
  data: WhatToWearData;
  mode: 'fixture' | 'live';
  headerAside?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const [occasion, setOccasion] = useState(DEFAULT_OCCASION);
  const [mood, setMood] = useState(DEFAULT_MOOD);
  const canSuggest = data.readiness.hasMinimum;
  const looksLabel = generateLooksLabel(possibleLookCount(data.garments));
  const showWarning = data.readiness.message !== null;

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.lg }]}
    >
      <View style={styles.inner}>
        <View style={styles.headerRow}>
          <View style={styles.heading}>
            <AppText variant="bodyMd" tone="muted">
              {t('Con')} {data.readiness.totalReady}{' '}
              {data.readiness.totalReady === 1 ? t('prenda lista') : t('prendas listas')} {t('en tu armario')}
            </AppText>
            <AppText variant="displayLgMobile" accessibilityRole="header">
              {t('¿Qué me pongo hoy?')}
            </AppText>
          </View>
          {headerAside}
        </View>

        {mode === 'fixture' ? (
          <StatusBanner
            tone="info"
            title="Demo"
            message={t('Datos de ejemplo para probar el flujo sin depender de otros módulos.')}
          />
        ) : null}

        <WeatherCard weather={data.weather} city={data.profile?.city ?? null} />

        <View style={styles.section}>
          <AppText variant="headlineMd" accessibilityRole="header">
            {t('Ocasión')}
          </AppText>
          <View style={styles.chips}>
            {OCCASION_OPTIONS.map((option) => (
              <SelectorChip
                key={option.value}
                label={tWord(option.label)}
                icon={OCCASION_ICONS[option.value]}
                selected={occasion === option.value}
                onPress={() => setOccasion(option.value)}
              />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <AppText variant="headlineMd" accessibilityRole="header">
              {t('Ánimo')}
            </AppText>
            <AppText variant="bodySm" tone="muted">
              {t('Opcional')}
            </AppText>
          </View>
          <View style={styles.chips}>
            {MOOD_OPTIONS.map((option) => (
              <SelectorChip
                key={option.value}
                label={tWord(option.label)}
                icon={MOOD_ICONS[option.value]}
                selected={mood === option.value}
                onPress={() => setMood(option.value)}
              />
            ))}
          </View>
        </View>

        {showWarning ? (
          <View style={styles.warning}>
            <StatusBanner
              tone={canSuggest ? 'warning' : 'error'}
              title={
                data.readiness.totalReady === 0
                  ? t('Armario vacío')
                  : canSuggest
                    ? t('Armario con pocas prendas')
                    : t('Faltan prendas para combinar')
              }
              message={data.readiness.message ?? undefined}
            />
            <Link href="/garments/new" asChild>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Añadir prenda')}
                style={styles.secondaryButton}
              >
                <Ionicons name="add-outline" size={18} color={colors.ink} style={styles.ctaIcon} />
                <AppText variant="labelMd">{t('Añadir prenda')}</AppText>
              </Pressable>
            </Link>
          </View>
        ) : null}

        <Link href={{ pathname: '/outfits/suggestions', params: { occasion, mood } }} asChild>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={looksLabel}
            accessibilityState={{ disabled: !canSuggest }}
            disabled={!canSuggest}
            style={StyleSheet.flatten([
              styles.primaryButton,
              !canSuggest ? styles.primaryButtonDisabled : null,
            ])}
          >
            <Ionicons
              name="sparkles"
              size={20}
              color={colors.onPrimary}
              style={styles.ctaIcon}
            />
            <AppText variant="labelLg" tone="onPrimary">
              {looksLabel}
            </AppText>
          </Pressable>
        </Link>
      </View>
    </ScrollView>
  );
}

export function WhatToWearLoading() {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.page,
        { padding: spacing.page, paddingTop: insets.top + spacing.lg, gap: spacing.md },
      ]}
    >
      <AppText variant="bodyMd" tone="muted">
        {t('Generador de looks')}
      </AppText>
      <AppText variant="displayLgMobile" accessibilityRole="header">
        {t('¿Qué me pongo hoy?')}
      </AppText>
      <Card tone="tint">
        <AppText variant="bodyMd" tone="muted">
          {t('Cargando tu armario y el tiempo…')}
        </AppText>
      </Card>
    </View>
  );
}

export function WhatToWearError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.page,
        { padding: spacing.page, paddingTop: insets.top + spacing.lg, gap: spacing.md },
      ]}
    >
      <AppText variant="displayLgMobile" accessibilityRole="header">
        {t('¿Qué me pongo hoy?')}
      </AppText>
      <StatusBanner
        tone="error"
        title={t('No se ha podido cargar')}
        message={message}
        actionLabel={t('Reintentar')}
        onAction={onRetry}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  content: { padding: spacing.page, paddingBottom: spacing.section },
  inner: { width: '100%', maxWidth: 840, alignSelf: 'center', gap: spacing.lg },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  heading: { flex: 1, gap: spacing.xs },
  section: { gap: spacing.bento },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
  },
  chipIcon: { marginRight: 2 },
  chipSelected: { backgroundColor: colors.primary },
  chipIdle: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.controlBorder },
  weatherCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.bento,
    padding: spacing.md,
  },
  weatherIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weatherBody: { flex: 1, gap: 2 },
  weatherEdit: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warning: { gap: spacing.sm },
  primaryButton: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  primaryButtonDisabled: { opacity: 0.45 },
  secondaryButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.controlBorder,
    backgroundColor: colors.card,
  },
  ctaIcon: { marginRight: 2 },
});
