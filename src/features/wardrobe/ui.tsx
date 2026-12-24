import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { CATEGORY_LABELS } from '../../contracts/wardrobe/index.ts';
import type { Category, GarmentRef } from '../../contracts/wardrobe/index.ts';
import { localDemoImage } from './demoAssets.ts';
import { getWardrobeRuntime } from './runtime.ts';
import { colors } from './theme.ts';
import { Text, TextInput } from '../../ui/Text.tsx';
import { t, tWord } from '../../i18n/translate';

export { colors } from './theme.ts';

const SWATCHES: Record<string, string> = {
  blanco: '#FFFFFF',
  negro: '#1E2A2B',
  azul: '#626EA9',
  rosa: '#C06378',
  beige: '#D8C3A5',
  marrón: '#8B5E3C',
  gris: '#9AA5A6',
  verde: '#8FC658',
  rojo: '#AE2B33',
  amarillo: '#EDE35B',
  lila: '#9C7AC0',
};

const SEASON_ACCENTS: Record<string, string> = {
  primavera: colors.jasmineGreen,
  verano: colors.summerSun,
  otoño: colors.fruitDove,
  invierno: colors.bajaBlue,
  todas: colors.outline,
};

export function swatchColor(name: string): string {
  return SWATCHES[name.toLocaleLowerCase('es')] ?? colors.outline;
}

export function seasonAccent(name: string): string {
  return SEASON_ACCENTS[name.toLocaleLowerCase('es')] ?? colors.outline;
}

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  content: {
    padding: 20,
    paddingBottom: 48,
  },
  inner: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    gap: 16,
  },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  small: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 28,
    padding: 16,
    gap: 12,
  },
  pill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    backgroundColor: colors.tint,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.card,
    color: colors.ink,
    fontSize: 15,
    minHeight: 48,
    flex: 1,
  },
  filterLabel: { color: colors.ink, fontSize: 13, fontWeight: '700', letterSpacing: 0.2 },
  chipRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  gridRow: { flexDirection: 'row', gap: 12, alignItems: 'stretch' },
  gridSpacer: { flex: 1 },
  photoWrap: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },
  photo: { width: '100%', height: '100%' },
  tileTitle: { color: colors.ink, fontSize: 16, fontWeight: '500', lineHeight: 22 },
  eyebrow: { color: colors.muted, fontSize: 14 },
  title: { color: colors.ink, fontSize: 28, fontWeight: '700', lineHeight: 34 },
  countPillText: { color: colors.ink, fontSize: 13, fontWeight: '500' },
});

export function DemoBadge() {
  return (
    <View style={styles.pill}>
      <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '500' }}>
        {t('Demo · prendas de ejemplo')}
      </Text>
    </View>
  );
}

export function CountPill({ children }: { children: string }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.countPillText}>{children}</Text>
    </View>
  );
}

export function Button({
  label,
  onPress,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={{
        minHeight: 48,
        paddingHorizontal: 22,
        paddingVertical: 12,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: secondary ? colors.card : colors.primary,
        borderWidth: 1.5,
        borderColor: focused ? colors.ink : secondary ? colors.controlBorder : colors.primary,
        opacity: pressed ? 0.85 : 1,
      }}
    >
      <Text
        style={{
          fontSize: 15,
          fontWeight: '700',
          color: secondary ? colors.ink : colors.onPrimary,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function LinkButton({ label, href }: { label: string; href: '/garments/new' }) {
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
          backgroundColor: colors.primary,
          opacity: pressed ? 0.85 : 1,
        }}
      >
        <Text style={{ fontSize: 15, fontWeight: '700', color: colors.onPrimary }}>{label}</Text>
      </Pressable>
    </Link>
  );
}

function Chip({
  label,
  selected,
  onPress,
  accessibilityLabel,
  swatch,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  swatch?: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        minHeight: 44,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 999,
        borderWidth: selected ? 2 : 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        justifyContent: 'center',
        backgroundColor: selected ? colors.primary : colors.card,
        borderColor: focused || selected ? colors.ink : colors.controlBorder,
      }}
    >
      {swatch && (
        <View
          style={{
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: swatch,
            borderWidth: 1,
            borderColor: colors.outline,
          }}
        />
      )}
      <Text style={{ fontSize: 13, fontWeight: '500', color: colors.onPrimary }}>{label}</Text>
    </Pressable>
  );
}

