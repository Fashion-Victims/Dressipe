import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useRouter, type Href } from 'expo-router';
import { useMemo, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  AppText,
  Button,
  Card,
  StatusBanner,
  colors,
  radius,
  spacing,
  touchTarget,
} from '@/ui';
import { garmentAssets } from './outfitDetailAssets.ts';
import {
  capitalize,
  colorsLabel,
  isDisplayableImagePath,
  replacementOptions,
  wornCountLabel,
  type DetailGarment,
  type ReplacementOption,
} from './outfitDetailModel.ts';
import type { OutfitDetailState } from './useOutfitDetail.ts';
import { t, tWord } from '../../i18n/translate';

type IconName = ComponentProps<typeof Ionicons>['name'];
type ReadyState = Extract<OutfitDetailState, { status: 'ready' }>;

const CATEGORY_ICONS: Record<NonNullable<DetailGarment['category']>, IconName> = {
  top: 'shirt-outline',
  bottom: 'layers-outline',
  dress: 'woman-outline',
  outerwear: 'snow-outline',
  shoes: 'footsteps-outline',
  bag: 'bag-handle-outline',
  accessory: 'glasses-outline',
};

function categoryIcon(category: DetailGarment['category']): IconName {
  return category ? CATEGORY_ICONS[category] : 'help-circle-outline';
}

function GarmentThumb({
  id,
  category,
  imagePath,
  uri,
  size = 64,
}: {
  id: string;
  category: DetailGarment['category'];
  imagePath?: string;
  /** URL firmada de la integración cuando `imagePath` es una ruta privada de Storage. */
  uri?: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const local = garmentAssets[id];
  const remote = isDisplayableImagePath(imagePath) ? imagePath : uri;
  const hasImage = !failed && (local !== undefined || remote !== undefined);
  return (
    <View style={[styles.thumb, { width: size, height: size }]}>
      {hasImage ? (
        <Image
          accessibilityLabel={t('Imagen de la prenda')}
          source={local !== undefined ? local : { uri: remote as string }}
          style={styles.thumbImage}
          resizeMode="contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <Ionicons name={categoryIcon(category)} size={Math.round(size * 0.42)} color={colors.muted} />
      )}
    </View>
  );
}

function BackButton() {
  const router = useRouter();
  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/today');
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Volver')}
      onPress={goBack}
      style={styles.backButton}
    >
      <Ionicons name="arrow-back" size={20} color={colors.ink} />
    </Pressable>
  );
}

function Heading({ state }: { state: ReadyState }) {
  const { view } = state;
  return (
    <View style={styles.heading}>
      <AppText variant="bodyMd" tone="muted">
        {tWord(view.occasion)} · {wornCountLabel(view.wornCount)}
      </AppText>
      <AppText variant="displayLgMobile" accessibilityRole="header">
        {view.title}
      </AppText>
    </View>
  );
}

