import { useCallback, useState, type ReactNode } from 'react';
import { Image as ExpoImage } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import type { LookRef } from '../../contracts/lookbook';
import { colors, fontFamily, radius, spacing, touchTarget, typography } from '../../ui/theme';
import { LookRowView } from './LookCards';
import { garmentsThisMonth, isTryonLook, layoutLooks } from './lookbookLayout';
import { withPhotoConsent } from './photoConsent';
import { getDomainRuntime } from './runtime';
import { exportLookImage } from './sharing';
import { Button, caught, Loading, Notice, Page, styles } from './ui';
import { Text } from '../../ui/Text';
import { t } from '../../i18n/translate';

const ecoIcon = require('../../../assets/lookbook/eco.svg');
type Filter = 'looks' | 'tryons';

function Highlight({ count }: { count: number }) {
  return <View style={s.highlight}>
    <View style={s.highlightIcon} aria-hidden><ExpoImage source={ecoIcon} style={{ width: 22, height: 22 }} /></View>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={s.highlightTitle}>{t(count === 1 ? '1 prenda combinada este mes' : '{count} prendas combinadas este mes', { count })}</Text>
      <Text style={s.highlightText}>{t('Cada look sale de tu propio armario')}</Text>
    </View>
  </View>;
}

function Tab({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }} aria-selected={selected}
    hitSlop={{ top: 5, bottom: 5 }} onPress={onPress} style={[s.tab, selected && s.tabSelected]}>
    <Text style={s.tabText}>{label}</Text>
  </Pressable>;
}

export default function LookbookScreen({ headerAside }: { headerAside?: ReactNode } = {}) {
  const [looks, setLooks] = useState<LookRef[]>([]); const [busy, setBusy] = useState(true); const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('looks'); const [sharingId, setSharingId] = useState<string>(); const [shareError, setShareError] = useState('');
  const load = useCallback(async () => { setBusy(true); setError(''); try { setLooks(await getDomainRuntime().domain.listLooks()); } catch (e) { setError(caught(e)); } finally { setBusy(false); } }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const open = (look: LookRef) => router.push({ pathname: '/lookbook/[id]', params: { id: look.id } });
  async function shareImage(look: LookRef) {
    setSharingId(look.id); setShareError('');
    try { await exportLookImage(await getDomainRuntime().domain.resolveAsset(look.assets[0]), 'share'); }
    catch (e) { setShareError(caught(e)); } finally { setSharingId(undefined); }
  }
  function share(look: LookRef) {
    // Several garment photos: the look page lets the user choose which one to share.
    if (look.assets.length > 1 && !isTryonLook(look)) { open(look); return; }
    withPhotoConsent(look.assets[0], () => void shareImage(look));
  }

  const visible = filter === 'tryons' ? looks.filter(isTryonLook) : looks;
  const count = garmentsThisMonth(looks, new Date());
  const ready = !error && looks.length > 0; // keep the grid while it reloads on focus
  return <Page eyebrow={t('Tus outfits guardados')} title={t('Looks para repetir.')} aside={headerAside}>
    {busy && !looks.length && <Loading />}{error && <Notice message={error} retry={() => void load()} />}
    {!busy && !error && !looks.length && <View style={styles.card}><Text style={styles.heading}>{t('Tu próximo favorito empieza aquí')}</Text><Text style={styles.body}>{t('Guarda una combinación desde Tu versión o desde un outfit. Este espacio irá creciendo contigo.')}</Text><Button label={t('Buscar inspiración')} onPress={() => router.push('/inspiration')} /></View>}
    {ready && <View style={s.content}>
      {count > 0 && <Highlight count={count} />}
      <View style={s.tabs} accessibilityRole="tablist">
        <Tab label={t('Looks')} selected={filter === 'looks'} onPress={() => setFilter('looks')} />
        <Tab label={t('Probados')} selected={filter === 'tryons'} onPress={() => setFilter('tryons')} />
      </View>
      {shareError && <Notice message={shareError} />}
      {!visible.length && <View style={styles.card}><Text style={styles.body}>{t('Aún no has guardado ningún look del probador.')}</Text><Button label={t('Ir al probador')} onPress={() => router.push('/what-to-wear')} secondary /></View>}
      <View style={{ gap: spacing.bento }}>
        {layoutLooks(visible).map((row) => <LookRowView key={row.kind === 'wide' ? row.look.id : row.kind === 'bento' ? row.tall.id : row.looks[0].id} row={row} onOpen={open} onShare={share} sharingId={sharingId} />)}
      </View>
    </View>}
  </Page>;
}

const s = StyleSheet.create({
  // Same proportions as the phone design on wide screens.
  content: { gap: spacing.md, width: '100%', maxWidth: 560 },
  highlight: { flexDirection: 'row', alignItems: 'center', gap: spacing.bento, padding: spacing.md, borderRadius: radius.card, backgroundColor: colors.primary },
  highlightIcon: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  highlightTitle: { ...typography.titleMd, fontFamily, color: colors.onPrimary },
  highlightText: { ...typography.bodySm, fontFamily, color: colors.onPrimary },
  tabs: { flexDirection: 'row', gap: spacing.sm, minHeight: touchTarget, alignItems: 'center' },
  tab: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.full, borderWidth: 1, borderColor: colors.outlineVariant, backgroundColor: colors.card },
  tabSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.labelMd, fontFamily, color: colors.ink },
});
