import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useRouter } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Card, StatusBanner, colors, radius, spacing } from '@/ui';
import { garmentAssets } from './demoAssets.ts';
import type { SuggestionCard, SuggestionGarmentView } from './suggestionsModel.ts';
import { insufficientCopy, isDisplayableImagePath } from './suggestionsModel.ts';
import type { SuggestionsScreenState } from './useSuggestionsScreen.ts';
import { toMessage } from './useSuggestionsScreen.ts';
import type { WeatherUiState } from './useWhatToWear.ts';
import {
  allLooksShownCopy,
  cityLabel,
  creatingLooksCopy,
  formatObservedAt,
  possibleLookCount,
  weatherAdvice,
  weatherIcon,
  weatherTitle,
} from './whatToWearModel.ts';
import { t, tWord } from '../../i18n/translate';

type IconName = ComponentProps<typeof Ionicons>['name'];
type ReadyState = Extract<SuggestionsScreenState, { status: 'ready' }>;

const CATEGORY_ICONS: Record<SuggestionGarmentView['category'], IconName> = {
  top: 'shirt-outline',
  bottom: 'layers-outline',
  dress: 'woman-outline',
  outerwear: 'snow-outline',
  shoes: 'footsteps-outline',
  bag: 'bag-handle-outline',
  accessory: 'glasses-outline',
};

const WEATHER_ICONS: Record<ReturnType<typeof weatherIcon>, IconName> = {
  sunny: 'sunny',
  rainy: 'rainy',
  cloudy: 'cloudy',
};

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function GarmentThumb({ garment, uri }: { garment: SuggestionGarmentView; uri?: string }) {
  const [failed, setFailed] = useState(false);
  const local = garmentAssets[garment.id];
  // En live `imagePath` es una ruta privada: manda la URL firmada de la integración.
  const remote = isDisplayableImagePath(garment.imagePath) ? garment.imagePath : uri;
  const hasImage = !failed && (local !== undefined || remote !== undefined);
  return (
    <View style={styles.thumb}>
      {hasImage ? (
        <Image
          accessibilityLabel={t('Imagen de ') + garment.label}
          source={local !== undefined ? local : { uri: remote as string }}
          style={styles.thumbImage}
          resizeMode="contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <Ionicons name={CATEGORY_ICONS[garment.category]} size={24} color={colors.muted} />
      )}
    </View>
  );
}

function GarmentRow({ garment, uri }: { garment: SuggestionGarmentView; uri?: string }) {
  const detail = garment.colors.length
    ? garment.colors.map((color) => capitalize(tWord(color))).join(', ')
    : garment.label;
  return (
    <View style={styles.garmentRow}>
      <GarmentThumb garment={garment} uri={uri} />
      <View style={styles.garmentText}>
        <AppText variant="labelSm" tone="muted">
          {garment.label}
        </AppText>
        <AppText variant="bodyMd" numberOfLines={1}>
          {detail}
        </AppText>
      </View>
    </View>
  );
}

function WeatherLine({
  weather,
  city,
}: {
  weather: WeatherUiState;
  city: Parameters<typeof cityLabel>[0];
}) {
  const cityName = cityLabel(city) ?? t('tu ciudad');
  let icon: IconName = 'cloudy-outline';
  let title = t('Tiempo');
  let detail = '';

  if (weather.status === 'no-city') {
    title = t('Sin ciudad guardada');
    detail = t('Las propuestas se basan en la ocasión y en tu armario.');
  } else if (weather.status === 'loading') {
    title = t('Cargando tiempo…');
    detail = t('Consultando el tiempo para ') + cityName + '.';
  } else if (weather.status === 'error') {
    title = t('Tiempo no disponible');
    detail = t('Las propuestas se basan en la ocasión y en tu armario.');
    if (weather.fallback) {
      detail =
        t('Último dato: ') +
        Math.round(weather.fallback.weather.temperatureC) +
        '°C · ' +
        weatherTitle(weather.fallback.weather) +
        t('. Las propuestas pueden no reflejarlo.');
    }
  } else {
    icon = WEATHER_ICONS[weatherIcon(weather.weather)];
    title = Math.round(weather.weather.temperatureC) + '°C · ' + weatherTitle(weather.weather);
    detail =
      (cityLabel(weather.weather.city) ?? cityName) + ' · ' + weatherAdvice(weather.weather);
    if (weather.source === 'cache') detail += t(' · último dato ') + formatObservedAt(weather.fetchedAt);
  }

  return (
    <Card tone="tint" style={styles.weatherCard}>
      <View style={styles.weatherIcon}>
        <Ionicons name={icon} size={22} color={colors.ink} />
      </View>
      <View style={styles.weatherBody}>
        <AppText variant="titleMd" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="bodySm" tone="muted">
          {detail}
        </AppText>
      </View>
    </Card>
  );
}

