import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Card, StatusBanner, colors, radius, spacing } from '@/ui';
import type { CityRef } from '../../contracts/weather/index.ts';
import {
  DEFAULT_MOOD,
  DEFAULT_OCCASION,
  MOOD_OPTIONS,
  OCCASION_OPTIONS,
  cityLabel,
  formatObservedAt,
  weatherAdvice,
  weatherIcon,
  weatherSummary,
  weatherTitle,
} from './whatToWearModel.ts';
import type { WeatherUiState, WhatToWearData } from './useWhatToWear.ts';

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
  const cityName = cityLabel(city) ?? 'tu ciudad';
  const editButton = (
    <Link href="/profile" asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Editar tiempo y ubicaciÃ³n"
        style={styles.weatherEdit}
      >
        <Ionicons name="create-outline" size={18} color={colors.ink} />
      </Pressable>
    </Link>
  );

  let icon: IconName = 'cloudy';
  let title = 'Tiempo';
  let detail = '';

  if (weather.status === 'no-city') {
    title = 'Sin ciudad guardada';
    detail = 'AÃ±ade tu ciudad para cargar el tiempo automÃ¡ticamente.';
  } else if (weather.status === 'loading') {
    title = 'Cargando tiempoâ€¦';
    detail = `Consultando el tiempo para ${cityName}.`;
  } else if (weather.status === 'error') {
    title = 'Tiempo no disponible';
    detail = weather.message;
    if (weather.fallback) {
      detail += ` Ãšltimo dato: ${weatherSummary(weather.fallback.weather)} Â· ${formatObservedAt(weather.fallback.fetchedAt)}.`;
    }
  } else {
    icon = WEATHER_ICONS[weatherIcon(weather.weather)];
    title = `${Math.round(weather.weather.temperatureC)}Â°C Â· ${weatherTitle(weather.weather)}`;
    detail = `${cityLabel(weather.weather.city) ?? cityName} Â· ${weatherAdvice(weather.weather)}`;
    if (weather.source === 'cache') detail += ` Â· Ãºltimo dato ${formatObservedAt(weather.fetchedAt)}`;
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

export function WhatToWearScreenView({ data, mode }: { data: WhatToWearData; mode: 'fixture' | 'live' }) {
  const [occasion, setOccasion] = useState(DEFAULT_OCCASION);
  const [mood, setMood] = useState(DEFAULT_MOOD);
  const canSuggest = data.readiness.hasMinimum;
  const showWarning = data.readiness.message !== null;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.inner}>
        <View style={styles.topBar}>
          <View style={styles.topBarSpacer} />
          <AppText variant="labelMd" tone="muted">
            Generador de looks
          </AppText>
          <View style={styles.topBarSpacer} />
        </View>

        <View style={styles.heading}>
          <AppText variant="bodyMd" tone="muted">
            Con {data.readiness.totalReady} {data.readiness.totalReady === 1 ? 'prenda lista' : 'prendas listas'} en tu armario
          </AppText>
          <AppText variant="displayLgMobile" accessibilityRole="header">
            Â¿QuÃ© me pongo hoy?
          </AppText>
        </View>

        {mode === 'fixture' ? (
          <StatusBanner
            tone="info"
            title="Demo"
            message="Datos de ejemplo para probar el flujo sin depender de otros mÃ³dulos."
          />
        ) : null}

        <WeatherCard weather={data.weather} city={data.profile?.city ?? null} />

        <View style={styles.section}>
          <AppText variant="headlineMd" accessibilityRole="header">
            OcasiÃ³n
          </AppText>
          <View style={styles.chips}>
            {OCCASION_OPTIONS.map((option) => (
              <SelectorChip
                key={option.value}
                label={option.label}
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
              Ãnimo
            </AppText>
            <AppText variant="bodySm" tone="muted">
              Opcional
            </AppText>
          </View>
          <View style={styles.chips}>
            {MOOD_OPTIONS.map((option) => (
              <SelectorChip
                key={option.value}
                label={option.label}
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
                  ? 'Armario vacÃ­o'
                  : canSuggest
                    ? 'Armario con pocas prendas'
                    : 'Faltan prendas para combinar'
              }
              message={data.readiness.message ?? undefined}
            />
            <Link href="/garments/new" asChild>
              <Pressable accessibilityRole="button" style={styles.secondaryButton}>
                <Ionicons name="add-outline" size={18} color={colors.ink} style={styles.ctaIcon} />
                <AppText variant="labelMd">AÃ±adir prenda</AppText>
              </Pressable>
            </Link>
          </View>
        ) : null}

        <Link href={{ pathname: '/outfits/suggestions', params: { occasion, mood } }} asChild>
          <Pressable
            accessibilityRole="button"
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
              Generar 3 looks
            </AppText>
          </Pressable>
        </Link>
      </View>
    </ScrollView>
  );
}

export function WhatToWearLoading() {
  return (
    <View style={[styles.page, { padding: spacing.page, gap: spacing.md }]}>
      <AppText variant="bodyMd" tone="muted">
        Generador de looks
      </AppText>
      <AppText variant="displayLgMobile" accessibilityRole="header">
        Â¿QuÃ© me pongo hoy?
      </AppText>
      <Card tone="tint">
        <AppText variant="bodyMd" tone="muted">
          Cargando tu armario y el tiempoâ€¦
        </AppText>
      </Card>
    </View>
  );
}

export function WhatToWearError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={[styles.page, { padding: spacing.page, gap: spacing.md }]}>
      <AppText variant="displayLgMobile" accessibilityRole="header">
        Â¿QuÃ© me pongo hoy?
      </AppText>
      <StatusBanner
        tone="error"
        title="No se ha podido cargar"
        message={message}
        actionLabel="Reintentar"
        onAction={onRetry}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  content: { padding: spacing.page, paddingBottom: spacing.section },
  inner: { width: '100%', maxWidth: 840, alignSelf: 'center', gap: spacing.lg },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topBarSpacer: { width: 40 },
  heading: { gap: spacing.xs },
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
  chipIdle: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.outlineVariant },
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
  weatherEdit: { width: 44, height: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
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
    borderColor: colors.outlineVariant,
    backgroundColor: colors.card,
  },
  ctaIcon: { marginRight: 2 },
});
