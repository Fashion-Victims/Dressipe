// Portada «Hoy» (pantalla 4): misma estructura que la maqueta de Stitch `today/code.html`.
// Cabecera (saludo + «Hoy» + avatar) · fila bento 7/5 (tiempo + redescubiertas) · botón grande
// «¿Qué me pongo hoy?» · «Olvidado en tu armario» · «Último look guardado» · «Impacto real».
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Link } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StatusBanner, colors, radius, spacing } from '@/ui';
import { CATEGORY_LABELS, type GarmentRef, type OutfitRef } from '../../contracts/outfits/index.ts';
import { isCold, isWarm, weatherLabel } from '../../contracts/weather/index.ts';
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
  type TodayWeatherState,
} from './todayModel.ts';
import type { TodayData, TodayLook } from './useTodayScreen.ts';
import { t, tWord } from '../../i18n/translate';

const SHADOW = {
  shadowColor: colors.ink,
  shadowOpacity: 0.08,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 8 },
  elevation: 3,
} as const;

/** «Guardado hoy», «Guardado ayer» o «Guardado hace 3 días». */
export function savedAgoLabel(createdAt: string | undefined, now: Date = new Date()): string | null {
  if (!createdAt) return null;
  const saved = new Date(createdAt);
  if (Number.isNaN(saved.getTime())) return null;
  const startOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.max(0, Math.round((startOf(now) - startOf(saved)) / 86_400_000));
  if (days === 0) return t('Guardado hoy');
  if (days === 1) return t('Guardado ayer');
  return t('Guardado hace {days} días', { days });
}

/** Etiqueta corta de la temperatura, como «Mild» en la maqueta. */
function temperatureChip(weather: Parameters<typeof isCold>[0]): string {
  if (isCold(weather)) return t('Frío');
  if (isWarm(weather)) return t('Calor');
  return t('Templado');
}

function Avatar({ name, uri }: { name?: string; uri?: string }) {
  const [failed, setFailed] = useState(false);
  const initial = (name?.trim()[0] ?? '').toUpperCase();
  return (
    <Link href="/profile" asChild>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Abrir perfil')} style={styles.avatar}>
        {uri && !failed ? (
          <Image
            source={{ uri }}
            accessibilityIgnoresInvertColors
            style={styles.avatarImage}
            onError={() => setFailed(true)}
          />
        ) : initial ? (
          <AppText variant="titleMd">{initial}</AppText>
        ) : (
          <Ionicons name="person-outline" size={22} color={colors.ink} />
        )}
      </Pressable>
    </Link>
  );
}

function WeatherCard({ weather, cityName }: { weather: TodayWeatherState; cityName: string | null }) {
  const icon = (
    <View style={styles.iconBubble}>
      <MaterialCommunityIcons name="weather-partly-cloudy" size={20} color={colors.ink} />
    </View>
  );
  if (weather.status === 'no-city') {
    return (
      <Link href="/profile" asChild>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Añadir ciudad en el perfil para ver el tiempo')}
          style={StyleSheet.flatten([styles.bento, styles.bentoWeather])}
        >
          {icon}
          <View style={{ gap: 2 }}>
            <AppText variant="titleMd">{t('Añade tu ciudad')}</AppText>
            <AppText variant="bodySm" tone="muted">{t('Para ver el tiempo de hoy')}</AppText>
          </View>
        </Pressable>
      </Link>
    );
  }
  if (weather.status === 'loading') {
    return (
      <View style={[styles.bento, styles.bentoWeather]}>
        {icon}
        <AppText variant="bodySm" tone="muted">{t('Cargando tiempo…')}</AppText>
      </View>
    );
  }
  if (weather.status === 'error') {
    const fallback = weather.fallback;
    return (
      <View style={[styles.bento, styles.bentoWeather]} accessibilityLabel={t('Tiempo no disponible. ') + t(weather.message)}>
        {icon}
        {fallback ? (
          <View style={{ gap: 2 }}>
            <AppText variant="headlineLgMobile">{Math.round(fallback.weather.temperatureC)}°C</AppText>
            <AppText variant="bodySm" tone="muted">{t('Último dato')} {formatObservedAt(fallback.fetchedAt)}</AppText>
          </View>
        ) : (
          <View style={{ gap: 2 }}>
            <AppText variant="titleMd">{t('Tiempo no disponible')}</AppText>
            <AppText variant="bodySm" tone="muted">{t('Puedes elegir sin el tiempo.')}</AppText>
          </View>
        )}
      </View>
    );
  }
  const city = weather.weather.city?.name ?? cityName;
  return (
    <View style={[styles.bento, styles.bentoWeather]}>
      <View style={styles.bentoTop}>
        {icon}
        <View style={styles.tempChip}>
          <View style={styles.tempDot} />
          <AppText variant="labelSm" tone="muted">{temperatureChip(weather.weather)}</AppText>
        </View>
      </View>
      <View style={{ gap: 2 }}>
        <AppText variant="headlineLgMobile">{Math.round(weather.weather.temperatureC)}°C</AppText>
        <AppText variant="bodySm" tone="muted" numberOfLines={2}>
          {[city, t(weatherLabel(weather.weather.weatherCode))].filter(Boolean).join(' · ')}
          {weather.source === 'cache' ? ' · ' + formatObservedAt(weather.fetchedAt) : ''}
        </AppText>
      </View>
    </View>
  );
}