function ScreenHeading({ state }: { state: ReadyState }) {
  return (
    <View style={styles.heading}>
      <AppText variant="bodyMd" tone="muted">
        {t('Generador de looks')}
      </AppText>
      <AppText variant="displayLgMobile" accessibilityRole="header">
        {t('Tus propuestas')}
      </AppText>
      <AppText variant="bodyMd" tone="muted">
        {t('Ocasión:')} {tWord(state.context.occasion.label)} {t('· Ánimo:')} {tWord(state.context.mood.label)}
      </AppText>
    </View>
  );
}

function LookCard({
  card,
  saving,
  disabled,
  images,
  onSelect,
}: {
  card: SuggestionCard;
  saving: boolean;
  disabled: boolean;
  images: Record<string, string>;
  onSelect: (card: SuggestionCard) => void;
}) {
  return (
    <Card style={styles.lookCard}>
      <View style={styles.lookHeader}>
        <View style={styles.lookBadge}>
          <AppText variant="labelSm">Look {card.index + 1}</AppText>
        </View>
        <View style={styles.lookHeaderText}>
          <AppText variant="titleMd" numberOfLines={1}>
            {card.title}
          </AppText>
          <AppText variant="bodySm" tone="muted" numberOfLines={1}>
            {card.occasion} · {card.mood}
          </AppText>
        </View>
      </View>

      <View style={styles.garmentList}>
        {card.garments.map((garment) => (
          <GarmentRow key={garment.id} garment={garment} uri={images[garment.id]} />
        ))}
      </View>

      <View style={styles.why}>
        <AppText variant="labelMd">{t('Por qué funciona')}</AppText>
        <AppText variant="bodySm" tone="muted">
          {card.explanation}
        </AppText>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Ver outfit: ') + card.title}
        accessibilityState={{ disabled, busy: saving }}
        disabled={disabled}
        onPress={() => onSelect(card)}
        style={[styles.selectButton, disabled && !saving ? styles.buttonDisabled : null]}
      >
        {saving ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <Ionicons name="eye-outline" size={20} color={colors.onPrimary} />
        )}
        <AppText variant="labelLg" tone="onPrimary">
          {saving ? t('Guardando…') : t('Ver outfit')}
        </AppText>
      </Pressable>
    </Card>
  );
}

function LinkButton({
  label,
  href,
  primary = false,
  icon,
}: {
  label: string;
  href: '/what-to-wear' | '/garments/new';
  primary?: boolean;
  icon?: IconName;
}) {
  return (
    <Link href={href} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        style={primary ? styles.primaryLink : styles.secondaryButton}
      >
        {icon ? (
          <Ionicons name={icon} size={20} color={primary ? colors.onPrimary : colors.ink} />
        ) : null}
        <AppText variant={primary ? 'labelLg' : 'labelMd'} tone={primary ? 'onPrimary' : 'ink'}>
          {label}
        </AppText>
      </Pressable>
    </Link>
  );
}

