/**
 * Pantalla 12 · Try-on (US-12, #23/#24/#20). Mockups: try_on_creating and try_on_result.
 * Plain style objects only: NativeWind's Pressable wrapper ignores style callbacks on native.
 */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { AppText, Button, StatusBanner, colors, radius, spacing, touchTarget } from '@/ui';
import type { TryonGarment, TryonRef } from '../../contracts/tryon/index.ts';
import { exportLookImage } from '../lookbook/sharing.ts';
import {
  exportErrorMessage,
  exportResultMessage,
  imageSourceUri,
  type ExportIntent,
} from './exportImage.ts';
import { saveLookRoute } from './saveLook.ts';
import { Toast, type ToastNotice } from './Toast.tsx';
import { getTryonScreenRuntime, type ImageSource } from './screenRuntime.ts';
import {
  categoryLabel,
  expiryNotice,
  garmentLabel,
  placePoint,
  progressFor,
  readyPills,
  RESULT_DISCLAIMER,
  type Size,
  type TryonPill,
} from './tryonPills.ts';
import { useTryonSession } from './useTryonSession.ts';
import { t } from '../../i18n/translate';

type IconName = ComponentProps<typeof MaterialIcons>['name'];
const STAGE_HEIGHT = 520;
const SHADOW = {
  shadowColor: colors.ink,
  shadowOpacity: 0.12,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
} as const;