function RediscoveredCard({ count }: { count: number }) {
  return (
    <View style={[styles.bento, styles.bentoStat]}>
      <View style={[styles.iconBubble, { backgroundColor: colors.card }]}>
        <MaterialIcons name="eco" size={20} color={colors.jasmineGreen} />
      </View>
      <View style={{ gap: 2 }}>
        <AppText variant="headlineLgMobile">{count}</AppText>
        <AppText variant="bodySm" tone="muted">
          {count === 1 ? t('prenda redescubierta') : t('prendas redescubiertas')}
        </AppText>
      </View>
    </View>
  );
}

function PrimaryAction({ emptyWardrobe }: { emptyWardrobe: boolean }) {
  // NativeWind ignores style callbacks on native; track pressed state explicitly.
  const [pressed, setPressed] = useState(false);
  const label = emptyWardrobe ? t('Añade tu primera prenda') : t('¿Qué me pongo hoy?');
  return (
    <Link href={emptyWardrobe ? '/garments/new' : '/what-to-wear'} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        // Link asChild needs one flat style object on web (an array breaks the anchor).
        style={StyleSheet.flatten([styles.primaryAction, { opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }])}
      >
        <MaterialIcons name={emptyWardrobe ? 'add' : 'auto-awesome'} size={20} color={colors.onPrimary} />
        <AppText variant="labelLg" tone="onPrimary">{label}</AppText>
      </Pressable>
    </Link>
  );
}

function SectionHeader({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <AppText variant="headlineMd" accessibilityRole="header">{title}</AppText>
      {aside}
    </View>
  );
}

