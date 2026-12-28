/** Look cards of the Figma «Lookbook» (GWk0pP2q8E0lZ5l1wbmMY7, 1:1495): tall, small and wide. */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image as ExpoImage } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import type { AssetRef, LookRef } from '../../contracts/lookbook';
import { colors, fontFamily, radius, spacing, touchTarget, typography } from '../../ui/theme';
import { COLLAGE_GAP, TRYON_HEIGHT, collageTileHeight, isTryonLook, lookDate, piecesLabel } from './lookbookLayout';
import type { LookRow } from './lookbookLayout';
import { useAssetUri } from './ui';
import { Text } from '../../ui/Text';
import { t } from '../../i18n/translate';

const SHARE = 36;
const shareIcon = require('../../../assets/lookbook/share.svg');

type CardActions = { onOpen: (look: LookRef) => void; onShare: (look: LookRef) => void; sharingId?: string };

function Photo({ asset, fit }: { asset?: AssetRef; fit: 'cover' | 'contain' }) {
  const { uri, failed, onError } = useAssetUri(asset);
  if (!asset || failed) return <MaterialIcons name="checkroom" size={22} color={colors.muted} />;
  if (!uri) return <ActivityIndicator color={colors.ink} />;
  return <ExpoImage source={{ uri }} style={s.fill} contentFit={fit} contentPosition={fit === 'cover' ? 'top' : 'center'} onError={onError} />;
}

function Collage({ look, besideTryon = false }: { look: LookRef; besideTryon?: boolean }) {
  const assets = look.assets.slice(0, besideTryon ? 4 : 2);
  const rows = assets.length > 2 ? [assets.slice(0, 2), assets.slice(2)] : [assets];
  const height = collageTileHeight(rows.length, besideTryon);
  return <View style={s.collage}>
    {rows.map((row, i) => <View key={i} style={s.collageRow}>
      {(row.length ? row : [undefined]).map((asset, j) => <View key={j} style={[s.tile, { height }]}><Photo asset={asset} fit="contain" /></View>)}
    </View>)}
  </View>;
}

/**
 * The whole card opens the look; share is a sibling on top, never nested inside the other button
 * (nested buttons are invalid on web and hidden from screen readers on iOS).
 */
function CardShell({ look, style, shareStyle, children, onOpen, onShare, sharingId }: CardActions & {
  look: LookRef; style: object; shareStyle: object; children: React.ReactNode;
}) {
  const [active, setActive] = useState(false);
  const sharing = sharingId === look.id;
  return <View style={s.shell}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Ver ') + look.name} onPress={() => onOpen(look)}
      onFocus={() => setActive(true)} onBlur={() => setActive(false)} style={[s.card, style, active && s.focused]}>
      {children}
    </Pressable>
    <View style={[s.shareSlot, shareStyle]} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel={t('Compartir ') + look.name} accessibilityState={{ disabled: !!sharingId, busy: sharing }}
        disabled={!!sharingId || !look.assets.length} hitSlop={(touchTarget - SHARE) / 2} onPress={() => onShare(look)}
        style={[s.share, !look.assets.length && { opacity: 0.45 }]}>
        {sharing ? <ActivityIndicator size="small" color={colors.card} /> : <ExpoImage source={shareIcon} style={s.shareIcon} />}
      </Pressable>
    </View>
  </View>;
}

function Caption({ look, big, detail }: { look: LookRef; big?: boolean; detail: string }) {
  return <View style={s.caption}>
    <Text style={big ? s.nameBig : s.name} numberOfLines={2}>{look.name}</Text>
    <Text style={s.detail} numberOfLines={1}>{detail}</Text>
  </View>;
}

/** Try-on photo with the decorative dot of the design. */
function TallCard({ look, ...actions }: CardActions & { look: LookRef }) {
  return <CardShell look={look} style={s.tall} shareStyle={s.shareBottom} {...actions}>
    <View style={s.tryon}>
      <Photo asset={look.assets[0]} fit="cover" />
      <View style={s.dot} aria-hidden><View style={s.dotCore} /></View>
    </View>
    <Caption look={look} big detail={lookDate(look.createdAt, new Date()) + ' · Probado'} />
  </CardShell>;
}

