import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  COLOR_OPTIONS,
  SEASON_OPTIONS,
  STYLE_TAG_OPTIONS,
} from '../../contracts/wardrobe/index.ts';
import { Chip, colors, GarmentPhoto, seasonAccent, styles, swatchColor } from './ui.tsx';
import { useGarmentTags } from './useGarmentTags.ts';
import { Text } from '../../ui/Text.tsx';
import { t, tWord } from '../../i18n/translate';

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
            accessibilityLabel={t('Volver')}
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
          <Text style={[styles.small, { flex: 1, textAlign: 'center' }]}>{t('Confirmar detalles')}</Text>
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
                {t('Ya está en tu armario')}
              </Text>
              <Text style={[styles.body, { textAlign: 'center', maxWidth: 360 }]}>
                {t('Hemos guardado las etiquetas. Podrás usar esta prenda en tus combinaciones.')}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Ir a mi armario')}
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
                {t('Ir a mi armario')}
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <View style={{ gap: 2 }}>
              <Text style={styles.eyebrow}>
                {tag.status === 'loading'
                  ? t('Analizando tu prenda…')
                  : tag.source === 'ai'
                    ? t('Toca cualquier etiqueta para ajustarla')
                    : t('Completa los detalles')}
              </Text>
              <Text accessibilityRole="header" style={styles.title}>
                {tag.status === 'loading'
                  ? t('Un momento')
                  : tag.source === 'ai'
                    ? t('Hemos detectado')
                    : t('Revisa tu prenda')}
              </Text>
            </View>

            {tag.source === 'ai' && tag.status !== 'loading' && (
              <View style={[styles.pill, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                <Ionicons name="sparkles" size={14} color={colors.onPrimary} />
                <Text style={{ color: colors.onPrimary, fontSize: 13, fontWeight: '600' }}>
                  {t('Hecho con IA')}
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
                    ? t('Repite la foto con una sola prenda o rellena las etiquetas a mano.')
                    : t('Puedes rellenar las etiquetas a mano o volver a intentar el análisis.')}
                </Text>
                {retakePhoto ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('Repetir foto')}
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
                    <Text style={{ color: colors.onPrimary, fontWeight: '600' }}>{t('Repetir foto')}</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('Volver a analizar')}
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
                      {t('Volver a analizar')}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            {tag.status === 'loading' ? (
              <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
                <Ionicons name="sparkles-outline" size={26} color={colors.onPrimary} />
                <Text accessibilityLiveRegion="polite" style={styles.body}>
                  {t('Detectando categoría, color, temporada y estilo…')}
                </Text>
              </View>
            ) : (
              <>
                <Section title={t('Categoría')}>
                  {CATEGORIES.map((category) => (
                    <Chip
                      key={category}
                      label={tWord(CATEGORY_LABELS[category])}
                      selected={tag.tags.category === category}
                      onPress={() => tag.setCategory(category)}
                      accessibilityLabel={t('Categoría: ') + tWord(CATEGORY_LABELS[category])}
                    />
                  ))}
                </Section>

                <Section title={t('Color')}>
                  {colorOptions.map((colorName) => (
                    <Chip
                      key={colorName}
                      label={tWord(colorName)}
                      swatch={swatchColor(colorName)}
                      selected={tag.tags.colors.includes(colorName)}
                      onPress={() => tag.toggleColor(colorName)}
                      accessibilityLabel={t('Color: ') + tWord(colorName)}
                    />
                  ))}
                </Section>

                <Section title={t('Temporada')}>
                  {seasonOptions.map((season) => (
                    <Chip
                      key={season}
                      label={tWord(season)}
                      swatch={seasonAccent(season)}
                      selected={tag.tags.seasons.includes(season)}
                      onPress={() => tag.toggleSeason(season)}
                      accessibilityLabel={t('Temporada: ') + tWord(season)}
                    />
                  ))}
                </Section>

                <Section title={t('Estilo')}>
                  {styleOptions.map((style) => (
                    <Chip
                      key={style}
                      label={tWord(style)}
                      selected={tag.tags.styleTags.includes(style)}
                      onPress={() => tag.toggleStyle(style)}
                      accessibilityLabel={t('Estilo: ') + tWord(style)}
                    />
                  ))}
                </Section>

                {tag.status === 'error' && tag.error && (
                  <View style={[styles.card, { backgroundColor: colors.errorBg }]}>
                    <Text accessibilityRole="alert" style={{ color: colors.error, fontSize: 15 }}>
                      {t(tag.error.message)}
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
                  accessibilityLabel={t('Guardar en mi armario')}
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
                    {isSaving ? t('Guardando…') : t('Guardar en mi armario')}
                  </Text>
                </Pressable>
                {!tag.canSave && (
                  <Text style={[styles.small, { textAlign: 'center' }]}>
                    {t('Elige al menos un color y una temporada para guardar.')}
                  </Text>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('Repetir foto')}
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
                    {t('Repetir foto')}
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
