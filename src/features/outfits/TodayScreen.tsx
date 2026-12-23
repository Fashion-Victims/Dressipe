import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { AppText, Card, Chip, StatusBanner, colors, radius, spacing } from '@/ui';
import { CATEGORY_LABELS, type GarmentRef } from '../../contracts/outfits/index.ts';
import { garmentAssets } from './outfitDetailAssets.ts';
import {
  capitalize,
  colorsLabel,
  isDisplayableImagePath,
  wornCountLabel,
} from './outfitDetailModel.ts';
import {
  cityLabel,
  formatObservedAt,
  forgottenGarments,
  greetingForHour,
  outfitCoverGarmentId,
  weatherSummary,
  type TodayWeatherState,
} from './todayModel.ts';
import type { TodayData, TodayLook } from './useTodayScreen.ts';

function CtaLink({ label, href, primary = true }: { label: string; href: '/what-to-wear' | '/garments/new' | '/profile'; primary?: boolean }) {
  // NativeWind ignores style callbacks on native; track pressed state explicitly.
  const [pressed, setPressed] = useState(false);
  return (
    <Link href={href} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={{
          minHeight: 48,
          paddingHorizontal: 22,
          paddingVertical: 12,
          borderRadius: 999,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: primary ? colors.primary : colors.card,
          borderWidth: 1.5,
          borderColor: primary ? colors.primary : colors.outlineVariant,
          opacity: pressed ? 0.85 : 1,
          alignSelf: 'flex-start',
        }}
      >
        <AppText variant="labelMd" tone={primary ? 'onPrimary' : 'ink'}>{label}</AppText>
      </Pressable>
    </Link>
  );
}

