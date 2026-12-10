import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AssetRef } from '../../contracts/lookbook';
import { errorMessage } from '../../contracts/lookbook';
import { getDomainRuntime } from './runtime';

export const colors = { ink: '#123d3d', muted: '#4b6564', teal: '#075e59', aqua: '#c9f4e7', paper: '#f5f8f3', white: '#ffffff', line: '#d8e6df', error: '#8a2732' };
export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  content: { padding: 22, gap: 20, width: '100%', maxWidth: 1050, alignSelf: 'center', paddingBottom: 42 },
  eyebrow: { color: colors.teal, fontSize: 12, fontWeight: '700', letterSpacing: 2 },
  title: { color: colors.ink, fontSize: 34, fontWeight: '700', lineHeight: 40 },
  heading: { color: colors.ink, fontSize: 21, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 16, lineHeight: 24 },
  small: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  card: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, borderRadius: 24, padding: 20, gap: 14 },
  input: { borderWidth: 1, borderColor: '#78948a', borderRadius: 14, padding: 15, backgroundColor: colors.white, color: colors.ink, fontSize: 16, minHeight: 52 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  tile: { flexGrow: 1, flexBasis: 240, maxWidth: 480 },
  badge: { alignSelf: 'flex-start', borderRadius: 30, backgroundColor: colors.aqua, paddingHorizontal: 12, paddingVertical: 6 },
});
export function Page({ title, eyebrow, children }: { title: string; eyebrow: string; children: ReactNode }) {
  let mode = '';
  try { mode = getDomainRuntime().domain.mode; } catch { /* The screen shows the session error. */ }
  return <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text style={styles.eyebrow}>{eyebrow}</Text><Text accessibilityRole="header" style={styles.title}>{title}</Text>
    {mode === 'fixture' && <View style={styles.badge}><Text style={{ color: colors.teal }}>Demo · prendas e inspiración de ejemplo</Text></View>}
    {children}
  </ScrollView>;
}
export function Button({ label, onPress, disabled = false, secondary = false }: { label: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
    style={{ paddingHorizontal: 20, paddingVertical: 14, minHeight: 50, borderRadius: 14, backgroundColor: secondary ? colors.white : colors.teal, borderWidth: 2, borderColor: focused ? colors.ink : secondary ? colors.line : colors.teal, opacity: disabled ? 0.55 : pressed ? 0.8 : 1 }}>
    <Text style={{ fontSize: 15, fontWeight: '700', textAlign: 'center', color: secondary ? colors.teal : colors.white }}>{label}</Text>
  </Pressable>;
}
export function Notice({ message, retry }: { message: string; retry?: () => void }) {
  return <View style={[styles.card, { borderColor: '#dbb7bd' }]}><Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: colors.error, fontSize: 15, lineHeight: 22 }}>{message}</Text>{retry && <Button label="Reintentar" onPress={retry} secondary />}</View>;
}
export function Loading({ label = 'Cargando…' }: { label?: string }) {
  return <View style={[styles.card, styles.row]}><ActivityIndicator color={colors.teal} /><Text accessibilityLiveRegion="polite" style={styles.body}>{label}</Text></View>;
}
export function Art({ asset, label, height = 220 }: { asset: AssetRef; label: string; height?: number }) {
  const [resolved, setResolved] = useState<{ key: string; uri?: string; failed?: boolean }>();
  const { bucket, path } = asset;
  const key = bucket + '/' + path;
  useEffect(() => { let active = true;
    Promise.resolve().then(() => getDomainRuntime().domain.resolveAsset({ bucket, path }))
      .then((uri) => { if (active) setResolved({ key, uri }); }).catch(() => { if (active) setResolved({ key, failed: true }); });
    return () => { active = false; };
  }, [bucket, path, key]);
  const { uri, failed } = resolved?.key === key ? resolved : {};
  return <View style={{ height, borderRadius: 18, overflow: 'hidden', backgroundColor: '#edf2ea', alignItems: 'center', justifyContent: 'center' }}>
    {uri && !failed ? <Image source={{ uri }} accessibilityLabel={label} style={{ width: '100%', height: '100%' }} resizeMode="contain" onError={() => setResolved({ key, failed: true })} /> : failed ? <Text style={styles.small}>Imagen no disponible</Text> : <ActivityIndicator color={colors.teal} />}
  </View>;
}
export function caught(error: unknown) { return errorMessage(error); }