/** Resolves an image once per key (signed URLs in live mode, bundled assets in the demo). */
function useImage(key: string | undefined, load: () => Promise<ImageSource | undefined>) {
  const [resolved, setResolved] = useState<{ key: string; source?: ImageSource }>();
  useEffect(() => {
    if (!key) return;
    let active = true;
    load()
      .then((source) => {
        if (active) setResolved({ key, source });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // `load` is recreated every render; the key identifies the image.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return resolved && resolved.key === key ? resolved.source : undefined;
}

function CircleButton({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={{
        width: touchTarget,
        height: touchTarget,
        borderRadius: radius.full,
        backgroundColor: pressed ? colors.tint : colors.card,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialIcons name={icon} size={20} color={colors.ink} />
    </Pressable>
  );
}

/** Stitch `button-icon`: dark circle over the photo (download, share, save). */
function FloatingAction({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={{
        width: touchTarget,
        height: touchTarget,
        borderRadius: radius.full,
        backgroundColor: colors.ink,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        transform: [{ scale: pressed ? 0.95 : 1 }],
        ...SHADOW,
      }}
    >
      <MaterialIcons name={icon} size={20} color={colors.card} />
    </Pressable>
  );
}

function AiBadge() {
  return (
    <View
      style={{
        position: 'absolute',
        top: 14,
        left: 14,
        borderRadius: radius.full,
        backgroundColor: 'rgba(255,255,255,0.92)',
        paddingHorizontal: 12,
        paddingVertical: 4,
        ...SHADOW,
      }}
    >
      <AppText variant="labelSm">{t('Hecho con IA')}</AppText>
    </View>
  );
}

function Thumb({
  garment,
  grey,
  size = 26,
  square,
}: {
  garment: TryonGarment;
  grey?: boolean;
  size?: number;
  square?: boolean;
}) {
  const runtime = getTryonScreenRuntime();
  const source = useImage(garment.id + garment.imagePath, () => runtime.garmentImage(garment));
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: square ? radius.sm : radius.full,
        overflow: 'hidden',
        backgroundColor: colors.surface,
        padding: square ? 4 : 0,
        opacity: grey ? 0.5 : 1,
      }}
    >
      {source !== undefined && (
        <Image
          source={source}
          accessibilityIgnoresInvertColors
          style={{ width: '100%', height: '100%' }}
          resizeMode={square ? 'contain' : 'cover'}
        />
      )}
    </View>
  );
}

function Pill({
  pill,
  garment,
  selected,
  onPress,
}: {
  pill: TryonPill;
  garment: TryonGarment;
  selected: boolean;
  onPress: () => void;
}) {
  const [pressed, setPressed] = useState(false);
  const disabled = pill.state === 'unavailable';
  const name = garmentLabel(garment);
  const dark = selected && !disabled;
  const text = disabled ? colors.muted : colors.ink;
  const status =
    pill.state === 'creating'
      ? t('creando')
      : pill.state === 'ready'
        ? t('lista')
        : pill.state === 'idle'
          ? t('sin probar')
          : pill.state === 'rejected'
            ? t('rechazada')
            : pill.state === 'error'
              ? t('no ha funcionado')
              : t('no se puede probar');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name + ', ' + status}
      accessibilityHint={disabled && pill.message ? t(pill.message) : undefined}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={{
        minHeight: touchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        borderRadius: radius.full,
        paddingLeft: 6,
        paddingRight: 12,
        borderWidth: dark ? 0 : 1,
        borderColor: colors.outlineVariant,
        backgroundColor: dark ? colors.primary : disabled ? colors.surface : colors.card,
        opacity: pressed ? 0.85 : 1,
      }}
    >
      <Thumb garment={garment} grey={disabled} />
      <AppText variant="labelMd" style={{ color: text }}>
        {name}
      </AppText>
      {pill.state === 'creating' && <ActivityIndicator size="small" color={colors.ink} />}
      {pill.state === 'ready' && <MaterialIcons name="check-circle" size={16} color={colors.ink} />}
      {pill.state === 'idle' && (
        <View
          style={{
            borderRadius: radius.full,
            backgroundColor: colors.tint,
            paddingHorizontal: 8,
            paddingVertical: 2,
          }}
        >
          <AppText variant="labelSm">{t('Probar')}</AppText>
        </View>
      )}
      {(pill.state === 'rejected' || pill.state === 'error') && (
        <MaterialIcons name="error-outline" size={16} color={colors.error} />
      )}
      {disabled && (
        <AppText variant="labelSm" tone="muted">
          {t('No se puede probar')}
        </AppText>
      )}
    </Pressable>
  );
}

/** Ring of 40 ticks; no SVG dependency needed. */
function ProgressRing({ value }: { value: number }) {
  const size = 96;
  const ticks = 40;
  const lit = Math.round((value / 100) * ticks);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={t('Progreso de la prueba')}
      accessibilityValue={{ min: 0, max: 100, now: value }}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      {Array.from({ length: ticks }, (_, index) => (
        <View
          key={index}
          style={{
            position: 'absolute',
            width: 4,
            height: size,
            alignItems: 'center',
            transform: [{ rotate: (index * 360) / ticks + 'deg' }],
          }}
        >
          <View
            style={{
              width: 4,
              height: 10,
              borderRadius: 2,
              backgroundColor: index < lit ? colors.primary : colors.outlineVariant,
            }}
          />
        </View>
      ))}
      <AppText variant="headlineMd" style={{ fontVariant: ['tabular-nums'] }}>
        {value + '%'}
      </AppText>
    </View>
  );
}

function CreatingStage({ backdrop, progress }: { backdrop?: ImageSource; progress: number }) {
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        height: STAGE_HEIGHT,
        borderRadius: radius.card,
        overflow: 'hidden',
        backgroundColor: colors.tint,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {backdrop !== undefined && (
        <Image
          source={backdrop}
          blurRadius={18}
          accessibilityIgnoresInvertColors
          style={{ position: 'absolute', width: '100%', height: '100%' }}
          resizeMode="cover"
        />
      )}
      <View
        style={{
          position: 'absolute',
          width: '100%',
          height: '100%',
          backgroundColor: 'rgba(246,247,245,0.75)',
        }}
      />
      <AiBadge />
      <View style={{ alignItems: 'center', gap: spacing.md, maxWidth: 280, paddingHorizontal: 24 }}>
        <ProgressRing value={progress} />
        <AppText
          variant="headlineLgMobile"
          accessibilityRole="header"
          style={{ textAlign: 'center' }}
        >
          {t('Creando tu prueba')}
        </AppText>
        <AppText tone="muted" style={{ textAlign: 'center' }}>
          {t('Unos 30 segundos por prenda. Puedes seguir mirando tu armario.')}
        </AppText>
      </View>
    </View>
  );
}