function ForgottenSection({ garments, images }: { garments: GarmentRef[]; images: Record<string, string> }) {
  if (garments.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionHeader
        title={t('Olvidado en tu armario')}
        aside={
          <Link href="/wardrobe" asChild>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Ver todo el armario')} style={styles.seeAll}>
              <AppText variant="labelMd" tone="muted">{t('Ver todo')}</AppText>
            </Pressable>
          </Link>
        }
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.hScroll}
      >
        {garments.map((garment) => {
          const local = garmentAssets[garment.id];
          const remote = isDisplayableImagePath(garment.imagePath) ? garment.imagePath : images[garment.id];
          const title = tWord(garment.name ?? '') || capitalize(tWord(CATEGORY_LABELS[garment.category]));
          const meta = [
            garment.name ? capitalize(tWord(CATEGORY_LABELS[garment.category])) : '',
            colorsLabel(garment.colors),
            garment.wornCount !== undefined ? wornCountLabel(garment.wornCount) : '',
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <Link
              key={garment.id}
              href={{ pathname: '/garments/[id]', params: { id: garment.id } }}
              asChild
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Abrir detalle de ') + title}
                // Link asChild needs one flat style object on web (an array breaks the anchor).
                style={StyleSheet.flatten([styles.forgottenCard, { minHeight: 44 }])}
              >
                <View style={styles.forgottenImage}>
                  {local !== undefined || remote !== undefined ? (
                    <Image
                      accessibilityLabel={t('Imagen de ') + title}
                      source={local !== undefined ? local : { uri: remote as string }}
                      style={styles.fill}
                      resizeMode="contain"
                    />
                  ) : (
                    <Ionicons name="shirt-outline" size={28} color={colors.muted} />
                  )}
                </View>
                <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <View style={styles.dotActive} />
                </View>
                <View style={styles.cardText}>
                  <AppText variant="titleMd" numberOfLines={1}>{title}</AppText>
                  <AppText variant="bodySm" tone="muted" numberOfLines={2}>{meta}</AppText>
                </View>
              </Pressable>
            </Link>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Imagen grande con la esquina recortada que sostiene el botón redondo (como el corazón de la maqueta). */
function HeroFrame({
  children,
  href,
  actionLabel,
}: {
  children: ReactNode;
  href: { pathname: '/lookbook/[id]' | '/outfits/[id]'; params: { id: string } };
  actionLabel: string;
}) {
  return (
    <View style={styles.hero}>
      {children}
      <View style={styles.cutout}>
        {/* Esquinas cóncavas de la maqueta: un anillo blanco recortado a 24 × 24. */}
        <View style={[styles.concave, { right: 0, top: -24 }]} pointerEvents="none">
          <View style={styles.concaveRing} />
        </View>
        <View style={[styles.concave, { left: -24, bottom: 0 }]} pointerEvents="none">
          <View style={styles.concaveRing} />
        </View>
        <Link href={href} asChild>
          <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} style={styles.heroButton}>
            <MaterialIcons name="favorite" size={20} color={colors.card} />
          </Pressable>
        </Link>
      </View>
    </View>
  );
}

export function outfitSubtitle(
  outfit: OutfitRef | undefined,
  pieces: number,
  withOccasion = true,
): string {
  const occasion = withOccasion && outfit?.occasion ? capitalize(tWord(outfit.occasion)) : '';
  const wears = outfit?.wornCount ?? 0;
  return [
    occasion,
    t(pieces === 1 ? '1 prenda de tu armario' : '{count} prendas de tu armario', { count: pieces }),
    t(wears === 1 ? '1 uso registrado' : '{count} usos registrados', { count: wears }),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Tarjeta flotante de la maqueta: miniatura, nombre, usos y flecha al detalle de la prenda. */
function GarmentPopover({ garment, label, image }: { garment: GarmentRef; label: string; image?: string }) {
  const local = garmentAssets[garment.id];
  const remote = isDisplayableImagePath(garment.imagePath) ? garment.imagePath : image;
  const name = tWord(garment.name ?? '') || capitalize(label);
  return (
    <Link href={{ pathname: '/garments/[id]', params: { id: garment.id } }} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Abrir detalle de ') + name}
        // Link asChild needs one flat style object on web (an array breaks the anchor).
        style={StyleSheet.flatten([styles.popover, { minHeight: 44 }])}
      >
        <View style={styles.popoverThumb}>
          {local !== undefined || remote !== undefined ? (
            <Image source={local !== undefined ? local : { uri: remote as string }} style={styles.fill} resizeMode="contain" accessibilityIgnoresInvertColors />
          ) : (
            <Ionicons name="shirt-outline" size={18} color={colors.muted} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="labelMd" numberOfLines={1}>{name}</AppText>
          <AppText variant="labelSm" tone="muted">{wornCountLabel(garment.wornCount ?? 0)}</AppText>
        </View>
        {/* Solo icono: toda la tarjeta es la zona táctil. */}
        <View style={styles.popoverArrow} pointerEvents="none">
          <MaterialIcons name="arrow-forward" size={16} color={colors.ink} />
        </View>
      </Pressable>
    </Link>
  );
}

/** Último look del lookbook: una imagen por prenda probada, deslizable, con la prenda visible en la tarjeta flotante. */
function LookCarouselCard({ data, look }: { data: TodayData; look: TodayLook }) {
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const source = look.outfitId ? data.outfits.find((outfit) => outfit.id === look.outfitId) : undefined;
  const labelFor = (garmentId: string, position: number) => {
    const garment = data.garments.find((item) => item.id === garmentId);
    return garment ? tWord(CATEGORY_LABELS[garment.category]) : t('Prenda ') + (position + 1);
  };
  const goTo = (next: number) => {
    setIndex(next);
    scroller.current?.scrollTo({ x: next * width, animated: true });
  };
  const [showPopover, setShowPopover] = useState(true);
  const current = look.images[Math.min(index, look.images.length - 1)];
  const currentGarment = current ? data.garments.find((item) => item.id === current.garmentId) : undefined;
  return (
    <View style={styles.section}>
      <SectionHeader
        title={t('Último look guardado')}
        aside={<AppText variant="bodySm" tone="muted">{savedAgoLabel(look.createdAt) ?? ''}</AppText>}
      />
      <View style={styles.lookCard}>
        <HeroFrame href={{ pathname: '/lookbook/[id]', params: { id: look.id } }} actionLabel={t('Ver look ') + look.name}>
          <View style={styles.fill} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
            {width > 0 ? (
              <ScrollView
                ref={scroller}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(event) => setIndex(Math.round(event.nativeEvent.contentOffset.x / width))}
              >
                {look.images.map((image, position) => (
                  <Image
                    key={image.garmentId + position}
                    accessibilityLabel={look.name + ': ' + labelFor(image.garmentId, position)}
                    source={{ uri: image.uri }}
                    style={{ width, height: '100%' }}
                    resizeMode="cover"
                  />
                ))}
              </ScrollView>
            ) : null}
          </View>
          {currentGarment ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Ver prenda: ') + labelFor(currentGarment.id, index)}
                accessibilityState={{ expanded: showPopover }}
                onPress={() => setShowPopover((value) => !value)}
                style={styles.hotspot}
              >
                <View style={styles.hotspotDot} />
              </Pressable>
              {showPopover ? (
                <GarmentPopover garment={currentGarment} label={labelFor(currentGarment.id, index)} image={data.garmentImages?.[currentGarment.id]} />
              ) : null}
            </>
          ) : null}
        </HeroFrame>
        {/* Un punto por foto del look: el activo es la barra larga; tocar uno salta a esa foto. */}
        <View style={styles.dots} accessibilityRole="tablist">
          {look.images.map((image, position) => (
            <Pressable
              key={image.garmentId + position}
              accessibilityRole="tab"
              accessibilityLabel={t('Foto ') + (position + 1) + t(' de ') + look.images.length}
              accessibilityState={{ selected: index === position }}
              hitSlop={10}
              onPress={() => goTo(position)}
            >
              <View style={index === position ? styles.dotActive : styles.dot} />
            </Pressable>
          ))}
        </View>
        <View style={styles.lookFooter}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="titleMd" numberOfLines={1}>{look.name}</AppText>
            <AppText variant="bodySm" tone="muted">{outfitSubtitle(source, look.images.length)}</AppText>
          </View>
          <View style={styles.readyChip}>
            <AppText variant="labelSm">{t('Prueba lista')}</AppText>
          </View>
        </View>
      </View>
    </View>
  );
}

function LastLookCard({ data }: { data: TodayData }) {
  if (data.latestLook && data.latestLook.images.length > 0) {
    return <LookCarouselCard data={data} look={data.latestLook} />;
  }
  const outfit = data.lastLook;
  if (!outfit) {
    return (
      <View style={styles.section}>
        <SectionHeader title={t('Último look guardado')} />
        <View style={[styles.lookCard, styles.emptyLook]}>
          <Ionicons name="sparkles-outline" size={28} color={colors.muted} />
          <AppText variant="bodySm" tone="muted">{t('Cuando guardes un look, aparecerá aquí.')}</AppText>
        </View>
      </View>
    );
  }
  const coverId = outfitCoverGarmentId(outfit);
  const cover = coverId ? data.garments.find((garment) => garment.id === coverId) : undefined;
  const localCover = coverId ? garmentAssets[coverId] : undefined;
  const remoteCover =
    cover && isDisplayableImagePath(cover.imagePath) ? cover.imagePath : data.lastLookCover;
  return (
    <View style={styles.section}>
      <SectionHeader title={t('Último look guardado')} />
      <View style={styles.lookCard}>
        <HeroFrame href={{ pathname: '/outfits/[id]', params: { id: outfit.id } }} actionLabel={t('Ver detalle del último look')}>
          {localCover !== undefined || remoteCover !== undefined ? (
            <Image
              accessibilityLabel={t('Imagen del último look')}
              source={localCover !== undefined ? localCover : { uri: remoteCover as string }}
              style={styles.fill}
              resizeMode="contain"
            />
          ) : (
            <View style={[styles.fill, styles.center]}>
              <Ionicons name="shirt-outline" size={28} color={colors.muted} />
            </View>
          )}
        </HeroFrame>
        <View style={styles.lookFooter}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="titleMd">{outfit.occasion ? capitalize(tWord(outfit.occasion)) : t('Look guardado')}</AppText>
            <AppText variant="bodySm" tone="muted">{outfitSubtitle(outfit, outfit.garmentIds.length, false)}</AppText>
          </View>
        </View>
      </View>
    </View>
  );
}

function StatCard({ data }: { data: TodayData }) {
  const { stats } = data;
  return (
    <View style={styles.section}>
      <SectionHeader title={t('Impacto real')} />
      <View style={styles.statCard}>
        <View style={{ gap: 2 }}>
          <AppText variant="headlineLgMobile">{stats.totalWears}</AppText>
          <AppText variant="bodySm" tone="muted">{t('usos registrados en tus outfits')}</AppText>
        </View>
        <View style={styles.statRow}>
          <View style={styles.statPill}>
            <AppText variant="titleMd">{stats.outfits}</AppText>
            <AppText variant="bodySm" tone="muted">{t('outfits')}</AppText>
          </View>
          <View style={styles.statPill}>
            <AppText variant="titleMd">{data.wardrobeCount}</AppText>
            <AppText variant="bodySm" tone="muted">{t('prendas listas')}</AppText>
          </View>
        </View>
        {stats.mostWorn ? (
          <AppText variant="bodySm" tone="muted">{t('Más usado:')} {tWord(stats.mostWorn.outfit.occasion || 'Outfit')} ({t('{count} usos', { count: stats.mostWorn.count })})</AppText>
        ) : (
          <AppText variant="bodySm" tone="muted">{t('Aún no hay usos registrados. Cuando marques un look como usado, lo verás aquí.')}</AppText>
        )}
      </View>
    </View>
  );
}

function Greeting({ greeting, name, avatarUri }: { greeting: string; name?: string; avatarUri?: string }) {
  return (
    <View style={styles.header}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyMd" tone="muted">{greeting}{name ? `, ${name}` : ''}</AppText>
        <AppText variant="displayLgMobile" accessibilityRole="header">{t('Hoy')}</AppText>
      </View>
      <Avatar name={name} uri={avatarUri} />
    </View>
  );
}

export function TodayScreenView({ data, mode }: { data: TodayData; mode: 'fixture' | 'live' }) {
  const insets = useSafeAreaInsets();
  const greeting = greetingForHour(new Date().getHours());
  const name = data.profile?.name;
  const cityName = cityLabel(data.profile?.city);
  const emptyWardrobe = data.wardrobeCount === 0;
  const forgotten = forgottenGarments(data.garments, data.outfits);

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.lg }]}>
      <View style={styles.inner}>
        <Greeting greeting={greeting} name={name} avatarUri={data.profile?.avatarUri} />

        {mode === 'fixture' ? <StatusBanner tone="info" title="Demo" message={t('Datos de ejemplo. El modo real usa tu sesión y Open‑Meteo.')} /> : null}

        <View style={styles.bentoRow}>
          <WeatherCard weather={data.weather} cityName={cityName} />
          <RediscoveredCard count={forgotten.length} />
        </View>

        <PrimaryAction emptyWardrobe={emptyWardrobe} />

        <ForgottenSection garments={forgotten} images={data.garmentImages ?? {}} />

        <LastLookCard data={data} />

        <StatCard data={data} />
      </View>
    </ScrollView>
  );
}

function StatePage({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.page, { paddingHorizontal: spacing.page, paddingTop: insets.top + spacing.lg, gap: spacing.md }]}>
      <AppText variant="displayLgMobile" accessibilityRole="header">{t('Hoy')}</AppText>
      {children}
    </View>
  );
}

