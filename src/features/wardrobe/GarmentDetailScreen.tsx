import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { CATEGORY_LABELS } from '../../contracts/wardrobe/index.ts';
import { colors, GarmentPhoto, seasonAccent, styles, swatchColor } from './ui.tsx';
import { useGarmentDetail } from './useGarmentDetail.ts';
import { Text } from '../../ui/Text.tsx';
import { dateLocale, t, tWord } from '../../i18n/translate';

function wornLabel(count: number): string {
  if (count === 0) return t('Sin usos todavía');
  if (count === 1) return t('Usada 1 vez');
  return t('Usada {count} veces', { count });
}

function formatDate(value?: string): string {
  if (!value) return t('Todavía no');
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return date.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return value.slice(0, 10);
  }
}

function IconButton({
  icon,
  label,
  onPress,
  destructive = false,
}: {
  icon: 'arrow-back' | 'create-outline' | 'trash-outline';
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: 44,
        height: 44,
        borderRadius: 999,
        backgroundColor: colors.card,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={icon} size={22} color={destructive ? colors.error : colors.onPrimary} />
    </Pressable>
  );
}

function Tag({ label, swatch }: { label: string; swatch?: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: colors.card,
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 8,
      }}
    >
      {swatch && (
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: swatch }} />
      )}
      <Text style={{ fontSize: 13, fontWeight: '500', color: colors.onPrimary }}>{label}</Text>
    </View>
  );
}

function Stat({ title, subtitle, tint }: { title: string; subtitle: string; tint?: boolean }) {
  return (
    <View style={[styles.card, { flex: 1, backgroundColor: tint ? colors.tint : colors.card }]}>
      <Text style={{ color: colors.ink, fontSize: 22, fontWeight: '700' }}>{title}</Text>
      <Text style={styles.small}>{subtitle}</Text>
    </View>
  );
}

