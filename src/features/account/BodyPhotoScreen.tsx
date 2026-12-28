import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, View } from 'react-native';
import { AppText, Button, StatusBanner, colors, radius, spacing, touchTarget } from '@/ui';
import { toFailure } from '../../contracts/account/index.ts';
import type { Failure } from '../../contracts/account/index.ts';
import {
  BODY_PHOTO_BACK_ROUTE,
  bodyPhotoDraftFromProfile,
  canFinish,
  checkPickedPhoto,
  emptyBodyPhotoDraft,
  finishBodyPhoto,
  photoStatus,
  removeBodyPhoto,
  type BodyPhotoDraft,
  type PickedPhoto,
} from './bodyPhotoOnboarding.ts';
import {
  pickBodyPhoto,
  prepareBodyPhoto,
  prepareCheckCopy,
  type PhotoSource,
} from './bodyPhotoImage.ts';
import { getBodyCheck, getProfileRuntime } from './onboardingRuntime.ts';
import { t } from '../../i18n/translate';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

const TIPS: { icon: IconName; label: string }[] = [
  { icon: 'wb-sunny', label: 'Buena luz' },
  { icon: 'crop-portrait', label: 'Pared lisa' },
  { icon: 'accessibility-new', label: 'Cuerpo entero' },
];

