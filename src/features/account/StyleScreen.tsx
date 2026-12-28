import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, View } from 'react-native';
import {
  AppText,
  TextInput,
  Button,
  Chip,
  StatusBanner,
  colors,
  radius,
  spacing,
  touchTarget,
} from '@/ui';
import {
  COLOR_ORDER,
  FAVORITE_COLOR_OPTIONS,
  STYLE_OPTIONS,
  STYLE_ORDER,
  toggleOption,
} from '../../contracts/account/index.ts';
import type { CityRef, Failure, StyleId } from '../../contracts/account/index.ts';
import { getGeocoding, getProfileRuntime } from './onboardingRuntime.ts';
import {
  STYLE_NEXT_ROUTE,
  cityLabel,
  draftFromProfile,
  emptyDraft,
  pickCity,
  saveStyle,
  searchCityOptions,
  typeCity,
  type CitySearch,
  type StyleDraft,
} from './styleOnboarding.ts';
import { t, tWord } from '../../i18n/translate';

const styleImages: Record<StyleId, number> = {
  casual: require('../../../assets/account/onboarding-style/casual.jpeg'),
  classic: require('../../../assets/account/onboarding-style/classic.jpeg'),
  sporty: require('../../../assets/account/onboarding-style/sporty.jpeg'),
  boho: require('../../../assets/account/onboarding-style/boho.jpeg'),
  minimal: require('../../../assets/account/onboarding-style/minimal.jpeg'),
};

const SEARCH_DELAY_MS = 300;

function CheckBadge({ style }: { style?: object }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <MaterialIcons name="check" size={16} color={colors.onPrimary} />
    </View>
  );
}

function StyleCard({
  id,
  label,
  hint,
  selected,
  wide,
  onPress,
}: {
  id: StyleId;
  label: string;
  hint?: string;
  selected: boolean;
  wide?: boolean;
  onPress: () => void;
}) {
  // Plain style objects only: NativeWind's Pressable wrapper ignores style callbacks on native.
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={hint ? label + '. ' + hint : label}
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={{
        width: wide ? '100%' : undefined,
        flexBasis: wide ? '100%' : '47%',
        flexGrow: wide ? 0 : 1,
        borderRadius: radius.card,
        padding: 10,
        gap: wide ? spacing.md : spacing.sm,
        flexDirection: wide ? 'row' : 'column',
        alignItems: wide ? 'center' : 'stretch',
        backgroundColor: selected ? colors.tint : colors.card,
        borderWidth: 2,
        borderColor: selected ? colors.ink : 'transparent',
        transform: [{ scale: pressed ? 0.98 : 1 }],
      }}
    >
      <View
        style={{
          width: wide ? 112 : '100%',
          height: wide ? 96 : 112,
          borderRadius: radius.lg,
          overflow: 'hidden',
          backgroundColor: colors.surface,
        }}
      >
        <Image
          source={styleImages[id]}
          resizeMode="cover"
          style={{ width: '100%', height: '100%' }}
          accessibilityIgnoresInvertColors
        />
        {!wide && selected && <CheckBadge style={{ position: 'absolute', top: 8, right: 8 }} />}
      </View>
      {wide ? (
        <>
          <View style={{ flex: 1, gap: 2, paddingRight: spacing.sm }}>
            <AppText variant="titleMd">{label}</AppText>
            {hint && (
              <AppText variant="bodySm" tone="muted">
                {hint}
              </AppText>
            )}
          </View>
          {selected && <CheckBadge style={{ marginRight: spacing.sm }} />}
        </>
      ) : (
        <AppText variant="titleMd" style={{ paddingHorizontal: 6, paddingBottom: 4 }}>
          {label}
        </AppText>
      )}
    </Pressable>
  );
}

function CityOption({
  city,
  first,
  onPress,
}: {
  city: CityRef;
  first: boolean;
  onPress: () => void;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Elegir ') + cityLabel(city)}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={{
        minHeight: touchTarget,
        justifyContent: 'center',
        paddingHorizontal: spacing.md,
        backgroundColor: pressed ? colors.tint : colors.card,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.outlineVariant,
      }}
    >
      <AppText variant="bodyMd">{cityLabel(city)}</AppText>
    </Pressable>
  );
}