function OutfitCard({
  outfit,
}: {
  outfit: { id: string; occasion?: string; explanation?: string; garmentIds: string[] };
}) {
  const title = tWord(outfit.occasion ?? 'Outfit');
  const [pressed, setPressed] = useState(false);
  return (
    <Link href={{ pathname: '/outfits/[id]', params: { id: outfit.id } }} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Abrir outfit ') + title}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={{
          width: 168,
          backgroundColor: colors.card,
          borderRadius: 28,
          padding: 10,
          gap: 8,
          opacity: pressed ? 0.9 : 1,
        }}
      >
        <View
          style={{
            height: 120,
            borderRadius: 18,
            backgroundColor: colors.tint,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="shirt-outline" size={30} color={colors.onPrimary} />
        </View>
        <View style={{ gap: 2, paddingHorizontal: 2 }}>
          <Text numberOfLines={1} style={styles.tileTitle}>
            {title}
          </Text>
          <Text numberOfLines={1} style={styles.small}>
            {outfit.garmentIds.length} {t('piezas')}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}

export function GarmentDetailScreen({ id }: { id: string }) {
  const detail = useGarmentDetail(id);
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);

  return (
    <>
      <ScrollView style={styles.page} contentContainerStyle={styles.content}>
        <View style={styles.inner}>
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <IconButton icon="arrow-back" label={t('Volver')} onPress={() => router.back()} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <IconButton
                icon="create-outline"
                label={t('Editar prenda')}
                onPress={() => router.push({ pathname: '/garments/[id]/tags', params: { id } })}
              />
              <IconButton
                icon="trash-outline"
                label={t('Eliminar prenda')}
                destructive
                onPress={() => setConfirm(true)}
              />
            </View>
          </View>

          {detail.status === 'loading' && (
            <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
              <Ionicons name="shirt-outline" size={26} color={colors.onPrimary} />
              <Text accessibilityLiveRegion="polite" style={styles.body}>
                {t('Cargando tu prenda…')}
              </Text>
            </View>
          )}

          {detail.status === 'error' && (
            <View style={[styles.card, { backgroundColor: colors.errorBg }]}>
              <Text accessibilityRole="alert" style={{ color: colors.error, fontSize: 15 }}>
                {t(detail.error.message)}
              </Text>
            </View>
          )}

          {detail.status === 'ready' && (
            <>
              <View style={styles.card}>
                <GarmentPhoto garment={detail.garment} height={240} />
                {detail.garment.archived && (
                  <View
                    style={[styles.pill, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}
                  >
                    <Ionicons name="archive-outline" size={14} color={colors.onPrimary} />
                    <Text style={{ color: colors.onPrimary, fontSize: 13, fontWeight: '600' }}>
                      {t('Archivada')}
                    </Text>
                  </View>
                )}
              </View>

              <View style={{ gap: 6 }}>
                <Text style={styles.eyebrow}>
                  {tWord(CATEGORY_LABELS[detail.garment.category])}
                  {detail.garment.colors.length > 0 ? ' · ' + detail.garment.colors.map(tWord).join(', ') : ''}
                </Text>
                <Text accessibilityRole="header" style={styles.title}>
                  {tWord(detail.garment.name ?? CATEGORY_LABELS[detail.garment.category])}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                  {detail.garment.colors.map((colorName) => (
                    <Tag
                      key={'color-' + colorName}
                      label={tWord(colorName)}
                      swatch={swatchColor(colorName)}
                    />
                  ))}
                  {detail.garment.seasons.map((season) => (
                    <Tag key={'season-' + season} label={tWord(season)} swatch={seasonAccent(season)} />
                  ))}
                  {detail.garment.styleTags.map((tag) => (
                    <Tag key={'tag-' + tag} label={tWord(tag)} />
                  ))}
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Stat
                  title={wornLabel(detail.usage.wornCount)}
                  subtitle={t('Desde el historial de uso')}
                  tint
                />
                <Stat title={formatDate(detail.usage.lastWornAt)} subtitle={t('Última vez')} />
              </View>

              {detail.garment.archived && (
                <View style={[styles.card, { backgroundColor: colors.warningBg }]}>
                  <Text style={{ color: colors.warning, fontSize: 14, lineHeight: 21 }}>
                    {t('Esta prenda está archivada: conserva su historial pero no aparecerá en nuevas propuestas.')}
                  </Text>
                </View>
              )}

              {detail.action.error && (
                <View style={[styles.card, { backgroundColor: colors.errorBg }]}>
                  <Text accessibilityRole="alert" style={{ color: colors.error, fontSize: 15 }}>
                    {detail.action.error}
                  </Text>
                </View>
              )}

              <View style={{ gap: 10 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text style={{ color: colors.ink, fontSize: 18, fontWeight: '700' }}>
                    {t('Outfits con esta prenda')}
                  </Text>
                  <Text style={styles.small}>
                    {detail.usage.outfits.length}{' '}
                    {detail.usage.outfits.length === 1 ? 'look' : 'looks'}
                  </Text>
                </View>
                {detail.usage.outfits.length === 0 ? (
                  <View style={[styles.card, { alignItems: 'center', gap: 6 }]}>
                    <Ionicons name="albums-outline" size={28} color={colors.muted} />
                    <Text style={styles.body}>
                      {t('Aún no has vestido esta prenda en ningún outfit.')}
                    </Text>
                  </View>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ width: '100%' }}
                    contentContainerStyle={{ flexDirection: 'row', gap: 12, paddingVertical: 2 }}
                  >
                    {detail.usage.outfits.map((outfit) => (
                      <OutfitCard key={outfit.id} outfit={outfit} />
                    ))}
                  </ScrollView>
                )}
              </View>

              <Link href="/outfits/suggestions" asChild>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('Crear outfit con esta prenda')}
                  accessibilityState={{ disabled: detail.garment.archived }}
                  disabled={detail.garment.archived}
                  style={{
                    minHeight: 52,
                    borderRadius: 999,
                    backgroundColor: colors.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    gap: 8,
                    opacity: detail.garment.archived ? 0.55 : 1,
                  }}
                >
                  <Ionicons name="sparkles-outline" size={20} color={colors.onPrimary} />
                  <Text style={{ color: colors.onPrimary, fontSize: 15, fontWeight: '700' }}>
                    {t('Crear outfit con esta prenda')}
                  </Text>
                </Pressable>
              </Link>
            </>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={confirm}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirm(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(30,42,43,0.35)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <View style={[styles.card, { width: '100%', maxWidth: 420, gap: 14 }]}>
            <Text
              accessibilityRole="header"
              style={{ color: colors.ink, fontSize: 20, fontWeight: '700' }}
            >
              {t('Gestionar prenda')}
            </Text>
            <Text style={styles.body}>
              {t('Archivar conserva el historial y la oculta de nuevas propuestas. Eliminar borra la prenda y su imagen; no se podrá recuperar.')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Archivar prenda')}
              disabled={detail.action.busy === 'archive'}
              onPress={() => {
                setConfirm(false);
                void detail.archive();
              }}
              style={{
                minHeight: 48,
                borderRadius: 999,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>{t('Archivar')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Eliminar definitivamente')}
              disabled={detail.action.busy === 'delete'}
              onPress={() => {
                setConfirm(false);
                void detail.remove();
              }}
              style={{
                minHeight: 48,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: colors.error,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: colors.error, fontWeight: '700' }}>
                {t('Eliminar definitivamente')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Cancelar')}
              onPress={() => setConfirm(false)}
              style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ color: colors.muted, fontWeight: '600' }}>{t('Cancelar')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}