function PieceRow({
  piece,
  disabled,
  active,
  images,
  onTryon,
  onPress,
}: {
  piece: DetailGarment;
  disabled: boolean;
  active: boolean;
  images: Record<string, string>;
  onTryon: () => void;
  onPress: () => void;
}) {
  const canOpen = piece.present && !disabled;
  const displayName = piece.name || capitalize(piece.label);
  const meta = piece.present
    ? [
        piece.name ? capitalize(piece.label) : '',
        colorsLabel(piece.colors),
        piece.wornCount !== undefined ? wornCountLabel(piece.wornCount) : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : t('Ya no está en tu armario');
  return (
    <View style={styles.pieceGroup}>
      <View style={styles.pieceRow}>
        <GarmentThumb
          id={piece.id}
          category={piece.category}
          imagePath={piece.imagePath}
          uri={images[piece.id]}
        />
        <View style={styles.pieceText}>
          <AppText variant="labelMd" numberOfLines={1}>
            {piece.present ? displayName : piece.label}
          </AppText>
          <AppText variant="bodySm" tone="muted" numberOfLines={2}>
            {meta}
          </AppText>
          {piece.archived ? (
            <View style={styles.archivedBadge}>
              <AppText variant="labelSm" tone="muted">
                {t('Archivada · solo se muestra')}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>
      {piece.present ? (
        <View style={styles.pieceActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Probar ') + displayName}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={onTryon}
            style={styles.tryButton}
          >
            <Ionicons name="person-outline" size={18} color={colors.ink} />
            <AppText variant="labelMd">{t('Probar')}</AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Cambiar ') + piece.label}
            accessibilityState={{ disabled: !canOpen, expanded: active }}
            disabled={!canOpen}
            onPress={onPress}
            style={[styles.changeButton, active ? styles.changeButtonActive : null]}
          >
            <Ionicons name="swap-horizontal-outline" size={18} color={colors.ink} />
            <AppText variant="labelMd">{t('Cambiar')}</AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function ReplacementPanel({
  piece,
  options,
  images,
  busyId,
  onChoose,
  onCancel,
}: {
  piece: DetailGarment;
  options: ReplacementOption[];
  images: Record<string, string>;
  busyId: string | null;
  onChoose: (option: ReplacementOption) => void;
  onCancel: () => void;
}) {
  const busy = busyId !== null;
  return (
    <Card tone="tint" style={styles.panel}>
      <View style={styles.panelHeader}>
        <View style={styles.panelHeaderText}>
          <AppText variant="titleMd">{t('Cambiar')} {piece.label}</AppText>
          <AppText variant="bodySm" tone="muted">
            {t('Elige otra prenda de la misma categoría de tu armario.')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Cerrar cambio de prenda')}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onCancel}
          style={styles.iconButton}
        >
          <Ionicons name="close" size={20} color={colors.ink} />
        </Pressable>
      </View>

      {options.length === 0 ? (
        <View style={styles.panelEmpty}>
          <AppText variant="bodySm" tone="muted">
            {t('No tienes otras prendas de esta categoría disponibles en tu armario.')}
          </AppText>
          <Link href="/garments/new" asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Añadir prenda')}
              style={styles.secondaryButton}
            >
              <Ionicons name="add-outline" size={18} color={colors.ink} />
              <AppText variant="labelMd">{t('Añadir prenda')}</AppText>
            </Pressable>
          </Link>
        </View>
      ) : (
        <View style={styles.optionList}>
          {options.map((option) => {
            const saving = busyId === option.id;
            return (
              <Pressable
                key={option.id}
                accessibilityRole="button"
                accessibilityLabel={t('Usar ') + option.label + ' ' + colorsLabel(option.colors)}
                accessibilityState={{ disabled: busy, busy: saving }}
                disabled={busy}
                onPress={() => onChoose(option)}
                style={[styles.optionRow, busy && !saving ? styles.buttonDisabled : null]}
              >
                <GarmentThumb
                  id={option.id}
                  category={option.category}
                  imagePath={option.imagePath}
                  uri={images[option.id]}
                  size={52}
                />
                <View style={styles.optionText}>
                  <AppText variant="labelSm" tone="muted">
                    {capitalize(option.label)}
                  </AppText>
                  <AppText variant="bodyMd" numberOfLines={1}>
                    {colorsLabel(option.colors)}
                  </AppText>
                </View>
                {saving ? (
                  <ActivityIndicator color={colors.ink} />
                ) : (
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </Card>
  );
}

type Notice = { tone: 'success' | 'error' | 'info'; title: string; message: string };

type ActionBusy = 'probar' | 'guardar' | 'wear' | null;

export function OutfitDetailView({ state }: { state: ReadyState }) {
  const router = useRouter();
  const { view, outfit, garments } = state;
  const [changingId, setChangingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<ActionBusy>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [feedback, setFeedback] = useState<'like' | 'dislike' | null>(null);

  const changingPiece = changingId
    ? (view.garments.find((piece) => piece.id === changingId) ?? null)
    : null;
  const options = useMemo(
    () => (changingPiece ? replacementOptions(outfit, garments, changingPiece.id) : []),
    [changingPiece, outfit, garments],
  );

  async function handleTryon() {
    if (actionBusy !== null) return;
    setActionBusy('probar');
    setNotice(null);
    const result = await state.probar();
    setActionBusy(null);
    if (result.ok) {
      router.push(result.href as Href);
    } else {
      setNotice({
        tone: 'error',
        title: t('No se ha podido abrir la prueba virtual'),
        message: result.message,
      });
    }
  }

  async function handleSave() {
    if (actionBusy !== null) return;
    setActionBusy('guardar');
    setNotice(null);
    const result = await state.guardar();
    setActionBusy(null);
    if (result.ok) {
      router.push(result.href as Href);
    } else {
      setNotice({
        tone: 'info',
        title: t('No se ha podido enviar al lookbook'),
        message: result.message,
      });
    }
  }

  async function handleWear() {
    if (actionBusy !== null) return;
    setActionBusy('wear');
    setNotice(null);
    const result = await state.markWorn();
    setActionBusy(null);
    if (result.ok) {
      setNotice({ tone: 'success', title: t('Me lo he puesto'), message: result.message });
    } else {
      setNotice({
        tone: 'error',
        title: t('No se ha podido registrar el uso'),
        message: t(result.message) + t(' Puedes reintentar; no se sumará dos veces.'),
      });
    }
  }

  async function chooseReplacement(option: ReplacementOption) {
    if (!changingPiece || busyId !== null) return;
    setBusyId(option.id);
    setNotice(null);
    const result = await state.changeGarment(changingPiece.id, option.id);
    setBusyId(null);
    if (result.ok) {
      setChangingId(null);
      setNotice({
        tone: 'success',
        title: t('Prenda cambiada'),
        message:
          t('Las próximas propuestas usarán la nueva prenda. Tu historial de usos no cambia.'),
      });
    } else {
      setNotice({
        tone: 'error',
        title: t('No se ha podido cambiar la prenda'),
        message: result.message,
      });
    }
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.inner}>
        <View style={styles.topBar}>
          <BackButton />
        </View>

        <Heading state={state} />

        {state.mode === 'fixture' ? (
          <StatusBanner
            tone="info"
            title="Demo"
            message={t('Datos de ejemplo para probar el flujo sin depender de otros módulos.')}
          />
        ) : null}

        {notice ? (
          <StatusBanner
            tone={notice.tone}
            title={notice.title}
            message={notice.message}
            actionLabel={t('Cerrar')}
            onAction={() => setNotice(null)}
          />
        ) : null}

        <Card style={styles.explanation}>
          <AppText variant="labelMd">{t('Por qué funciona')}</AppText>
          <AppText variant="bodyMd" tone="muted">
            {view.explanation}
          </AppText>
          <View style={styles.feedbackRow}>
            <AppText variant="bodySm" tone="muted">
              {t('¿Qué te parece?')}
            </AppText>
            <View style={styles.feedbackButtons}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Me gusta este look')}
                accessibilityState={{ selected: feedback === 'like' }}
                onPress={() => setFeedback((current) => (current === 'like' ? null : 'like'))}
                style={[styles.feedbackButton, feedback === 'like' ? styles.feedbackButtonActive : null]}
              >
                <Ionicons
                  name="thumbs-up-outline"
                  size={18}
                  color={feedback === 'like' ? colors.onPrimary : colors.ink}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('No me gusta este look')}
                accessibilityState={{ selected: feedback === 'dislike' }}
                onPress={() => setFeedback((current) => (current === 'dislike' ? null : 'dislike'))}
                style={[styles.feedbackButton, feedback === 'dislike' ? styles.feedbackButtonActive : null]}
              >
                <Ionicons
                  name="thumbs-down-outline"
                  size={18}
                  color={feedback === 'dislike' ? colors.onPrimary : colors.ink}
                />
              </Pressable>
            </View>
          </View>
          {feedback ? (
            <AppText variant="bodySm" tone="muted">
              {feedback === 'like'
                ? t('¡Gracias! Usaremos esta valoración para afinar tus propuestas.')
                : t('Gracias por avisar: probaremos otras combinaciones.')}
            </AppText>
          ) : null}
        </Card>

        {view.hasArchived ? (
          <StatusBanner
            tone="info"
            title={t('Este look incluye prendas archivadas')}
            message={t('Se muestran para conservar tu historial. Puedes cambiarlas por otras de tu armario; no se usarán en nuevas combinaciones.')}
          />
        ) : null}

        {view.missingIds.length > 0 ? (
          <StatusBanner
            tone="warning"
            title={t('Algunas prendas ya no están disponibles')}
            message={t('No aparecen en tu armario actual, pero se conservan en el historial del outfit.')}
          />
        ) : null}

        <View style={styles.sectionHeader}>
          <AppText variant="titleMd">{t('En este look')}</AppText>
          <AppText variant="labelSm" tone="muted">
            {view.garments.length} {view.garments.length === 1 ? t('prenda') : t('prendas')}
          </AppText>
        </View>

        <View style={styles.pieceList}>
          {view.garments.map((piece) => (
            <View key={piece.id} style={styles.pieceGroup}>
              <PieceRow
                piece={piece}
                disabled={busyId !== null || actionBusy !== null}
                active={changingId === piece.id}
                images={state.garmentImages}
                onTryon={() => void handleTryon()}
                onPress={() => {
                  setNotice(null);
                  setChangingId((current) => (current === piece.id ? null : piece.id));
                }}
              />
              {changingId === piece.id && changingPiece ? (
                <ReplacementPanel
                  piece={changingPiece}
                  options={options}
                  images={state.garmentImages}
                  busyId={busyId}
                  onChoose={(option) => void chooseReplacement(option)}
                  onCancel={() => setChangingId(null)}
                />
              ) : null}
            </View>
          ))}
        </View>

        <View style={styles.actions}>
          <Button
            label={t('Probar')}
            icon="person-outline"
            fullWidth
            loading={actionBusy === 'probar'}
            disabled={actionBusy !== null || view.garments.length === 0}
            onPress={() => void handleTryon()}
          />
          <View style={styles.actionRow}>
            <View style={styles.actionFlex}>
              <Button
                label={t('Guardar')}
                variant="secondary"
                icon="bookmark-outline"
                fullWidth
                loading={actionBusy === 'guardar'}
                disabled={actionBusy !== null || view.garments.length === 0}
                onPress={() => void handleSave()}
              />
            </View>
            <View style={styles.actionFlex}>
              <Button
                label={t('Me lo he puesto')}
                variant="secondary"
                icon="checkmark-circle-outline"
                fullWidth
                loading={actionBusy === 'wear'}
                disabled={actionBusy !== null || view.garments.length === 0}
                onPress={() => void handleWear()}
              />
            </View>
          </View>
          <AppText variant="bodySm" tone="muted" style={styles.actionsHint}>
            {t('«Probar» abre el probador virtual con este outfit; «Guardar» envía el look al lookbook. «Me lo he puesto» suma un uso a tu historial.')}
          </AppText>
        </View>
      </View>
    </ScrollView>
  );
}

export function OutfitDetailLoading() {
  return (
    <View style={[styles.page, { padding: spacing.page }]}>
      <View style={[styles.inner, { gap: spacing.lg }]}>
        <View style={styles.topBar}>
          <BackButton />
        </View>
        <View style={styles.heading}>
          <AppText variant="bodyMd" tone="muted">
            {t('Tu look')}
          </AppText>
          <AppText variant="displayLgMobile" accessibilityRole="header">
            {t('Detalle de outfit')}
          </AppText>
        </View>
        <Card tone="tint" style={styles.loadingCard}>
          <ActivityIndicator color={colors.ink} />
          <AppText variant="titleMd">{t('Abriendo tu look…')}</AppText>
        </Card>
        {[1, 2].map((slot) => (
          <Card key={slot} style={styles.skeletonCard}>
            <View style={styles.skeletonThumb} />
            <View style={styles.skeletonLines}>
              <View style={styles.skeletonLine} />
              <View style={[styles.skeletonLine, styles.skeletonLineShort]} />
            </View>
          </Card>
        ))}
      </View>
    </View>
  );
}

export function OutfitDetailLoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <View style={[styles.page, { padding: spacing.page }]}>
      <View style={[styles.inner, { gap: spacing.lg }]}>
        <View style={styles.topBar}>
          <BackButton />
        </View>
        <StatusBanner
          tone="error"
          title={t('No se ha podido cargar el outfit')}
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
  topBar: { flexDirection: 'row', alignItems: 'center' },
  backButton: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.full,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: { gap: spacing.xs },
  explanation: { gap: spacing.xs },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  feedbackButtons: { flexDirection: 'row', gap: spacing.sm },
  feedbackButton: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.full,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  pieceList: { gap: spacing.md },
  pieceGroup: { gap: spacing.sm },
  pieceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.bento,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  pieceActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingLeft: spacing.sm },
  tryButton: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.bento,
    borderRadius: radius.full,
    backgroundColor: colors.tint,
  },
  pieceText: { flex: 1, gap: 2 },
  archivedBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: colors.tint,
    marginTop: 2,
  },
  thumb: {
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: { width: '100%', height: '100%' },
  changeButton: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.bento,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.controlBorder,
    backgroundColor: colors.card,
  },
  changeButtonActive: { backgroundColor: colors.tint, borderColor: colors.primary },
  panel: { gap: spacing.md },
  panelHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  panelHeaderText: { flex: 1, gap: 2 },
  iconButton: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.full,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelEmpty: { gap: spacing.sm, alignItems: 'flex-start' },
  optionList: { gap: spacing.sm },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.bento,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  optionText: { flex: 1, gap: 2 },
  secondaryButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.controlBorder,
    backgroundColor: colors.card,
    alignSelf: 'flex-start',
  },
  buttonDisabled: { opacity: 0.55 },
  actions: { gap: spacing.sm },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actionFlex: { flexGrow: 1, flexBasis: 200 },
  actionsHint: { textAlign: 'center' },
  loadingCard: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  skeletonCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.bento },
  skeletonThumb: { width: 64, height: 64, borderRadius: radius.sm, backgroundColor: colors.outlineVariant },
  skeletonLines: { flex: 1, gap: spacing.sm },
  skeletonLine: { height: 14, borderRadius: radius.sm, backgroundColor: colors.outlineVariant, opacity: 0.7 },
  skeletonLineShort: { width: '60%' },
});