export function SuggestionsScreenView({ state }: { state: ReadyState }) {
  const router = useRouter();
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { outcome, context, regenerating } = state;
  const insufficient =
    outcome.status === 'insufficient'
      ? insufficientCopy(outcome.reason, outcome.message)
      : null;
  const possibleLooks = possibleLookCount(context.garments);
  // Every combination is already on screen: regenerating would only repeat the same looks.
  const allLooksShown =
    outcome.status === 'ready' && state.cards.length > 0 && state.cards.length >= possibleLooks;
  const fallbackHasWeather =
    context.weather.status === 'ready' ||
    (context.weather.status === 'error' && context.weather.fallback !== undefined);

  async function selectCard(card: SuggestionCard) {
    if (savingKey !== null || regenerating) return;
    setSavingKey(card.key);
    setSaveError(null);
    try {
      const saved = await state.saveSuggestion(card);
      setSavingKey(null);
      router.push({ pathname: '/outfits/[id]', params: { id: saved.id } });
    } catch (error) {
      setSavingKey(null);
      setSaveError(toMessage(error));
    }
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.inner}>
        <ScreenHeading state={state} />

        {state.mode === 'fixture' ? (
          <StatusBanner
            tone="info"
            title="Demo"
            message={t('Datos de ejemplo para probar el flujo sin depender de otros módulos.')}
          />
        ) : null}

        <WeatherLine weather={context.weather} city={context.profile?.city ?? null} />

        {outcome.status === 'insufficient' && insufficient ? (
          <View style={styles.sectionGap}>
            <StatusBanner
              tone={outcome.reason === 'no-combinations' ? 'warning' : 'error'}
              title={insufficient.title}
              message={insufficient.message}
            />
            <View style={styles.footerLinks}>
              <LinkButton label={t('Añadir prenda')} href="/garments/new" primary icon="add-outline" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Actualizar propuestas')}
                onPress={state.retry}
                style={styles.secondaryButton}
              >
                <Ionicons name="refresh" size={18} color={colors.ink} />
                <AppText variant="labelMd">{t('Actualizar propuestas')}</AppText>
              </Pressable>
              <LinkButton label={t('Cambiar ocasión')} href="/what-to-wear" />
            </View>
          </View>
        ) : null}

        {outcome.status === 'error' ? (
          <View style={styles.sectionGap}>
            <StatusBanner
              tone="error"
              title={t('No se han podido generar propuestas')}
              message={outcome.message}
              actionLabel={regenerating ? undefined : t('Reintentar')}
              onAction={regenerating ? undefined : state.regenerate}
            />
            {regenerating ? (
              <View style={styles.inlineLoading}>
                <ActivityIndicator color={colors.ink} />
                <AppText variant="bodySm" tone="muted">
                  {t('Reintentando…')}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}

        {outcome.status === 'ready' ? (
          <View style={styles.sectionGap}>
            {outcome.source === 'fallback' ? (
              <StatusBanner
                tone="warning"
                title={t('Propuestas de respaldo')}
                message={
                  (fallbackHasWeather
                    ? t('La IA no está disponible ahora mismo. Te mostramos combinaciones creadas con tu armario y el tiempo.')
                    : t('La IA no está disponible ahora mismo. Te mostramos combinaciones creadas con tu armario y la ocasión.')) +
                  t(' Puedes pulsar Regenerar para intentarlo de nuevo.')
                }
              />
            ) : null}
            {saveError ? (
              <StatusBanner
                tone="error"
                title={t('No se ha podido guardar el outfit')}
                message={saveError}
              />
            ) : null}
            {state.cards.map((card) => (
              <LookCard
                key={card.key}
                card={card}
                saving={savingKey === card.key}
                disabled={savingKey !== null || regenerating}
                images={state.garmentImages}
                onSelect={selectCard}
              />
            ))}
            {allLooksShown ? (
              <StatusBanner
                tone="info"
                title={t('No hay más combinaciones')}
                message={allLooksShownCopy(possibleLooks)}
              />
            ) : null}
          </View>
        ) : null}

        {allLooksShown ? (
          <LinkButton label={t('Añadir prenda')} href="/garments/new" primary icon="add-outline" />
        ) : null}

        {outcome.status === 'ready' && !allLooksShown ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Regenerar propuestas')}
            accessibilityState={{ disabled: regenerating, busy: regenerating }}
            disabled={regenerating}
            onPress={state.regenerate}
            style={[styles.primaryButton, regenerating ? styles.buttonDisabled : null]}
          >
            {regenerating ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Ionicons name="refresh" size={20} color={colors.onPrimary} />
            )}
            <AppText variant="labelLg" tone="onPrimary">
              {regenerating ? t('Regenerando…') : t('Regenerar')}
            </AppText>
          </Pressable>
        ) : null}

        {outcome.status !== 'insufficient' ? (
          <View style={styles.footerLinks}>
            <LinkButton label={t('Cambiar ocasión')} href="/what-to-wear" />
            {allLooksShown ? null : <LinkButton label={t('Añadir prenda')} href="/garments/new" />}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

export function SuggestionsLoading({ looks }: { looks?: number }) {
  return (
    <View style={[styles.page, { padding: spacing.page }]}>
      <View style={[styles.inner, { gap: spacing.lg }]}>
        <View style={styles.heading}>
          <AppText variant="bodyMd" tone="muted">
            {t('Generador de looks')}
          </AppText>
          <AppText variant="displayLgMobile" accessibilityRole="header">
            {t('Tus propuestas')}
          </AppText>
        </View>
        <Card tone="tint" style={styles.loadingCard}>
          <ActivityIndicator color={colors.ink} />
          {/* Sin el armario cargado aún no se promete ningún número de looks. */}
          <AppText variant="titleMd">
            {looks !== undefined ? creatingLooksCopy(looks) : t('Preparando tus looks…')}
          </AppText>
          <AppText variant="bodySm" tone="muted" style={{ textAlign: 'center' }}>
            {t('Combinamos las prendas de tu armario con la ocasión y el tiempo.')}
          </AppText>
        </Card>
        {looks !== undefined
          ? Array.from({ length: looks }, (_, slot) => (
              <Card key={slot} style={styles.skeletonCard}>
                <View style={styles.skeletonBadge} />
                <View style={styles.skeletonLine} />
                <View style={[styles.skeletonLine, styles.skeletonLineShort]} />
              </Card>
            ))
          : null}
      </View>
    </View>
  );
}

export function SuggestionsLoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <View style={[styles.page, { padding: spacing.page }]}>
      <View style={[styles.inner, { gap: spacing.lg }]}>
        <View style={styles.heading}>
          <AppText variant="bodyMd" tone="muted">
            {t('Generador de looks')}
          </AppText>
          <AppText variant="displayLgMobile" accessibilityRole="header">
            {t('Tus propuestas')}
          </AppText>
        </View>
        <StatusBanner
          tone="error"
          title={t('No se han podido cargar tus datos')}
          message={message}
          actionLabel={t('Reintentar')}
          onAction={onRetry}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  content: { padding: spacing.page, paddingBottom: spacing.section },
  inner: { width: '100%', maxWidth: 840, alignSelf: 'center', gap: spacing.lg },
  heading: { gap: spacing.xs },
  weatherCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.bento,
    padding: spacing.md,
  },
  weatherIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weatherBody: { flex: 1, gap: 2 },
  sectionGap: { gap: spacing.md },
  lookCard: { gap: spacing.md },
  lookHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.bento },
  lookBadge: {
    paddingHorizontal: spacing.bento,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.tint,
  },
  lookHeaderText: { flex: 1, gap: 2 },
  garmentList: { gap: spacing.sm },
  garmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.bento,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: { width: '100%', height: '100%' },
  garmentText: { flex: 1, gap: 1 },
  why: {
    gap: spacing.xs,
    padding: spacing.bento,
    borderRadius: radius.md,
    backgroundColor: colors.tint,
  },
  selectButton: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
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
  primaryLink: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  secondaryButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.card,
    alignSelf: 'flex-start',
  },
  buttonDisabled: { opacity: 0.55 },
  footerLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  inlineLoading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  loadingCard: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  skeletonCard: { gap: spacing.sm },
  skeletonBadge: {
    width: 64,
    height: 22,
    borderRadius: radius.full,
    backgroundColor: colors.outlineVariant,
  },
  skeletonLine: {
    height: 14,
    borderRadius: radius.sm,
    backgroundColor: colors.outlineVariant,
    opacity: 0.7,
  },
  skeletonLineShort: { width: '60%' },
});