function MessageStage({
  icon,
  title,
  message,
  actionLabel,
  onAction,
  busy,
}: {
  icon: IconName;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  busy?: boolean;
}) {
  return (
    <View
      style={{
        height: STAGE_HEIGHT,
        borderRadius: radius.card,
        backgroundColor: colors.tint,
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
      }}
    >
      <MaterialIcons name={icon} size={40} color={colors.muted} />
      <AppText variant="headlineMd" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      {message && (
        <AppText tone="muted" style={{ textAlign: 'center' }}>
          {message}
        </AppText>
      )}
      {actionLabel && onAction && (
        <View style={{ alignSelf: 'center' }}>
          <Button label={actionLabel} onPress={onAction} loading={busy} disabled={busy} />
        </View>
      )}
    </View>
  );
}

/**
 * Natural pixel size of an image source: bundled assets know it up front, remote images are
 * asked with Image.getSize (works on native and web, unlike the onLoad event's payload).
 */
function useNaturalSize(source: ImageSource | undefined): Size | null {
  const [remote, setRemote] = useState<{ uri: string; value: Size } | null>(null);
  const uri = typeof source === 'object' ? source.uri : '';
  useEffect(() => {
    if (!uri) return;
    let active = true;
    Image.getSize(
      uri,
      (width, height) => {
        if (active) setRemote({ uri, value: { width, height } });
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [uri]);
  if (typeof source === 'number') {
    const asset = Image.resolveAssetSource(source);
    return asset?.width && asset?.height ? { width: asset.width, height: asset.height } : null;
  }
  return remote && remote.uri === uri ? remote.value : null;
}

function ResultPage({
  pill,
  garment,
  width,
  showBefore,
  before,
}: {
  pill: TryonPill;
  garment: TryonGarment;
  width: number;
  showBefore: boolean;
  before?: ImageSource;
}) {
  const runtime = getTryonScreenRuntime();
  const tryon = pill.tryon as TryonRef;
  const after = useImage(tryon.id + (tryon.imagePath ?? tryon.previewUrl), () =>
    runtime.tryonImage(tryon),
  );
  const [open, setOpen] = useState(true);
  // Natural size of the result image, to map the garment point through resizeMode "cover".
  const imageSize = useNaturalSize(after);
  const spot = placePoint(
    tryon.garmentPoint,
    garment.category,
    { width, height: STAGE_HEIGHT },
    imageSize,
  );
  const name = garmentLabel(garment);
  const source = showBefore && before !== undefined ? before : after;
  return (
    <View style={{ width, height: STAGE_HEIGHT }}>
      {source !== undefined ? (
        <Image
          source={source}
          accessibilityLabel={
            showBefore ? t('Tu foto sin la prenda') : t('Prueba virtual con ') + name.toLowerCase()
          }
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.ink} />
        </View>
      )}
      {!showBefore && <AiBadge />}
      {!showBefore && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Ver ') + name}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((value) => !value)}
          style={{
            position: 'absolute',
            top: spot.top,
            left: spot.left,
            width: touchTarget,
            height: touchTarget,
            marginLeft: -touchTarget / 2,
            marginTop: -touchTarget / 2,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: radius.full,
              backgroundColor: 'rgba(255,255,255,0.85)',
              borderWidth: 2,
              borderColor: colors.card,
              alignItems: 'center',
              justifyContent: 'center',
              ...SHADOW,
            }}
          >
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink }} />
          </View>
        </Pressable>
      )}
      {!showBefore && open && (
        <View
          style={{
            position: 'absolute',
            left: 14,
            bottom: 16,
            width: 240,
            maxWidth: width - 14 * 2 - touchTarget - spacing.sm,
            borderRadius: radius.lg,
            backgroundColor: colors.card,
            padding: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            ...SHADOW,
          }}
        >
          <Thumb garment={garment} size={48} square />
          <View style={{ flex: 1 }}>
            <AppText variant="labelMd" numberOfLines={1}>
              {name}
            </AppText>
            <AppText variant="labelSm" tone="muted">
              {categoryLabel(garment.category)}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Ver detalles de ') + name.toLowerCase()}
            hitSlop={(touchTarget - 32) / 2}
            onPress={() => router.push({ pathname: '/garments/[id]', params: { id: garment.id } })}
            style={{
              width: 32,
              height: 32,
              borderRadius: radius.full,
              backgroundColor: colors.ink,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MaterialIcons name="arrow-forward" size={18} color={colors.card} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

function ResultCarousel({
  pills,
  garments,
  selectedId,
  onSelect,
  showBefore,
  before,
  onExport,
  exporting,
  onSave,
  canSave,
}: {
  pills: TryonPill[];
  garments: Map<string, TryonGarment>;
  selectedId: string;
  onSelect: (garmentId: string) => void;
  showBefore: boolean;
  before?: ImageSource;
  onExport: (intent: ExportIntent) => void;
  exporting: boolean;
  onSave: () => void;
  canSave: boolean;
}) {
  const [width, setWidth] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const index = Math.max(
    0,
    pills.findIndex((pill) => pill.garmentId === selectedId),
  );
  useEffect(() => {
    if (width > 0) scroller.current?.scrollTo({ x: index * width, animated: true });
  }, [index, width]);
  function settle(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!width) return;
    const page = Math.round(event.nativeEvent.contentOffset.x / width);
    const pill = pills[page];
    if (pill && pill.garmentId !== selectedId) onSelect(pill.garmentId);
  }
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{
        height: STAGE_HEIGHT,
        borderRadius: radius.card,
        overflow: 'hidden',
        backgroundColor: colors.tint,
      }}
    >
      {width > 0 && (
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={settle}
          onScrollEndDrag={settle}
          accessibilityLabel={t('Resultados de la prueba: desliza para ver cada prenda')}
        >
          {pills.map((pill) => (
            <ResultPage
              key={pill.garmentId}
              pill={pill}
              garment={garments.get(pill.garmentId)!}
              width={width}
              showBefore={showBefore}
              before={before}
            />
          ))}
        </ScrollView>
      )}
      {!showBefore && (
        <View style={{ position: 'absolute', right: 14, bottom: 16, gap: spacing.sm }}>
          <FloatingAction
            icon="download"
            label={t('Descargar imagen de la prueba')}
            disabled={exporting}
            onPress={() => onExport('download')}
          />
          <FloatingAction
            icon="share"
            label={t('Compartir imagen de la prueba')}
            disabled={exporting}
            onPress={() => onExport('share')}
          />
          <FloatingAction
            icon="favorite"
            label={t('Guardar la prueba en el lookbook')}
            disabled={!canSave}
            onPress={onSave}
          />
        </View>
      )}
      {pills.length > 1 && (
        <View
          style={{
            position: 'absolute',
            top: 18,
            right: 14,
            flexDirection: 'row',
            gap: 6,
          }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {pills.map((pill, dot) => (
            <View
              key={pill.garmentId}
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: dot === index ? colors.ink : 'rgba(255,255,255,0.85)',
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function BeforeAfter({ value, onChange }: { value: boolean; onChange: (before: boolean) => void }) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('Comparar antes y después')}
      style={{
        flexDirection: 'row',
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: colors.outlineVariant,
        backgroundColor: colors.card,
        padding: 4,
      }}
    >
      {[
        { label: t('Antes'), before: true },
        { label: t('Después'), before: false },
      ].map((option) => {
        const active = option.before === value;
        return (
          <Pressable
            key={option.label}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => onChange(option.before)}
            style={{
              minHeight: 32,
              justifyContent: 'center',
              borderRadius: radius.full,
              paddingHorizontal: 14,
              backgroundColor: active ? colors.primary : 'transparent',
            }}
          >
            <AppText variant="labelSm" tone={active ? 'ink' : 'muted'}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function TryonScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const outfitId = typeof params.id === 'string' ? params.id : '';
  const runtime = getTryonScreenRuntime();
  const session = useTryonSession(outfitId, runtime);
  const { width: windowWidth } = useWindowDimensions();
  const [showBefore, setShowBefore] = useState(false);
  const before = useImage(session.loaded ? 'body' : undefined, () => runtime.bodyPhoto());
  const garmentImageKey = session.selected?.garmentId;
  const garments = new Map((session.loaded?.garments ?? []).map((g) => [g.id, g] as const));
  const selectedGarment = session.selected ? garments.get(session.selected.garmentId) : undefined;
  const backdropGarment = useImage(
    selectedGarment ? garmentImageKey + selectedGarment.imagePath : undefined,
    () => (selectedGarment ? runtime.garmentImage(selectedGarment) : Promise.resolve(undefined)),
  );

  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<ToastNotice>();
  const closeToast = useCallback(() => setExportNotice(undefined), []);

  const ready = readyPills(session.pills);
  const selected = session.selected;
  const showingResult = selected?.state === 'ready';
  const notice =
    showingResult && selected.tryon ? expiryNotice(selected.tryon, session.now) : undefined;
  const actionNeedsProfile =
    session.actionError?.code === 'BODY_PHOTO_REQUIRED' ||
    session.actionError?.code === 'CONSENT_REQUIRED' ||
    session.actionError?.code === 'PERSON_PHOTO_REJECTED';

  const saveRoute = session.loaded
    ? saveLookRoute(session.tryons, session.loaded.outfit.id)
    : undefined;
  function openSave() {
    if (saveRoute) router.push(saveRoute);
  }

  /** Explicit user action only; D's adapter handles web/native, permissions and size limits. */
  async function exportSelected(intent: ExportIntent) {
    const tryon = selected?.tryon;
    if (!tryon || exporting) return;
    setExporting(true);
    setExportNotice(undefined);
    try {
      const uri = imageSourceUri(await runtime.tryonImage(tryon), (module) =>
        Image.resolveAssetSource(module),
      );
      if (!uri) throw new Error('');
      const message = exportResultMessage(await exportLookImage(uri, intent));
      if (message) setExportNotice({ id: Date.now(), tone: 'success', message });
    } catch (error) {
      setExportNotice({
        id: Date.now(),
        tone: 'error',
        message: exportErrorMessage(error, intent),
      });
    } finally {
      setExporting(false);
    }
  }

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/today');
  }

  function stage() {
    if (!selected || !selectedGarment) {
      return (
        <MessageStage
          icon="checkroom"
          title={t('Este outfit no tiene prendas')}
          message={t('Añade prendas al outfit para probártelas.')}
        />
      );
    }
    if (selected.state === 'ready') {
      return (
        <ResultCarousel
          pills={ready}
          garments={garments}
          selectedId={selected.garmentId}
          onSelect={session.select}
          showBefore={showBefore && before !== undefined}
          before={before}
          onExport={(intent) => void exportSelected(intent)}
          exporting={exporting}
          onSave={openSave}
          canSave={Boolean(saveRoute)}
        />
      );
    }
    if (selected.state === 'creating') {
      const since = selected.tryon ? session.startedAt(selected.tryon.id) : undefined;
      return (
        <CreatingStage
          backdrop={before ?? backdropGarment}
          progress={progressFor(since ?? session.now, session.now)}
        />
      );
    }
    if (selected.state === 'rejected' || selected.state === 'error') {
      return (
        <MessageStage
          icon={selected.state === 'rejected' ? 'block' : 'cloud-off'}
          title={
            selected.state === 'rejected' ? t('Esta prenda no ha funcionado') : t('No ha funcionado')
          }
          message={selected.message}
          actionLabel={
            selected.canRetry
              ? t('Reintentar')
              : selected.tryon?.errorCode === 'PERSON_PHOTO_REJECTED'
                ? t('Cambiar mi foto')
                : undefined
          }
          onAction={() =>
            selected.canRetry
              ? void session.tryGarment(selected.garmentId)
              : router.push('/onboarding/body-photo')
          }
          busy={session.busy}
        />
      );
    }
    if (selected.state === 'unavailable') {
      return (
        <MessageStage icon="do-not-disturb" title={t('No se puede probar')} message={selected.message} />
      );
    }
    return (
      <MessageStage
        icon="auto-awesome"
        title={t('¿Cómo te queda {garment}?', { garment: garmentLabel(selectedGarment).toLowerCase() })}
        message={t('Crearemos una imagen tuya con esta prenda. Tarda unos 30 segundos.')}
        actionLabel={t('Probar esta prenda')}
        onAction={() => void session.tryGarment(selected.garmentId)}
        busy={session.busy}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.surface }}
        contentContainerStyle={{
          width: '100%',
          maxWidth: 480,
          alignSelf: 'center',
          padding: spacing.page,
          gap: spacing.md,
          minWidth: Math.min(windowWidth, 320),
        }}
      >
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <CircleButton icon="arrow-back" label={t('Volver')} onPress={goBack} />
          {showingResult && before !== undefined ? (
            <BeforeAfter value={showBefore} onChange={setShowBefore} />
          ) : (
            <AppText variant="labelMd" accessibilityRole="header">
              {t('Probador virtual')}
            </AppText>
          )}
          <View style={{ width: touchTarget }} />
        </View>

        {session.loadError ? (
          <StatusBanner
            tone="error"
            title={t('No hemos podido abrir el probador')}
            message={session.loadError.message}
            actionLabel={session.loadError.retryable ? t('Reintentar') : undefined}
            onAction={session.reload}
          />
        ) : !session.loaded ? (
          <View style={{ height: STAGE_HEIGHT, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={colors.ink} />
            <AppText tone="muted">{t('Preparando tu probador…')}</AppText>
          </View>
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              accessibilityLabel={t('Prendas del outfit')}
              contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2 }}
            >
              {session.pills.map((pill) => (
                <Pill
                  key={pill.garmentId}
                  pill={pill}
                  garment={garments.get(pill.garmentId)!}
                  selected={pill.garmentId === selected?.garmentId}
                  onPress={() => {
                    session.select(pill.garmentId);
                    if (pill.state === 'idle') void session.tryGarment(pill.garmentId);
                  }}
                />
              ))}
            </ScrollView>

            {session.actionError && (
              <StatusBanner
                tone="error"
                title={t('No hemos podido crear la prueba')}
                message={session.actionError.message}
                actionLabel={actionNeedsProfile ? t('Ir a mi foto') : t('Cerrar')}
                onAction={
                  actionNeedsProfile
                    ? () => router.push('/onboarding/body-photo')
                    : session.dismissError
                }
              />
            )}

            {stage()}

            {showingResult && (
              <AppText variant="labelSm" tone="muted" style={{ textAlign: 'center' }}>
                {t(RESULT_DISCLAIMER)}
              </AppText>
            )}

            {notice && (
              <StatusBanner tone="warning" title={t('Imagen sin guardar')} message={notice.message} />
            )}

            <View style={{ gap: spacing.sm }}>
              {showingResult ? (
                <>
                  <Button
                    label={t('Guardar en el lookbook')}
                    fullWidth
                    disabled={!saveRoute}
                    onPress={openSave}
                  />
                  <Button
                    label={t('Probar otra prenda')}
                    variant="secondary"
                    fullWidth
                    onPress={goBack}
                  />
                </>
              ) : selected?.state === 'creating' ? (
                <Button
                  label={t('Seguir viendo el armario')}
                  variant="secondary"
                  fullWidth
                  onPress={() => router.push('/wardrobe')}
                />
              ) : null}
            </View>
          </>
        )}
      </ScrollView>
      <Toast notice={showingResult ? exportNotice : undefined} onClose={closeToast} />
    </View>
  );
}
