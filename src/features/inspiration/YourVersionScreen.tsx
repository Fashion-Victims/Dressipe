/** «Tu versión» of the Figma prototype (GWk0pP2q8E0lZ5l1wbmMY7, 1:1389). */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image as ExpoImage } from 'expo-image';
import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AssetRef, GarmentRef, InspirationRef, Match, MatchResult } from '../../contracts/lookbook';
import { getDomainRuntime } from '../lookbook/runtime';
import { Button, caught, Loading, Notice, styles, useAssetUri } from '../lookbook/ui';
import { colors, radius, spacing, touchTarget, typography } from '../../ui/theme';
import { Text } from '../../ui/Text';
import { outfitFromMatch, replaceMatch } from './matching';
import { COLLAGE_GAP, COLLAGE_HEIGHT, HIGH_SIMILARITY, collageRows, garmentDetail, garmentTitle, pieceLabel, similarity } from './yourVersion';
import { t } from '../../i18n/translate';

const backIcon = require('../../../assets/inspiration/back.svg');
const hangerIcon = require('../../../assets/inspiration/hanger.svg');
const assetOf = (garment: GarmentRef): AssetRef => garment.asset ?? { bucket: 'garment-images', path: garment.imagePath };

/**
 * Whole photo, never cut. With `fill`, the space around it takes the tone of the photo background (its
 * corner, enlarged): garment photos come square or 3:4 and would leave white bands in the collage.
 */
function Picture({ asset, label, fill = false }: { asset: AssetRef; label: string; fill?: boolean }) {
  const { uri, failed, onError } = useAssetUri(asset);
  if (failed) return <MaterialIcons name="checkroom" size={22} color={colors.muted} accessibilityLabel={t('Imagen no disponible')} />;
  if (!uri) return <ActivityIndicator color={colors.ink} />;
  return <>
    {fill && <Image source={{ uri }} accessible={false} aria-hidden style={s.backdrop} resizeMode="stretch" />}
    <Image source={{ uri }} accessibilityLabel={label} style={s.picture} resizeMode="contain" onError={onError} />
  </>;
}

function Comparison({ inspiration, garments }: { inspiration: InspirationRef; garments: GarmentRef[] }) {
  return <View style={s.comparison}>
    <View style={[s.side, { backgroundColor: colors.card }]}>
      <View style={s.reference}>
        <Picture asset={inspiration.asset} label={t('Look de inspiración')} />
        <View style={[s.tag, s.referenceTag]}><Text style={s.tagText}>{t('Inspiración')}</Text></View>
      </View>
    </View>
    <View style={[s.side, { backgroundColor: colors.tint, gap: spacing.xs }]}>
      <View style={[s.tag, { backgroundColor: colors.primary, marginLeft: spacing.xs }]}><Text style={s.tagText}>{t('Tu armario')}</Text></View>
      <View style={{ height: COLLAGE_HEIGHT, gap: COLLAGE_GAP }}>
        {collageRows(garments).map((row) => <View key={row.items[0].id} style={{ flexDirection: 'row', gap: COLLAGE_GAP, height: row.height }}>
          {row.items.map((garment) => <View key={garment.id} style={s.tile}><Picture asset={assetOf(garment)} label={t('En tu versión: ') + garmentTitle(garment)} fill /></View>)}
        </View>)}
        {garments.length === 0 && <View style={s.emptyCollage}><Text style={[styles.small, { textAlign: 'center' }]}>{t('Sin coincidencias todavía')}</Text></View>}
      </View>
    </View>
  </View>;
}

/** A garment of the wardrobe. Tapping it moves to the next one of the same category, if there is any. */
function MatchedRow({ match, garment, onChange }: { match: Match; garment: GarmentRef; onChange?: () => void }) {
  const percent = similarity(match.piece, garment); const title = garmentTitle(garment); const detail = garmentDetail(garment);
  const [pressed, setPressed] = useState(false);
  return <Pressable disabled={!onChange} onPress={onChange} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
    accessibilityRole={onChange ? 'button' : undefined}
    accessibilityLabel={(onChange ? t('Cambiar {piece}. Ahora: ', { piece: pieceLabel(match.piece).toLowerCase() }) : '') + title + ', ' + detail + ', ' + percent + t(' % similar')}
    style={[s.row, { backgroundColor: colors.card, opacity: pressed ? 0.85 : 1 }]}>
    <View style={[s.thumb, { backgroundColor: colors.surface }]}><Picture asset={assetOf(garment)} label="" fill /></View>
    <View style={s.rowText}><Text style={s.rowTitle}>{title}</Text><Text style={styles.small}>{detail}</Text></View>
    <View style={s.percent}>
      <View style={[s.dot, { backgroundColor: percent >= HIGH_SIMILARITY ? colors.jasmineGreen : colors.bajaBlue }]} />
      <Text style={s.tagText}>{percent} {t('% similar')}</Text>
    </View>
    {onChange && <MaterialIcons name="swap-horiz" size={20} color={colors.muted} />}
  </Pressable>;
}