export function TodayLoading() {
  return (
    <StatePage>
      <View style={styles.statCard}><AppText variant="bodyMd" tone="muted">{t('Cargando tu portada…')}</AppText></View>
    </StatePage>
  );
}

export function TodayError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <StatePage>
      <StatusBanner tone="error" title={t('No se ha podido cargar')} message={message} actionLabel={t('Reintentar')} onAction={onRetry} />
    </StatePage>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl },
  inner: { width: '100%', maxWidth: 448, alignSelf: 'center', gap: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.tint,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: { width: '100%', height: '100%' },
  bentoRow: { flexDirection: 'row', gap: spacing.bento, alignItems: 'stretch' },
  bento: {
    borderRadius: radius.card,
    padding: spacing.md,
    gap: spacing.sm,
    justifyContent: 'space-between',
    minHeight: 128,
  },
  bentoWeather: { flex: 7, backgroundColor: colors.card },
  bentoStat: { flex: 5, backgroundColor: colors.tint },
  bentoTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconBubble: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tempChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tempDot: { width: 6, height: 6, borderRadius: radius.full, backgroundColor: colors.summerSun },
  primaryAction: {
    minHeight: 48,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: 16,
  },
  section: { gap: spacing.bento },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
  seeAll: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.xs },
  bleed: { marginHorizontal: -spacing.page },
  hScroll: { gap: spacing.bento, paddingHorizontal: spacing.page, paddingBottom: spacing.xs },
  forgottenCard: {
    width: 176,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    padding: 14,
    gap: spacing.sm,
  },
  forgottenImage: {
    width: '100%',
    height: 128,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: spacing.sm,
  },
  cardText: { gap: 2, paddingHorizontal: spacing.xs },
  fill: { width: '100%', height: '100%' },
  center: { alignItems: 'center', justifyContent: 'center' },
  lookCard: { borderRadius: radius.card, backgroundColor: colors.card, padding: 14, gap: spacing.bento },
  emptyLook: { alignItems: 'center', justifyContent: 'center', minHeight: 160 },
  hero: {
    height: 288,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.tint,
  },
  cutout: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 56,
    height: 56,
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.card,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
  },
  concave: { position: 'absolute', width: 24, height: 24, overflow: 'hidden' },
  concaveRing: {
    // Centro en la esquina superior izquierda: transparente hasta 24 px, blanco hasta 36 px.
    position: 'absolute',
    top: -36,
    left: -36,
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 12,
    borderColor: colors.card,
  },
  hotspot: {
    position: 'absolute',
    top: '36%',
    left: '44%',
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderWidth: 2,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW,
  },
  hotspotDot: { width: 10, height: 10, borderRadius: radius.full, backgroundColor: colors.ink },
  popover: {
    position: 'absolute',
    top: 16,
    right: 12,
    width: 224,
    maxWidth: '90%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    ...SHADOW,
  },
  popoverThumb: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popoverArrow: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  dotActive: { width: 12, height: 4, borderRadius: radius.full, backgroundColor: colors.ink },
  dot: { width: 4, height: 4, borderRadius: radius.full, backgroundColor: colors.outline },
  heroButton: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW,
  },
  lookFooter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xs },
  readyChip: {
    borderRadius: radius.full,
    backgroundColor: colors.tint,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  statCard: { borderRadius: radius.card, backgroundColor: colors.card, padding: spacing.md, gap: spacing.sm },
  statRow: { flexDirection: 'row', gap: spacing.lg },
  statPill: { gap: 2 },
});