function SmallCard({ look, besideTryon, ...actions }: CardActions & { look: LookRef; besideTryon?: boolean }) {
  return <CardShell look={look} style={s.small} shareStyle={s.shareBottom} {...actions}>
    <Collage look={look} besideTryon={besideTryon} />
    <Caption look={look} detail={lookDate(look.createdAt, new Date())} />
  </CardShell>;
}

function WideCard({ look, ...actions }: CardActions & { look: LookRef }) {
  const tryon = isTryonLook(look);
  const date = lookDate(look.createdAt, new Date());
  return <CardShell look={look} style={s.wide} shareStyle={s.shareMiddle} {...actions}>
    {tryon
      ? <View style={[s.thumb, s.thumbTryon]}><Photo asset={look.assets[0]} fit="cover" /></View>
      : look.assets.slice(0, 2).map((asset, i) => <View key={i} style={s.thumb}><Photo asset={asset} fit="contain" /></View>)}
    <View style={s.wideText}>
      <Text style={s.nameBig} numberOfLines={2}>{look.name}</Text>
      <Text style={s.detail} numberOfLines={1}>{date + ' · ' + (tryon ? t('Probado') : piecesLabel(look.garmentIds.length))}</Text>
    </View>
  </CardShell>;
}

export function LookRowView({ row, ...actions }: CardActions & { row: LookRow }) {
  if (row.kind === 'wide') return <WideCard look={row.look} {...actions} />;
  if (row.kind === 'bento') return <View style={s.row}>
    <View style={s.half}><TallCard look={row.tall} {...actions} /></View>
    <View style={[s.half, { gap: spacing.bento }]}>
      {row.small.map((look) => <SmallCard key={look.id} look={look} {...actions} />)}
    </View>
  </View>;
  const mixed = isTryonLook(row.looks[0]) !== isTryonLook(row.looks[1]);
  return <View style={s.row}>{row.looks.map((look) => <View key={look.id} style={s.half}>
    {isTryonLook(look) ? <TallCard look={look} {...actions} /> : <SmallCard look={look} besideTryon={mixed} {...actions} />}
  </View>)}</View>;
}

const s = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  row: { flexDirection: 'row', gap: spacing.bento, alignItems: 'stretch' },
  half: { flex: 1, minWidth: 0 },
  shell: { flexGrow: 1 },
  card: { flexGrow: 1, backgroundColor: colors.card, borderRadius: radius.card, borderWidth: 2, borderColor: colors.card },
  focused: { borderColor: colors.ink },
  // The 2 px focus border is part of the 10/12 px padding of the design.
  tall: { padding: 8, gap: spacing.sm },
  small: { padding: 8, gap: spacing.sm, justifyContent: 'space-between', minHeight: 166 },
  wide: { padding: 10, minHeight: 80, paddingRight: 10 + SHARE + spacing.bento, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tryon: { height: TRYON_HEIGHT, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: '30%', left: '48%', width: 24, height: 24, borderRadius: radius.full, backgroundColor: 'rgba(255,255,255,0.85)', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 8px 24px rgba(30,42,43,0.12)' },
  dotCore: { width: 8, height: 8, borderRadius: radius.full, backgroundColor: colors.ink },
  collage: { gap: COLLAGE_GAP },
  collageRow: { flexDirection: 'row', gap: COLLAGE_GAP },
  tile: { flex: 1, minWidth: 0, padding: 6, borderRadius: radius.sm, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 56, height: 56, padding: 6, borderRadius: radius.lg, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  thumbTryon: { width: 72, height: 96, padding: 0, overflow: 'hidden', backgroundColor: colors.tint },
  wideText: { flex: 1, minWidth: 0, paddingLeft: spacing.xs },
  caption: { minHeight: SHARE + 2, justifyContent: 'center', paddingLeft: spacing.xs, paddingRight: spacing.xs + SHARE + spacing.xs },
  name: { ...typography.labelLg, fontFamily, color: colors.ink },
  nameBig: { ...typography.titleMd, fontFamily, color: colors.ink },
  detail: { ...typography.bodySm, fontFamily, color: colors.muted },
  shareSlot: { position: 'absolute' },
  shareBottom: { right: 14, bottom: 11 },
  shareMiddle: { right: 12, top: 0, bottom: 0, justifyContent: 'center' },
  share: { width: SHARE, height: SHARE, borderRadius: radius.full, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  shareIcon: { width: 16, height: 16 },
});