export default function YourVersionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [inspiration, setInspiration] = useState<InspirationRef>(); const [garments, setGarments] = useState<GarmentRef[]>([]);
  const [match, setMatch] = useState<MatchResult>(); const [error, setError] = useState(''); const [busy, setBusy] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      const r = getDomainRuntime();
      const [i, g] = await Promise.all([r.domain.getInspiration(id), r.wardrobe.listGarments()]);
      return { i, g, m: await r.domain.matchInspiration(i, g) };
    }).then(({ i, g, m }) => { if (active) { setInspiration(i); setGarments(g); setMatch(m); setBusy(false); } })
      .catch((e) => { if (active) { setError(caught(e)); setBusy(false); } });
    return () => { active = false; };
  }, [id, revision]);
  async function navigate(action: 'tryon' | 'save') {
    if (!match) return; setBusy(true); setError('');
    try {
      const r = getDomainRuntime(); const draft = outfitFromMatch(match, garments, r.domain.userId);
      if (action === 'tryon') {
        const outfit = await r.outfits.saveOutfit(draft);
        router.push({ pathname: '/tryon/[id]', params: { id: outfit.id } });
      } else {
        const assets = draft.garmentIds.flatMap((garmentId) => { const g = garments.find((x) => x.id === garmentId); return g ? [assetOf(g)] : []; });
        router.push({ pathname: '/lookbook/save', params: { request: JSON.stringify({ garmentIds: draft.garmentIds, assets, imagePaths: assets.map((a) => a.path), suggestedName: t('Mi versión') }) } });
      }
    } catch (e) { setError(caught(e)); } finally { setBusy(false); }
  }
  /** Next free garment of the same category, or undefined when there is no other. */
  function change(index: number) {
    if (!match) return undefined;
    const current = match.matches[index];
    const options = garments.filter((g) => g.category === current.piece.category && !g.archived && g.status === 'ready' && !match.matches.some((x, i) => i !== index && x.garmentId === g.id));
    if (options.length < 2) return undefined;
    return () => {
      try {
        const next = options[(options.findIndex((g) => g.id === current.garmentId) + 1) % options.length];
        setMatch(replaceMatch(match, index, next.id, garments, getDomainRuntime().domain.userId));
      } catch (e) { setError(caught(e)); }
    };
  }
  let demo = false;
  try { demo = getDomainRuntime().domain.mode === 'fixture'; } catch { /* The screen shows the session error. */ }
  const found = match?.matches.flatMap((m, index) => {
    const garment = garments.find((g) => g.id === m.garmentId);
    return garment ? [{ match: m, garment, index }] : [];
  }) ?? [];
  const missing = match?.matches.filter((m) => !garments.some((g) => g.id === m.garmentId)) ?? [];

  return <ScrollView style={styles.page} contentContainerStyle={[s.content, { paddingTop: insets.top + spacing.bento, paddingBottom: Math.max(insets.bottom + spacing.sm, spacing.lg) }]}>
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Volver')} onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/inspiration'); }} style={s.back}>
        <ExpoImage source={backIcon} style={{ width: 20, height: 20 }} />
      </Pressable>
      <Text style={s.headerTitle}>{t('Inspiración')}</Text>
      <View style={{ width: touchTarget }} />
    </View>
    <View style={{ gap: 2 }}>
      <Text style={styles.eyebrow}>{t('Con prendas de tu armario')}</Text>
      <Text accessibilityRole="header" style={styles.title}>{t('Tu versión')}</Text>
    </View>
    {demo && <View style={styles.badge}><Text style={[styles.small, { color: colors.ink }]}>{t('Demo · prendas e inspiración de ejemplo')}</Text></View>}
    {busy && <Loading />}{error !== '' && <Notice message={error} retry={() => { setBusy(true); setError(''); setRevision((n) => n + 1); }} />}
    {inspiration?.id === id && match && <>
      <Comparison inspiration={inspiration} garments={found.map((item) => item.garment)} />
      <View style={{ gap: spacing.sm }}>
        <View style={s.sectionTitle}>
          <Text accessibilityRole="header" style={styles.heading}>{t('Prendas que encajan')}</Text>
          <Text style={styles.small}>{t('{found} de {total} encontradas', { found: found.length, total: match.matches.length })}</Text>
        </View>
        {found.map((item) => <MatchedRow key={item.index} match={item.match} garment={item.garment} onChange={busy ? undefined : change(item.index)} />)}
        {found.length === 0 && <View style={styles.card}>
          <Text style={styles.body}>{t('Todavía no encontramos coincidencias. Añade alguna prenda de estas categorías o prueba otra inspiración.')}</Text>
          <Button label={t('Ir a mi armario')} onPress={() => router.push('/wardrobe')} secondary />
        </View>}
        {found.length > 0 && <Text style={styles.small}>{t('Similitud según el tipo de prenda y el color.')}{inspiration.mode === 'real' ? t(' Descripción hecha con IA.') : ''}</Text>}
      </View>
      {missing.length > 0 && <View style={{ gap: spacing.sm }}>
        <Text accessibilityRole="header" style={s.rowTitle}>{missing.length === 1 ? t('Prenda que falta') : t('Prendas que faltan')}</Text>
        {missing.map((item, index) => <View key={index} style={[s.row, s.missing]}>
          <View style={[s.thumb, { backgroundColor: colors.card }]}><ExpoImage source={hangerIcon} style={{ width: 22, height: 22 }} /></View>
          <View style={s.rowText}><Text style={[s.rowTitle, { color: colors.muted }]}>{pieceLabel(item.piece)}</Text><Text style={styles.small}>{t('Aún no está en tu armario')}</Text></View>
        </View>)}
      </View>}
      <View style={s.footer}>
        <View style={s.actions}>
          <View style={{ flex: 1 }}><Button label={t('Guardar mi versión')} onPress={() => void navigate('save')} disabled={busy || found.length === 0} compact /></View>
          <View style={{ flex: 1 }}><Button label={t('Probar el outfit')} onPress={() => void navigate('tryon')} disabled={busy || found.length === 0} secondary compact /></View>
        </View>
        {demo && <Text style={[styles.small, { textAlign: 'center' }]}>{t('La prueba virtual aún no está disponible en esta demo.')}</Text>}
      </View>
    </>}
  </ScrollView>;
}