export function StyleScreen() {
  const router = useRouter();
  const [draft, setDraft] = useState<StyleDraft>(emptyDraft);
  const [search, setSearch] = useState<CitySearch>({ status: 'idle' });
  const [searching, setSearching] = useState(false);
  const [cityFocused, setCityFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const searchId = useRef(0);

  useEffect(() => {
    let active = true;
    getProfileRuntime()
      .profile.getProfile()
      .then((profile) => {
        if (active) setDraft(draftFromProfile(profile));
      })
      .catch(() => {
        // A missing profile just means an empty form.
      });
    return () => {
      active = false;
    };
  }, []);

  function runSearch(query: string) {
    const id = ++searchId.current;
    setSearching(true);
    void searchCityOptions(getGeocoding(), query).then((next) => {
      if (id !== searchId.current) return;
      setSearch(next);
      setSearching(false);
    });
  }

  useEffect(() => {
    if (draft.city) return;
    const timer = setTimeout(() => runSearch(draft.cityQuery), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft.cityQuery, draft.city]);

  function choose(city: CityRef) {
    searchId.current += 1;
    setSearching(false);
    setDraft((current) => pickCity(current, city));
    setFailure(null);
  }

  async function submit() {
    setSaving(true);
    setFailure(null);
    const outcome = await saveStyle(getProfileRuntime().profile, draft);
    setSaving(false);
    if (outcome.ok) router.push(outcome.next as never);
    else setFailure(outcome.failure);
  }

  const [gridStyles, wideStyle] = [STYLE_OPTIONS.slice(0, 4), STYLE_OPTIONS[4]];

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ flexGrow: 1, backgroundColor: colors.surface }}
    >
      <View
        style={{
          flexGrow: 1,
          width: '100%',
          maxWidth: 448,
          alignSelf: 'center',
          paddingHorizontal: spacing.page,
          paddingVertical: spacing.lg,
          justifyContent: 'space-between',
          gap: spacing.lg,
        }}
      >
        <View style={{ gap: spacing.lg }}>
          <View style={{ gap: spacing.bento }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Volver')}
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
                style={{
                  width: touchTarget,
                  height: touchTarget,
                  borderRadius: radius.full,
                  backgroundColor: colors.card,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MaterialIcons name="arrow-back" size={20} color={colors.ink} />
              </Pressable>
              <AppText variant="labelMd" tone="muted">
                {t('Paso 2 de 3')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Saltar este paso')}
                onPress={() => router.push(STYLE_NEXT_ROUTE as never)}
                style={{
                  minHeight: touchTarget,
                  justifyContent: 'center',
                  paddingHorizontal: spacing.sm,
                }}
              >
                <AppText variant="labelMd" tone="muted" style={{ textDecorationLine: 'underline' }}>
                  {t('Saltar')}
                </AppText>
              </Pressable>
            </View>
            <View
              accessibilityRole="progressbar"
              accessibilityLabel={t('Paso 2 de 3 del registro')}
              accessibilityValue={{ min: 0, max: 100, now: 66 }}
              style={{
                height: 6,
                borderRadius: radius.full,
                backgroundColor: colors.outlineVariant,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width: '66.6%',
                  height: '100%',
                  borderRadius: radius.full,
                  backgroundColor: colors.primary,
                }}
              />
            </View>
          </View>

          <View style={{ gap: spacing.xs }}>
            <AppText variant="bodyMd" tone="muted">
              {t('Cuéntanos qué va contigo')}
            </AppText>
            <AppText variant="displayLgMobile" accessibilityRole="header">
              {t('Tu estilo')}
            </AppText>
          </View>

          <View
            accessibilityLabel={t('Elige tus estilos')}
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.bento }}
          >
            {gridStyles.map((option) => (
              <StyleCard
                key={option.id}
                id={option.id}
                label={tWord(option.label)}
                selected={draft.styles.includes(option.id)}
                onPress={() =>
                  setDraft((current) => ({
                    ...current,
                    styles: toggleOption(current.styles, option.id, STYLE_ORDER),
                  }))
                }
              />
            ))}
            <StyleCard
              id={wideStyle.id}
              label={tWord(wideStyle.label)}
              hint={wideStyle.hint && t(wideStyle.hint)}
              wide
              selected={draft.styles.includes(wideStyle.id)}
              onPress={() =>
                setDraft((current) => ({
                  ...current,
                  styles: toggleOption(current.styles, wideStyle.id, STYLE_ORDER),
                }))
              }
            />
          </View>

          <View style={{ gap: spacing.sm }}>
            <AppText variant="titleMd" accessibilityRole="header">
              {t('Colores favoritos')}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {FAVORITE_COLOR_OPTIONS.map((option) => (
                <Chip
                  key={option.id}
                  label={tWord(option.label)}
                  swatch={option.swatch}
                  selected={draft.colors.includes(option.id)}
                  onPress={() =>
                    setDraft((current) => ({
                      ...current,
                      colors: toggleOption(current.colors, option.id, COLOR_ORDER),
                    }))
                  }
                />
              ))}
            </View>
          </View>

          <View style={{ gap: spacing.sm }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'baseline',
                justifyContent: 'space-between',
              }}
            >
              <AppText variant="titleMd">{t('Tu ciudad')}</AppText>
              <AppText variant="bodySm" tone="muted">
                {t('Para outfits según el tiempo')}
              </AppText>
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                borderRadius: radius.full,
                backgroundColor: colors.card,
                borderWidth: 1.5,
                borderColor: cityFocused ? colors.ink : colors.controlBorder,
                paddingHorizontal: spacing.md,
                minHeight: touchTarget,
              }}
            >
              <MaterialIcons name="location-on" size={20} color={colors.muted} />
              <TextInput
                accessibilityLabel={t('Tu ciudad')}
                value={draft.cityQuery}
                onChangeText={(text) => {
                  setDraft((current) => typeCity(current, text));
                  setFailure(null);
                }}
                onFocus={() => setCityFocused(true)}
                onBlur={() => setCityFocused(false)}
                placeholder={t('Escribe tu ciudad')}
                placeholderTextColor={colors.muted}
                autoCorrect={false}
                autoComplete="off"
                textContentType="addressCity"
                style={{
                  flex: 1,
                  minHeight: touchTarget,
                  paddingVertical: 10,
                  color: colors.ink,
                  fontSize: 14,
                  outlineWidth: 0,
                }}
              />
              {searching && <ActivityIndicator size="small" color={colors.muted} />}
              {draft.city && <MaterialIcons name="check-circle" size={20} color={colors.success} />}
            </View>

            {!draft.city && search.status === 'results' && search.cities.length > 0 && (
              <View
                accessibilityLabel={t('Resultados de ciudades')}
                style={{
                  borderRadius: radius.md,
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.controlBorder,
                  overflow: 'hidden',
                }}
              >
                {search.cities.map((city, index) => (
                  <CityOption
                    key={city.name + city.latitude + city.longitude}
                    city={city}
                    first={index === 0}
                    onPress={() => choose(city)}
                  />
                ))}
              </View>
            )}
            {!draft.city &&
              search.status === 'results' &&
              search.cities.length === 0 &&
              !searching && (
                <View accessibilityLiveRegion="polite">
                  <AppText variant="bodySm" tone="muted">
                    {t('No encontramos esa ciudad. Revisa cómo se escribe.')}
                  </AppText>
                </View>
              )}
            {search.status === 'error' && (
              <StatusBanner
                tone="warning"
                title={t('No hemos podido buscar la ciudad')}
                message={search.failure.message}
                actionLabel={t('Reintentar')}
                onAction={() => runSearch(draft.cityQuery)}
              />
            )}
          </View>
        </View>

        <View style={{ gap: spacing.bento, paddingTop: spacing.sm }}>
          {failure && (
            <StatusBanner tone="error" title={t('No se ha guardado')} message={failure.message} />
          )}
          <Button
            label={t('Continuar')}
            onPress={() => void submit()}
            loading={saving}
            disabled={saving}
            fullWidth
          />
        </View>
      </View>
    </ScrollView>
  );
}