export function SearchField({
  value,
  onChangeText,
}: {
  value: string;
  onChangeText: (text: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderWidth: 1.5,
          borderColor: focused ? colors.ink : colors.controlBorder,
          borderRadius: 999,
          paddingLeft: 16,
          backgroundColor: colors.card,
        }}
      >
        <Ionicons name="search" size={20} color={colors.muted} />
        <TextInput
          accessibilityLabel={t('Buscar prendas')}
          placeholder={t('Buscar prendas, colores…')}
          placeholderTextColor={colors.muted}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.input, { borderWidth: 0, backgroundColor: 'transparent', paddingLeft: 0 }]}
        />
        {value.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Borrar búsqueda')}
            onPress={() => onChangeText('')}
            style={{
              width: 44,
              height: 44,
              borderRadius: 999,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close-circle" size={20} color={colors.muted} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.filterLabel}>{title}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ width: '100%' }}
        contentContainerStyle={styles.chipRow}
      >
        {children}
      </ScrollView>
    </View>
  );
}

export function CategoryChips({
  categories,
  selected,
  onSelect,
}: {
  categories: Category[];
  selected?: Category;
  onSelect: (category?: Category) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ width: '100%' }}
      contentContainerStyle={styles.chipRow}
      accessibilityLabel={t('Categorías')}
    >
      <Chip label={t('Todas')} selected={!selected} onPress={() => onSelect(undefined)} />
      {categories.map((category) => (
        <Chip
          key={category}
          label={tWord(CATEGORY_LABELS[category])}
          selected={selected === category}
          onPress={() => onSelect(category)}
          accessibilityLabel={t('Categoría: ') + tWord(CATEGORY_LABELS[category])}
        />
      ))}
    </ScrollView>
  );
}

export function ValueChips({
  title,
  values,
  selected,
  onToggle,
}: {
  title: string;
  values: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  if (values.length === 0) return null;
  return (
    <FilterSection title={title}>
      {values.map((value) => (
        <Chip
          key={value}
          label={tWord(value)}
          selected={selected.includes(value)}
          onPress={() => onToggle(value)}
          accessibilityLabel={title + ': ' + tWord(value)}
        />
      ))}
    </FilterSection>
  );
}

export function GarmentPhoto({ garment, height }: { garment: GarmentRef; height: number }) {
  const local = localDemoImage(garment.asset);
  const [remote, setRemote] = useState<{ uri?: string; failed?: boolean }>({});

  useEffect(() => {
    if (local !== undefined || garment.imageUrl || !garment.asset) return;
    let active = true;
    getWardrobeRuntime()
      .wardrobe.resolveAsset(garment.asset)
      .then((uri) => {
        if (active) setRemote({ uri });
      })
      .catch(() => {
        if (active) setRemote({ failed: true });
      });
    return () => {
      active = false;
    };
  }, [local, garment.imageUrl, garment.asset]);

  const uri = garment.imageUrl ?? remote.uri;
  const failed = remote.failed === true;
  const source = local ?? (uri ? { uri } : undefined);
  const season = garment.seasons[0];

  return (
    <View style={[styles.photoWrap, { height }]}>
      {season && (
        <View
          accessibilityLabel={t('Temporada: ') + tWord(season)}
          style={{
            position: 'absolute',
            top: 8,
            left: 8,
            zIndex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            borderRadius: 999,
            backgroundColor: colors.card,
            paddingHorizontal: 8,
            paddingVertical: 3,
          }}
        >
          <View
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: seasonAccent(season),
            }}
          />
          <Text style={{ color: colors.ink, fontSize: 11, fontWeight: '500' }}>{tWord(season)}</Text>
        </View>
      )}
      {source && !failed ? (
        <Image
          accessibilityLabel={t('Foto de ') + tWord(garment.name ?? CATEGORY_LABELS[garment.category])}
          source={source}
          style={styles.photo}
          resizeMode="contain"
          onError={() => setRemote({ failed: true })}
        />
      ) : (
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Ionicons name="image-outline" size={26} color={colors.muted} />
          <Text style={styles.small}>{failed ? t('Imagen no disponible') : t('Cargando…')}</Text>
        </View>
      )}
    </View>
  );
}