const s = StyleSheet.create({
  content: { flexGrow: 1, width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: spacing.page, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center' },
  back: { width: touchTarget, height: touchTarget, borderRadius: radius.full, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { ...typography.labelMd, color: colors.muted, flex: 1, textAlign: 'center' },
  comparison: { flexDirection: 'row', gap: spacing.bento },
  side: { flex: 1, minWidth: 0, padding: 10, borderRadius: radius.card },
  reference: { height: 208, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  tag: { alignSelf: 'flex-start', borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 2, backgroundColor: colors.card },
  referenceTag: { position: 'absolute', left: spacing.sm, top: spacing.sm },
  tagText: { ...typography.labelSm, color: colors.ink },
  tile: { flex: 1, minWidth: 0, height: '100%', borderRadius: radius.default, overflow: 'hidden', backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  emptyCollage: { height: COLLAGE_HEIGHT, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.card, justifyContent: 'center' },
  picture: { width: '100%', height: '100%' },
  backdrop: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', transformOrigin: 'top left', transform: [{ scale: 30 }] },
  sectionTitle: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.bento, padding: 10, borderRadius: radius.card },
  missing: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.outline, backgroundColor: colors.surface },
  thumb: { width: 48, height: 48, borderRadius: radius.lg, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { ...typography.titleMd, color: colors.ink },
  percent: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.bento, paddingVertical: spacing.xs, borderRadius: radius.full, backgroundColor: colors.tint },
  dot: { width: 6, height: 6, borderRadius: radius.full },
  footer: { marginTop: 'auto', paddingTop: spacing.xs, gap: spacing.bento },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
