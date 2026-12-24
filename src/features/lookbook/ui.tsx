import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AssetRef } from '../../contracts/lookbook';
import { errorMessage } from '../../contracts/lookbook';
import { getDomainRuntime } from './runtime';
import { colors, fontFamily, radius, spacing, typography } from '../../ui/theme';
import { Text } from '../../ui/Text';
import { t } from '../../i18n/translate';

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  content: { padding: spacing.page, gap: spacing.md, width: '100%', maxWidth: 1050, alignSelf: 'center', paddingBottom: 42 },
  eyebrow: { ...typography.bodyMd, color: colors.muted, fontFamily },
  title: { ...typography.displayLgMobile, color: colors.ink, fontFamily },
  heading: { ...typography.headlineMd, color: colors.ink, fontFamily },
  body: { ...typography.bodyLg, color: colors.muted, fontFamily },
  small: { ...typography.bodySm, color: colors.muted, fontFamily },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: spacing.md, gap: spacing.bento },
  input: { ...typography.bodyLg, fontFamily, borderWidth: 1, borderColor: colors.outline, borderRadius: radius.full, padding: spacing.md, backgroundColor: colors.card, color: colors.ink, minHeight: 52 },
  badge: { alignSelf: 'flex-start', borderRadius: radius.full, backgroundColor: colors.tint, paddingHorizontal: 12, paddingVertical: 6 },
});
/** `aside` (tab screens only): the profile avatar, next to the title, on a page without top bar. */
export function Page({ title, eyebrow, children, aside }: { title: string; eyebrow: string; children: ReactNode; aside?: ReactNode }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  let mode = '';
  try { mode = getDomainRuntime().domain.mode; } catch { /* The screen shows the session error. */ }
  const heading = <><Text style={styles.eyebrow}>{eyebrow}</Text><Text accessibilityRole="header" style={[styles.title, width >= 700 && { fontSize: 36, lineHeight: 44 }]}>{title}</Text></>;
  return <ScrollView style={styles.page} contentContainerStyle={[styles.content, aside ? { paddingTop: insets.top + spacing.lg } : null]} keyboardShouldPersistTaps="handled">
    {aside ? <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}><View style={{ flex: 1, gap: 2 }}>{heading}</View>{aside}</View> : heading}
    {mode === 'fixture' && <View style={styles.badge}><Text style={{ ...typography.bodySm, fontFamily, color: colors.ink }}>{t('Demo · prendas e inspiración de ejemplo')}</Text></View>}
    {children}
  </ScrollView>;
}
/** `compact`: less side padding, for two buttons in a row. */
export function Button({ label, onPress, disabled = false, secondary = false, compact = false }: { label: string; onPress: () => void; disabled?: boolean; secondary?: boolean; compact?: boolean }) {
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
    style={{ paddingHorizontal: compact ? 8 : 20, paddingVertical: 14, minHeight: 50, borderRadius: radius.full, backgroundColor: secondary ? colors.card : colors.primary, borderWidth: 2, borderColor: focused ? colors.ink : secondary ? colors.outlineVariant : colors.primary, opacity: disabled ? 0.55 : pressed ? 0.8 : 1 }}>
    <Text style={{ ...typography.labelLg, fontFamily, textAlign: 'center', color: colors.onPrimary }}>{label}</Text>
  </Pressable>;
}
export function Notice({ message, retry }: { message: string; retry?: () => void }) {
  return <View style={[styles.card, { backgroundColor: colors.errorBg }]}><Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ ...typography.bodyMd, fontFamily, color: colors.error }}>{t(message)}</Text>{retry && <Button label={t('Reintentar')} onPress={retry} secondary />}</View>;
}
export function Loading({ label = t('Cargando…') }: { label?: string }) {
  return <View style={[styles.card, styles.row]}><ActivityIndicator color={colors.ink} /><Text accessibilityLiveRegion="polite" style={styles.body}>{label}</Text></View>;
}
/** Private image URI of an asset; `failed` when it cannot be signed or loaded. */
export function useAssetUri(asset?: AssetRef) {
  const [resolved, setResolved] = useState<{ key: string; uri?: string; failed?: boolean }>();
  const bucket = asset?.bucket; const path = asset?.path;
  const key = bucket + '/' + path;
  useEffect(() => { if (!bucket || !path) return; let active = true;
    Promise.resolve().then(() => getDomainRuntime().domain.resolveAsset({ bucket, path }))
      .then((uri) => { if (active) setResolved({ key, uri }); }).catch(() => { if (active) setResolved({ key, failed: true }); });
    return () => { active = false; };
  }, [bucket, path, key]);
  const { uri, failed } = resolved?.key === key ? resolved : {};
  return { uri, failed, onError: () => setResolved({ key, failed: true }) };
}
export function Art({ asset, label, height = 220 }: { asset: AssetRef; label: string; height?: number }) {
  const { uri, failed, onError } = useAssetUri(asset);
  return <View style={{ height, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
    {uri && !failed ? <Image source={{ uri }} accessibilityLabel={label} style={{ width: '100%', height: '100%' }} resizeMode="contain" onError={onError} /> : failed ? <Text style={styles.small}>{t('Imagen no disponible')}</Text> : <ActivityIndicator color={colors.ink} />}
  </View>;
}
export function caught(error: unknown) { return errorMessage(error); }