function ColorSwatches({ garment }: { garment: GarmentRef }) {
  if (garment.colors.length === 0) return null;
  return (
    <View
      accessibilityLabel={t('Colores: ') + garment.colors.map(tWord).join(', ')}
      style={{ flexDirection: 'row', gap: 4 }}
    >
      {garment.colors.slice(0, 4).map((colorName) => (
        <View
          key={colorName}
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: swatchColor(colorName),
            borderWidth: colorName.toLocaleLowerCase('es') === 'blanco' ? 1 : 0,
            borderColor: colors.outline,
          }}
        />
      ))}
    </View>
  );
}

export function GarmentCard({ garment }: { garment: GarmentRef }) {
  const title = tWord(garment.name ?? CATEGORY_LABELS[garment.category]);
  const [pressed, setPressed] = useState(false);
  return (
    <Link href={{ pathname: '/garments/[id]', params: { id: garment.id } }} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title + ', ' + tWord(CATEGORY_LABELS[garment.category])}
        accessibilityHint={t('Abre el detalle de la prenda')}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={{
          flex: 1,
          backgroundColor: colors.card,
          borderRadius: 28,
          padding: 12,
          gap: 8,
          opacity: pressed ? 0.9 : 1,
        }}
      >
        <GarmentPhoto garment={garment} height={144} />
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <ColorSwatches garment={garment} />
          {garment.tryonable && <Ionicons name="sparkles-outline" size={14} color={colors.muted} />}
        </View>
        <View style={{ gap: 2, paddingHorizontal: 2 }}>
          <Text numberOfLines={1} style={styles.tileTitle}>
            {title}
          </Text>
          <Text numberOfLines={1} style={styles.small}>
            {tWord(CATEGORY_LABELS[garment.category])}
            {garment.colors.length > 0 ? ' · ' + garment.colors.map(tWord).join(', ') : ''}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}

export function GarmentGrid({ garments }: { garments: GarmentRef[] }) {
  const rows: GarmentRef[][] = [];
  for (let index = 0; index < garments.length; index += 2) {
    rows.push(garments.slice(index, index + 2));
  }
  return (
    <View style={{ gap: 12 }}>
      {rows.map((row) => (
        <View key={row[0].id} style={styles.gridRow}>
          {row.map((garment) => (
            <GarmentCard key={garment.id} garment={garment} />
          ))}
          {row.length === 1 && <View style={styles.gridSpacer} />}
        </View>
      ))}
    </View>
  );
}

export function LoadingState() {
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <ActivityIndicator color={colors.onPrimary} />
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {t('Cargando tu armario…')}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {[0, 1].map((index) => (
          <View
            key={index}
            style={{ flex: 1, height: 170, borderRadius: 20, backgroundColor: colors.surface }}
          />
        ))}
      </View>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={[styles.card, { backgroundColor: colors.errorBg }]}>
      <Text
        style={{ color: colors.error, fontSize: 15, lineHeight: 22 }}
        accessibilityLiveRegion="polite"
      >
        {message}
      </Text>
      <View style={{ alignItems: 'flex-start' }}>
        <Button label={t('Reintentar')} onPress={onRetry} secondary />
      </View>
    </View>
  );
}

export function EmptyWardrobe() {
  return (
    <View style={[styles.card, { alignItems: 'center', paddingVertical: 40, gap: 14 }]}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 999,
          backgroundColor: colors.tint,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="shirt-outline" size={30} color={colors.onPrimary} />
      </View>
      <Text
        accessibilityRole="header"
        style={{ color: colors.ink, fontSize: 20, fontWeight: '700' }}
      >
        {t('Tu armario está vacío')}
      </Text>
      <Text style={[styles.body, { textAlign: 'center', maxWidth: 420 }]}>
        {t('Añade las prendas que ya tienes para descubrir combinaciones con tu propio estilo.')}
      </Text>
      <LinkButton label={t('Añade tu primera prenda')} href="/garments/new" />
    </View>
  );
}

export function NoResults({ onClear }: { onClear: () => void }) {
  return (
    <View style={[styles.card, { alignItems: 'center', paddingVertical: 32, gap: 12 }]}>
      <Ionicons name="search-outline" size={32} color={colors.muted} />
      <Text style={{ color: colors.ink, fontSize: 18, fontWeight: '700', textAlign: 'center' }}>
        {t('Ninguna prenda coincide con los filtros')}
      </Text>
      <Text style={[styles.body, { textAlign: 'center', maxWidth: 420 }]}>
        {t('Prueba con otra categoría, color o temporada.')}
      </Text>
      <Button label={t('Limpiar filtros')} onPress={onClear} secondary />
    </View>
  );
}

export { Chip };
