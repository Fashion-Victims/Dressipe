import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  COLOR_OPTIONS,
  SEASON_OPTIONS,
  STYLE_TAG_OPTIONS,
} from '../../contracts/wardrobe/index.ts';
import { Chip, colors, GarmentPhoto, seasonAccent, styles, swatchColor } from './ui.tsx';
import { useGarmentTags } from './useGarmentTags.ts';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={[styles.card, { gap: 10 }]}>
      <Text style={styles.filterLabel}>{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  );
}

function unique(values: readonly string[], extra: string[]): string[] {
  return [...new Set([...values, ...extra])];
}

export function GarmentTagsScreen({ id }: { id: string }) {
  const tag = useGarmentTags(id);
  const router = useRouter();
  const isSaving = tag.status === 'saving';

  const retakePhoto = tag.noticeCode === 'NOT_A_GARMENT' || tag.noticeCode === 'MULTIPLE_GARMENTS';

  const colorOptions = unique(COLOR_OPTIONS, tag.tags.colors);
  const seasonOptions = unique(SEASON_OPTIONS, tag.tags.seasons);
  const styleOptions = unique(STYLE_TAG_OPTIONS, tag.tags.styleTags);

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.inner}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver"
            onPress={() => router.back()}
            style={{
              width: 44,
              height: 44,
              borderRadius: 999,
              backgroundColor: colors.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="arrow-back" size={22} color={colors.onPrimary} />
          </Pressable>
          <Text style={[styles.small, { flex: 1, textAlign: 'center' }]}>Confirmar detalles</Text>
          <View style={{ width: 44 }} />
        </View>

        {tag.garment && (
          <View style={styles.card}>
            <GarmentPhoto garment={tag.garment} height={200} />
          </View>
        )}

        {tag.status === 'saved' ? (
          <>
            <View style={[styles.card, { alignItems: 'center', gap: 10, paddingVertical: 28 }]}>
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
                <Ionicons name="checkmark" size={32} color={colors.onPrimary} />
              </View>
              <Text style={{ color: colors.ink, fontSize: 20, fontWeight: '700' }}>
                Ya está en tu armario
              </Text>
              <Text style={[styles.body, { textAlign: 'center', maxWidth: 360 }]}>
                Hemos guardado las etiquetas. Podrás usar esta prenda en tus combinaciones.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ir a mi armario"
              onPress={tag.goToCloset}
              style={{
                minHeight: 52,
                borderRadius: 999,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: colors.onPrimary, fontSize: 15, fontWeight: '700' }}>
                Ir a mi armario
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <View style={{ gap: 2 }}>
              <Text style={styles.eyebrow}>
                {tag.status === 'loading'
                  ? 'Analizando tu prenda…'
                  : tag.source === 'ai'
                    ? 'Toca cualquier etiqueta para ajustarla'
                    : 'Completa los detalles'}
              </Text>
              <Text accessibilityRole="header" style={styles.title}>
                {tag.status === 'loading'
                  ? 'Un momento'
                  : tag.source === 'ai'
                    ? 'Hemos detectado'
                    : 'Revisa tu prenda'}
              </Text>
            </View>

            {tag.source === 'ai' && tag.status !== 'loading' && (
              <View style={[styles.pill, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                <Ionicons name="sparkles" size={14} color={colors.onPrimary} />
                <Text style={{ color: colors.onPrimary, fontSize: 13, fontWeight: '600' }}>
                  Hecho con IA
                </Text>
              </View>
            )}

            {tag.notice && (
              <View style={[styles.card, { backgroundColor: colors.warningBg }]}>
                <Text style={{ color: colors.warning, fontSize: 14, lineHeight: 21 }}>
                  {tag.notice}
                </Text>
                <Text style={styles.small}>
                  {retakePhoto
                    ? 'Repite la foto con una sola prenda o rellena las etiquetas a mano.'
                    : 'Puedes rellenar las etiquetas a mano o volver a intentar el análisis.'}
                </Text>
                {retakePhoto ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Repetir foto"
                    onPress={() => router.replace('/garments/new')}
                    style={{
                      alignSelf: 'flex-start',
                      minHeight: 44,
                      paddingHorizontal: 16,
                      justifyContent: 'center',
                      borderRadius: 999,
                      borderWidth: 1.5,
                      borderColor: colors.controlBorder,
                      backgroundColor: colors.card,
                    }}
                  >
                    <Text style={{ color: colors.onPrimary, fontWeight: '600' }}>Repetir foto</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Volver a analizar"
                    onPress={tag.retryAi}
                    style={{
                      alignSelf: 'flex-start',
                      minHeight: 44,
                      paddingHorizontal: 16,
                      justifyContent: 'center',
                      borderRadius: 999,
                      borderWidth: 1.5,
                      borderColor: colors.controlBorder,
                      backgroundColor: colors.card,
                    }}
                  >
                    <Text style={{ color: colors.onPrimary, fontWeight: '600' }}>
                      Volver a analizar
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            {tag.status === 'loading' ? (
              <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
                <Ionicons name="sparkles-outline" size={26} color={colors.onPrimary} />
                <Text accessibilityLiveRegion="polite" style={styles.body}>
                  Detectando categoría, color, temporada y estilo…
                </Text>
              </View>
            ) : (
              <>
                <Section title="Categoría">
                  {CATEGORIES.map((category) => (
                    <Chip
                      key={category}
                      label={CATEGORY_LABELS[category]}
                      selected={tag.tags.category === category}
                      onPress={() => tag.setCategory(category)}
                      accessibilityLabel={'Categoría: ' + CATEGORY_LABELS[category]}
                    />
                  ))}
                </Section>

                <Section title="Color">
                  {colorOptions.map((colorName) => (
                    <Chip
                      key={colorName}
                      label={colorName}
                      swatch={swatchColor(colorName)}
                      selected={tag.tags.colors.includes(colorName)}
                      onPress={() => tag.toggleColor(colorName)}
                      accessibilityLabel={'Color: ' + colorName}
                    />
                  ))}
                </Section>

                <Section title="Temporada">
                  {seasonOptions.map((season) => (
                    <Chip
                      key={season}
                      label={season}
                      swatch={seasonAccent(season)}
                      selected={tag.tags.seasons.includes(season)}
                      onPress={() => tag.toggleSeason(season)}
                      accessibilityLabel={'Temporada: ' + season}
                    />
                  ))}
                </Section>

                <Section title="Estilo">
                  {styleOptions.map((style) => (
                    <Chip
                      key={style}
                      label={style}
                      selected={tag.tags.styleTags.includes(style)}
                      onPress={() => tag.toggleStyle(style)}
                      accessibilityLabel={'Estilo: ' + style}
                    />
                  ))}
                </Section>

                <View
                  style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.filterLabel}>Prueba virtual</Text>
                    <Text style={styles.small}>Permitir probar esta prenda con Clothsy.</Text>
                  </View>
                  <Switch
                    accessibilityLabel="Permitir prueba virtual"
                    value={tag.tags.tryonable}
                    onValueChange={tag.setTryonable}
                    trackColor={{ false: colors.muted, true: colors.primary }}
                    thumbColor={colors.card}
                  />
                </View>

                {tag.status === 'error' && tag.error && (
                  <View style={[styles.card, { backgroundColor: colors.errorBg }]}>
                    <Text accessibilityRole="alert" style={{ color: colors.error, fontSize: 15 }}>
                      {tag.error.message}
                    </Text>
                  </View>
                )}
                {tag.validation && (
                  <View style={[styles.card, { backgroundColor: colors.errorBg }]}>
                    <Text accessibilityRole="alert" style={{ color: colors.error, fontSize: 15 }}>
                      {tag.validation}
                    </Text>
                  </View>
                )}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Guardar en mi armario"
                  accessibilityState={{ disabled: !tag.canSave || isSaving }}
                  disabled={!tag.canSave || isSaving}
                  onPress={() => void tag.save()}
                  style={{
                    minHeight: 52,
                    borderRadius: 999,
                    backgroundColor: colors.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: !tag.canSave || isSaving ? 0.55 : 1,
                  }}
                >
                  <Text style={{ color: colors.onPrimary, fontSize: 15, fontWeight: '700' }}>
                    {isSaving ? 'Guardando…' : 'Guardar en mi armario'}
                  </Text>
                </Pressable>
                {!tag.canSave && (
                  <Text style={[styles.small, { textAlign: 'center' }]}>
                    Elige al menos un color y una temporada para guardar.
                  </Text>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Repetir foto"
                  onPress={() => router.replace('/garments/new')}
                  style={{
                    minHeight: 52,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: colors.controlBorder,
                    backgroundColor: colors.card,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: colors.onPrimary, fontSize: 15, fontWeight: '700' }}>
                    Repetir foto
                  </Text>
                </Pressable>
              </>
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
}