// Plain style objects only: NativeWind's Pressable wrapper ignores style callbacks on native.
function ActionButton({
  label,
  icon,
  dark,
  disabled,
  onPress,
}: {
  label: string;
  icon: IconName;
  dark?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const [pressed, setPressed] = useState(false);
  const text = dark ? colors.card : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={{
        minHeight: Math.max(48, touchTarget),
        borderRadius: radius.full,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        backgroundColor: dark ? colors.ink : colors.card,
        borderWidth: dark ? 0 : 1,
        borderColor: colors.outline,
        opacity: disabled ? 0.55 : pressed ? 0.9 : 1,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      }}
    >
      <MaterialIcons name={icon} size={18} color={text} />
      <AppText variant="labelLg" style={{ color: text }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function ConsentCheck({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      aria-checked={checked}
      onPress={onToggle}
      style={{
        minHeight: touchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          borderWidth: 1.5,
          // Unchecked border ≥ 3:1 against the card (WCAG 1.4.11): muted, not outline.
          borderColor: checked ? colors.primary : colors.muted,
          backgroundColor: checked ? colors.primary : colors.card,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked && <MaterialIcons name="check" size={16} color={colors.onPrimary} />}
      </View>
      <AppText variant="bodyMd" style={{ flex: 1 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function Viewfinder({
  draft,
  busy,
  checking,
}: {
  draft: BodyPhotoDraft;
  busy: boolean;
  checking: boolean;
}) {
  const status = photoStatus(draft);
  const label =
    status === 'picked'
      ? t('Foto elegida, lista para guardar')
      : status === 'saved'
        ? t('Ya tienes una foto guardada')
        : t('Guía de pose: ponte recta dentro del marco');
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{
        borderRadius: radius.card,
        backgroundColor: colors.tint,
        padding: spacing.md,
        minHeight: 212,
      }}
    >
      <View
        style={{
          flex: 1,
          minHeight: status === 'picked' ? 300 : 180,
          borderRadius: radius.lg,
          borderWidth: 2,
          borderStyle: 'dashed',
          borderColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.xs,
          padding: status === 'picked' ? spacing.xs : spacing.md,
          overflow: 'hidden',
        }}
      >
        {checking ? (
          <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: spacing.sm }}>
            <ActivityIndicator color={colors.ink} />
            <AppText variant="bodySm" tone="muted" style={{ textAlign: 'center' }}>
              {t('Comprobando que se te ve de la cabeza a los pies…')}
            </AppText>
          </View>
        ) : busy ? (
          <ActivityIndicator color={colors.ink} />
        ) : status === 'picked' && draft.photo ? (
          <Image
            source={{ uri: draft.photo.uri }}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
            style={{ width: '100%', height: 292, borderRadius: radius.md }}
          />
        ) : status === 'saved' ? (
          <>
            <MaterialIcons name="verified-user" size={56} color={colors.ink} />
            <AppText variant="bodySm" tone="muted" style={{ textAlign: 'center' }}>
              {t('Tu foto está guardada en privado. Puedes cambiarla o borrarla.')}
            </AppText>
          </>
        ) : (
          <>
            <MaterialIcons
              name="accessibility-new"
              size={112}
              color={colors.ink}
              style={{ opacity: 0.65 }}
            />
            <AppText variant="bodySm" tone="muted" style={{ textAlign: 'center' }}>
              {t('Ponte recta dentro del marco')}
            </AppText>
          </>
        )}
      </View>
    </View>
  );
}

export function BodyPhotoScreen() {
  const router = useRouter();
  const [draft, setDraft] = useState<BodyPhotoDraft>(emptyBodyPhotoDraft);
  const [picking, setPicking] = useState(false);
  const [checking, setChecking] = useState(false);
  /** Photo whose check failed for a service reason, kept for "Reintentar". */
  const [pendingPhoto, setPendingPhoto] = useState<PickedPhoto | null>(null);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [photoFailure, setPhotoFailure] = useState<Failure | null>(null);
  const [saveFailure, setSaveFailure] = useState<Failure | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  useEffect(() => {
    let active = true;
    getProfileRuntime()
      .profile.getProfile()
      .then((profile) => {
        if (active) setDraft(bodyPhotoDraftFromProfile(profile));
      })
      .catch(() => {
        // No profile yet just means an empty step.
      });
    return () => {
      active = false;
    };
  }, []);

  const busy = picking || checking || saving || removing;
  const status = photoStatus(draft);

  async function check(photo: PickedPhoto) {
    setChecking(true);
    setPhotoFailure(null);
    setPendingPhoto(null);
    const outcome = await checkPickedPhoto(photo, getBodyCheck(), prepareCheckCopy);
    setChecking(false);
    if (outcome.ok) {
      setDraft((current) => ({ ...current, photo: outcome.photo }));
      return;
    }
    if (outcome.failure.retryable) setPendingPhoto(photo);
    setPhotoFailure(outcome.failure);
  }

  async function choose(source: PhotoSource) {
    setPicking(true);
    setPhotoFailure(null);
    setSaveFailure(null);
    setNotice(null);
    setPendingPhoto(null);
    let photo: PickedPhoto | null = null;
    try {
      photo = await pickBodyPhoto(source);
    } catch (error) {
      setPhotoFailure(toFailure(error));
    } finally {
      setPicking(false);
    }
    if (photo) await check(photo);
  }

  async function remove() {
    setPhotoFailure(null);
    setSaveFailure(null);
    if (draft.photo) {
      // Not uploaded yet: just forget it.
      setDraft((current) => ({ ...current, photo: null }));
      return;
    }
    setRemoving(true);
    const outcome = await removeBodyPhoto(getProfileRuntime().profile);
    setRemoving(false);
    if (outcome.ok) {
      setDraft((current) => ({ ...current, hasSavedPhoto: false }));
      setNotice('Foto borrada. Ya no se guarda en Dressipe.');
    } else {
      setPhotoFailure(outcome.failure);
    }
  }

  async function finish() {
    setSaving(true);
    setSaveFailure(null);
    setNotice(null);
    const outcome = await finishBodyPhoto(getProfileRuntime().profile, draft, prepareBodyPhoto);
    setSaving(false);
    if (outcome.ok) {
      router.replace(outcome.next as never);
      return;
    }
    if (outcome.profile) {
      // Consent may be saved even if the upload failed; keep the screen in step.
      const saved = bodyPhotoDraftFromProfile(outcome.profile);
      setDraft((current) => ({ ...current, hasSavedPhoto: saved.hasSavedPhoto }));
    }
    setSaveFailure(outcome.failure);
  }

  const ready = canFinish(draft);

  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, backgroundColor: colors.surface }}>
      <View
        style={{
          flexGrow: 1,
          width: '100%',
          maxWidth: 448,
          alignSelf: 'center',
          paddingHorizontal: spacing.page,
          paddingVertical: spacing.lg,
          justifyContent: 'space-between',
          gap: spacing.md,
        }}
      >
        <View style={{ gap: spacing.md }}>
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
                onPress={() =>
                  router.canGoBack()
                    ? router.back()
                    : router.replace(BODY_PHOTO_BACK_ROUTE as never)
                }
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
                {t('Paso 3 de 3')}
              </AppText>
              <View style={{ width: touchTarget }} />
            </View>
            <View
              accessibilityRole="progressbar"
              accessibilityLabel={t('Paso 3 de 3 del registro')}
              accessibilityValue={{ min: 0, max: 100, now: 100 }}
              style={{
                height: 6,
                borderRadius: radius.full,
                backgroundColor: colors.outlineVariant,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: radius.full,
                  backgroundColor: colors.primary,
                }}
              />
            </View>
          </View>

          <View style={{ gap: spacing.xs }}>
            <AppText variant="bodyMd" tone="muted">
              {t('Prepara el probador virtual')}
            </AppText>
            <AppText variant="displayLgMobile" accessibilityRole="header">
              {t('Tu foto para el probador')}
            </AppText>
          </View>

          <Viewfinder draft={draft} busy={picking || removing} checking={checking} />

          {status !== 'empty' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={status === 'picked' ? t('Descartar esta foto') : t('Borrar mi foto')}
              disabled={busy}
              onPress={() => void remove()}
              style={{
                minHeight: touchTarget,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.xs,
                alignSelf: 'center',
                paddingHorizontal: spacing.md,
              }}
            >
              <MaterialIcons name="delete-outline" size={18} color={colors.error} />
              <AppText variant="labelMd" style={{ color: colors.error }}>
                {status === 'picked' ? t('Descartar foto') : t('Borrar foto')}
              </AppText>
            </Pressable>
          )}

          <View
            accessibilityLabel={t('Consejos para la foto')}
            style={{ flexDirection: 'row', gap: spacing.bento }}
          >
            {TIPS.map((tip) => (
              <View
                key={tip.label}
                style={{
                  flex: 1,
                  borderRadius: radius.lg,
                  backgroundColor: colors.card,
                  padding: spacing.bento,
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: radius.full,
                    backgroundColor: colors.tint,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <MaterialIcons name={tip.icon} size={18} color={colors.ink} />
                </View>
                <AppText variant="labelSm" style={{ textAlign: 'center' }}>
                  {t(tip.label)}
                </AppText>
              </View>
            ))}
          </View>

          {photoFailure && (
            <StatusBanner
              tone="error"
              title={
                photoFailure.code === 'INVALID_PHOTO' ? t('Esta foto no sirve') : t('No ha funcionado')
              }
              message={photoFailure.message}
              actionLabel={pendingPhoto ? t('Reintentar') : undefined}
              onAction={pendingPhoto ? () => void check(pendingPhoto) : undefined}
            />
          )}
          {notice && <StatusBanner tone="success" title={t('Hecho')} message={notice} />}

          <View style={{ gap: spacing.bento }}>
            <ActionButton
              dark
              icon="photo-camera"
              label={status === 'empty' ? t('Hacer foto') : t('Hacer otra foto')}
              disabled={busy}
              onPress={() => void choose('camera')}
            />
            <ActionButton
              icon="photo-library"
              label={t('Subir de la galería')}
              disabled={busy}
              onPress={() => void choose('library')}
            />
          </View>

          <View style={{ gap: spacing.xs, paddingTop: spacing.xs }}>
            <ConsentCheck
              label={t('Tengo 18 años o más')}
              checked={draft.adultConfirmed}
              onToggle={() =>
                setDraft((current) => ({ ...current, adultConfirmed: !current.adultConfirmed }))
              }
            />
            <ConsentCheck
              label={t('Acepto que mi foto se use para el probador virtual')}
              checked={draft.photoConsent}
              onToggle={() =>
                setDraft((current) => ({ ...current, photoConsent: !current.photoConsent }))
              }
            />
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: privacyOpen }}
              onPress={() => setPrivacyOpen((open) => !open)}
              style={{ minHeight: touchTarget, justifyContent: 'center', alignSelf: 'flex-start' }}
            >
              <AppText variant="labelMd" tone="muted" style={{ textDecorationLine: 'underline' }}>
                {t('Política de privacidad')}
              </AppText>
            </Pressable>
            {privacyOpen && (
              <View
                style={{
                  borderRadius: radius.md,
                  backgroundColor: colors.card,
                  padding: spacing.md,
                  gap: spacing.xs,
                }}
              >
                <AppText variant="bodySm">
                  {t('Tu foto se guarda en un espacio privado al que solo puedes acceder tú.')}
                </AppText>
                <AppText variant="bodySm">
                  {t('Solo se usa para crear tus pruebas de ropa en el probador virtual.')}
                </AppText>
                <AppText variant="bodySm">
                  {t('Puedes borrarla aquí cuando quieras. Si borras tu cuenta, se borra también.')}
                </AppText>
              </View>
            )}
          </View>
        </View>

        <View style={{ gap: spacing.bento, paddingTop: spacing.xs }}>
          {saveFailure && (
            <StatusBanner
              tone="error"
              title={t('No se ha guardado')}
              message={saveFailure.message}
              actionLabel={saveFailure.retryable ? t('Reintentar') : undefined}
              onAction={saveFailure.retryable ? () => void finish() : undefined}
            />
          )}
          <Button
            label={t('Terminar')}
            onPress={() => void finish()}
            loading={saving}
            disabled={!ready || busy}
            fullWidth
          />
          {!ready && (
            <AppText variant="bodySm" tone="muted" style={{ textAlign: 'center' }}>
              {t('Marca las dos casillas para terminar.')}
            </AppText>
          )}
          {ready && status === 'empty' && (
            <AppText variant="bodySm" tone="muted" style={{ textAlign: 'center' }}>
              {t('Puedes terminar sin foto y añadirla más tarde.')}
            </AppText>
          )}
        </View>
      </View>
    </ScrollView>
  );
}