function WeatherCard({ weather, cityName }: { weather: TodayWeatherState; cityName: string | null }) {
  if (weather.status === 'no-city') {
    return (
      <Card style={{ gap: spacing.sm, flex: 1, minWidth: 260 }}>
        <AppText variant="labelMd" tone="muted">Tiempo de hoy</AppText>
        <AppText variant="titleMd">Sin ciudad guardada</AppText>
        <AppText variant="bodySm" tone="muted">Añade tu ciudad en el perfil para ver el tiempo real y afinar las propuestas.</AppText>
        <CtaLink label="Añadir ciudad" href="/profile" />
      </Card>
    );
  }
  if (weather.status === 'loading') {
    return (
      <Card style={{ gap: spacing.sm, flex: 1, minWidth: 260 }}>
        <AppText variant="labelMd" tone="muted">Tiempo de hoy</AppText>
        <AppText variant="titleMd">Cargando tiempo…</AppText>
        <AppText variant="bodySm" tone="muted">Consultando el tiempo para {cityName ?? 'tu ciudad'}.</AppText>
      </Card>
    );
  }
  if (weather.status === 'error') {
    const fallback = weather.fallback;
    return (
      <Card style={{ gap: spacing.sm, flex: 1, minWidth: 260 }}>
        <AppText variant="labelMd" tone="muted">Tiempo de hoy</AppText>
        <AppText variant="titleMd">Tiempo no disponible</AppText>
        <AppText variant="bodySm" tone="muted">{weather.message}</AppText>
        {fallback ? (
          <View style={{ gap: 2 }}>
            <AppText variant="bodyMd">{weatherSummary(fallback.weather)}</AppText>
            <AppText variant="bodySm" tone="muted">Último dato: {formatObservedAt(fallback.fetchedAt)}</AppText>
          </View>
        ) : (
          <AppText variant="bodySm" tone="muted">Puedes seguir eligiendo qué ponerte sin el dato de tiempo.</AppText>
        )}
      </Card>
    );
  }
  return (
    <Card style={{ gap: spacing.sm, flex: 1, minWidth: 260 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="labelMd" tone="muted">Tiempo de hoy</AppText>
          <AppText variant="headlineMd">{Math.round(weather.weather.temperatureC)}°C</AppText>
          <AppText variant="bodyMd">{weatherSummary(weather.weather)}</AppText>
          <AppText variant="bodySm" tone="muted">
            {cityLabel(weather.weather.city) ?? cityName}
            {weather.source === 'cache' ? ` · último dato ${formatObservedAt(weather.fetchedAt)}` : ''}
          </AppText>
        </View>
        <View style={styles.weatherIcon}>
          <Ionicons name="partly-sunny-outline" size={28} color={colors.onPrimary} />
        </View>
      </View>
    </Card>
  );
}

/** Último look del lookbook: una imagen por prenda probada, deslizable y con pastillas. */
function LookCarouselCard({ data, look }: { data: TodayData; look: TodayLook }) {
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const source = look.outfitId ? data.outfits.find((outfit) => outfit.id === look.outfitId) : undefined;
  const wears = source?.wornCount ?? 0;
  const labelFor = (garmentId: string, position: number) => {
    const garment = data.garments.find((item) => item.id === garmentId);
    return garment ? CATEGORY_LABELS[garment.category] : 'Prenda ' + (position + 1);
  };
  const goTo = (next: number) => {
    setIndex(next);
    scroller.current?.scrollTo({ x: next * width, animated: true });
  };
  return (
    <Card style={{ gap: spacing.sm, flex: 1, minWidth: 260 }}>
      <AppText variant="labelMd" tone="muted">Último look</AppText>
      <View
        style={[styles.carousel, styles.thumbEmpty]}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {width > 0 ? (
          <ScrollView
            ref={scroller}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(event) =>
              setIndex(Math.round(event.nativeEvent.contentOffset.x / width))
            }
          >
            {look.images.map((image, position) => (
              <Image
                key={image.garmentId + position}
                accessibilityLabel={look.name + ': ' + labelFor(image.garmentId, position)}
                source={{ uri: image.uri }}
                style={{ width, height: '100%' }}
                resizeMode="contain"
              />
            ))}
          </ScrollView>
        ) : null}
      </View>
      {look.images.length > 1 ? (
        <View style={styles.lookPills}>
          {look.images.map((image, position) => (
            <Chip
              key={image.garmentId + position}
              label={labelFor(image.garmentId, position)}
              selected={index === position}
              onPress={() => goTo(position)}
            />
          ))}
        </View>
      ) : null}
      <AppText variant="titleMd">{look.name}</AppText>
      <AppText variant="bodySm" tone="muted">
        {look.images.length} {look.images.length === 1 ? 'prenda' : 'prendas'} · {wears}{' '}
        {wears === 1 ? 'uso registrado' : 'usos registrados'}
      </AppText>
      <Link href={{ pathname: '/lookbook/[id]', params: { id: look.id } }} asChild>
        <Pressable accessibilityRole="button" style={styles.inlineLink}>
          <AppText variant="labelMd" tone="onPrimary">Ver look</AppText>
          <Ionicons name="chevron-forward" size={16} color={colors.onPrimary} />
        </Pressable>
      </Link>
    </Card>
  );
}

function LastLookCard({ data }: { data: TodayData }) {
  if (data.latestLook && data.latestLook.images.length > 0) {
    return <LookCarouselCard data={data} look={data.latestLook} />;
  }
  const outfit = data.lastLook;
  const coverId = outfitCoverGarmentId(outfit);
  const cover = coverId ? data.garments.find((garment) => garment.id === coverId) : undefined;
  const localCover = coverId ? garmentAssets[coverId] : undefined;
  const remoteCover =
    cover && isDisplayableImagePath(cover.imagePath) ? cover.imagePath : data.lastLookCover;
  return (
    <Card style={{ gap: spacing.sm, flex: 1, minWidth: 260 }}>
      <AppText variant="labelMd" tone="muted">Último look</AppText>
      {outfit ? (
        <>
          <View style={[styles.thumb, styles.thumbEmpty]}>
            {localCover !== undefined || remoteCover !== undefined ? (
              <Image
                accessibilityLabel="Imagen del último look"
                source={localCover !== undefined ? localCover : { uri: remoteCover as string }}
                style={styles.thumbImage}
                resizeMode="cover"
              />
            ) : (
              <Ionicons name="shirt-outline" size={28} color={colors.muted} />
            )}
          </View>
          <AppText variant="titleMd">{outfit.occasion || 'Look guardado'}</AppText>
          <AppText variant="bodySm" tone="muted">{outfit.garmentIds.length} prendas · {outfit.wornCount ?? 0} usos registrados</AppText>
          <Link href={{ pathname: '/outfits/[id]', params: { id: outfit.id } }} asChild>
            <Pressable accessibilityRole="button" style={styles.inlineLink}>
              <AppText variant="labelMd" tone="onPrimary">Ver detalle</AppText>
              <Ionicons name="chevron-forward" size={16} color={colors.onPrimary} />
            </Pressable>
          </Link>
        </>
      ) : (
        <>
          <View style={[styles.thumb, styles.thumbEmpty]}>
            <Ionicons name="sparkles-outline" size={28} color={colors.muted} />
          </View>
          <AppText variant="bodySm" tone="muted">Cuando guardes un outfit, aparecerá aquí.</AppText>
        </>
      )}
    </Card>
  );
}

function StatCard({ data }: { data: TodayData }) {
  const { stats } = data;
  return (
    <Card style={{ gap: spacing.sm, flex: 1, minWidth: 260 }}>
      <AppText variant="labelMd" tone="muted">Impacto real</AppText>
      <AppText variant="headlineMd">{stats.totalWears}</AppText>
      <AppText variant="bodySm" tone="muted">usos registrados en tus outfits</AppText>
      <View style={styles.statRow}>
        <View style={styles.statPill}>
          <AppText variant="titleMd">{stats.outfits}</AppText>
          <AppText variant="bodySm" tone="muted">outfits</AppText>
        </View>
        <View style={styles.statPill}>
          <AppText variant="titleMd">{data.wardrobeCount}</AppText>
          <AppText variant="bodySm" tone="muted">prendas listas</AppText>
        </View>
      </View>
      {stats.mostWorn ? (
        <AppText variant="bodySm" tone="muted">Más usado: {stats.mostWorn.outfit.occasion || 'Outfit'} ({stats.mostWorn.count} usos)</AppText>
      ) : (
        <AppText variant="bodySm" tone="muted">Aún no hay usos registrados. Cuando marques un look como usado, lo verás aquí.</AppText>
      )}
    </Card>
  );
}

function RediscoveredCard({ count }: { count: number }) {
  return (
    <Card style={{ gap: spacing.sm, flex: 1, minWidth: 260 }}>
      <View style={styles.rediscoveredIcon}>
        <Ionicons name="leaf-outline" size={24} color={colors.ink} />
      </View>
      <AppText variant="headlineMd">{count}</AppText>
      <AppText variant="bodySm" tone="muted">
        {count === 0
          ? 'Nada olvidado: todo tu armario se usa en tus looks.'
          : count === 1
            ? 'prenda redescubierta en tu armario'
            : 'prendas redescubiertas en tu armario'}
      </AppText>
    </Card>
  );
}

function ForgottenSection({ garments }: { garments: GarmentRef[] }) {
  if (garments.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <AppText variant="headlineMd" accessibilityRole="header">
          Olvidado en tu armario
        </AppText>
        <Link href="/wardrobe" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Ver todo el armario" style={styles.seeAll}>
            <AppText variant="labelMd" tone="muted">Ver todo</AppText>
          </Pressable>
        </Link>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.hScroll}
      >
        {garments.map((garment) => {
          const local = garmentAssets[garment.id];
          const remote = isDisplayableImagePath(garment.imagePath) ? garment.imagePath : undefined;
          const title = garment.name || capitalize(CATEGORY_LABELS[garment.category]);
          const meta = [
            garment.name ? capitalize(CATEGORY_LABELS[garment.category]) : '',
            colorsLabel(garment.colors),
            garment.wornCount !== undefined ? wornCountLabel(garment.wornCount) : '',
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <Card key={garment.id} style={styles.forgottenCard}>
              <View style={styles.forgottenImage}>
                {local !== undefined || remote !== undefined ? (
                  <Image
                    accessibilityLabel={'Imagen de ' + title}
                    source={local !== undefined ? local : { uri: remote as string }}
                    style={styles.forgottenImageFile}
                    resizeMode="contain"
                  />
                ) : (
                  <Ionicons name="shirt-outline" size={28} color={colors.muted} />
                )}
              </View>
              <AppText variant="labelMd" numberOfLines={1}>
                {title}
              </AppText>
              <AppText variant="bodySm" tone="muted" numberOfLines={2}>
                {meta}
              </AppText>
            </Card>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function TodayScreenView({ data, mode }: { data: TodayData; mode: 'fixture' | 'live' }) {
  const greeting = greetingForHour(new Date().getHours());
  const name = data.profile?.name;
  const cityName = cityLabel(data.profile?.city);
  const emptyWardrobe = data.wardrobeCount === 0;
  const forgotten = forgottenGarments(data.garments, data.outfits);

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.inner}>
        <View style={{ gap: 4 }}>
          <AppText variant="bodyMd" tone="muted">{greeting}{name ? `, ${name}` : ''}</AppText>
          <AppText variant="headlineMd" accessibilityRole="header">¿Qué me pongo hoy?</AppText>
          {cityName ? <AppText variant="bodySm" tone="muted">{cityName}</AppText> : null}
        </View>

        {mode === 'fixture' ? <StatusBanner tone="info" title="Demo" message={'Datos de ejemplo. El modo real usa tu sesión y Open\u2011Meteo.'} /> : null}

        <View style={styles.row}>
          <WeatherCard weather={data.weather} cityName={cityName} />
          <RediscoveredCard count={forgotten.length} />
        </View>

        <Card style={styles.ctaCard}>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="labelMd" tone="muted">¿Qué me pongo?</AppText>
            <AppText variant="titleMd">Una propuesta para hoy</AppText>
            <AppText variant="bodySm" tone="muted">
              {emptyWardrobe
                ? 'Primero añade alguna prenda para poder combinar looks.'
                : 'Elige ocasión y te proponemos combinaciones con tu armario.'}
            </AppText>
          </View>
          <View style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
            <CtaLink label={emptyWardrobe ? 'Añadir prenda' : '¿Qué me pongo?'} href={emptyWardrobe ? '/garments/new' : '/what-to-wear'} />
            {!emptyWardrobe ? (
              <Link href="/garments/new" asChild>
                <Pressable accessibilityRole="button" style={styles.inlineLink}>
                  <AppText variant="labelMd" tone="onPrimary">Añadir prenda</AppText>
                </Pressable>
              </Link>
            ) : null}
          </View>
        </Card>

        <ForgottenSection garments={forgotten} />

        <View style={styles.row}>
          <LastLookCard data={data} />
          <StatCard data={data} />
        </View>
      </View>
    </ScrollView>
  );
}

export function TodayLoading() {
  return (
    <View style={[styles.page, { padding: spacing.page, gap: spacing.md }]}>
      <AppText variant="headlineMd">¿Qué me pongo hoy?</AppText>
      <Card><AppText variant="bodyMd" tone="muted">Cargando tu portada…</AppText></Card>
    </View>
  );
}

export function TodayError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={[styles.page, { padding: spacing.page, gap: spacing.md }]}>
      <AppText variant="headlineMd">¿Qué me pongo hoy?</AppText>
      <StatusBanner tone="error" title="No se ha podido cargar" message={message} actionLabel="Reintentar" onAction={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  content: { padding: spacing.page, paddingBottom: 48 },
  inner: { width: '100%', maxWidth: 840, alignSelf: 'center', gap: spacing.md },
  ctaCard: { gap: spacing.md, backgroundColor: colors.tint },
  row: { flexDirection: 'row', gap: spacing.bento, flexWrap: 'wrap' },
  section: { gap: spacing.bento },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  seeAll: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.xs },
  hScroll: { gap: spacing.bento, paddingRight: spacing.page },
  forgottenCard: { width: 176, gap: spacing.sm },
  forgottenImage: {
    width: '100%',
    height: 120,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  forgottenImageFile: { width: '100%', height: '100%' },
  rediscoveredIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weatherIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: { width: '100%', height: 140, borderRadius: radius.md, backgroundColor: colors.surface },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  thumbImage: { width: '100%', height: '100%' },
  carousel: { width: '100%', height: 220, borderRadius: radius.md, backgroundColor: colors.surface },
  lookPills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  inlineLink: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  statRow: { flexDirection: 'row', gap: spacing.lg },
  statPill: { gap: 2 },
});
