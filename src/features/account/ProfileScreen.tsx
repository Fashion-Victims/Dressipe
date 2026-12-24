/** Profile of the Figma prototype (GWk0pP2q8E0lZ5l1wbmMY7, 1:1581). */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image as ExpoImage } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Chip,
  AppText,
  Button,
  Card,
  StatusBanner,
  colors,
  fontFamily,
  radius,
  spacing,
  touchTarget,
} from '@/ui';
import {
  DELETE_CONFIRM_WORD,
  PRIVACY_POINTS,
  bodyPhotoLabel,
  displayNameFor,
  isDeleteConfirmed,
  preferenceSummary,
} from './profileView.ts';
import { ProfileAccountCard } from './ProfileAccountCard.tsx';
import { useProfileScreen } from './useProfileScreen.ts';
import { LANGUAGES, t } from '../../i18n/translate';
import { changeLanguage, useLanguage } from '../../i18n/useLanguage';

const icons = {
  back: require('../../../assets/account/profile/back.svg'),
  style: require('../../../assets/account/profile/style.svg'),
  language: require('../../../assets/account/profile/language.svg'),
  chevron: require('../../../assets/account/profile/chevron.svg'),
  delete: require('../../../assets/account/profile/delete.svg'),
};

function Icon({ name, size = 20 }: { name: keyof typeof icons; size?: number }) {
  return <ExpoImage source={icons[name]} style={{ width: size, height: size }} />;
}

function RowCard({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: 'style' | 'language';
  title: string;
  subtitle: string;
  onPress?: () => void;
}) {
  const content = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.bento, flex: 1 }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.full,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={icon} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="titleMd">{title}</AppText>
          <AppText variant="bodySm" tone="muted">
            {subtitle}
          </AppText>
        </View>
      </View>
      {onPress && <Icon name="chevron" />}
    </>
  );
  if (!onPress) {
    return (
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>{content}</Card>
    );
  }
  return (
    <PressableRow accessibilityLabel={title + '. ' + subtitle} onPress={onPress}>
      {content}
    </PressableRow>
  );
}

// Plain style object only: NativeWind's Pressable wrapper ignores style callbacks on native,
// which left this row without background and stacked vertically on Android/iOS.
function PressableRow({
  accessibilityLabel,
  onPress,
  children,
}: {
  accessibilityLabel: string;
  onPress: () => void;
  children: ReactNode;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={{
        minHeight: touchTarget,
        borderRadius: radius.card,
        backgroundColor: colors.card,
        padding: spacing.md,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        opacity: pressed ? 0.9 : 1,
      }}
    >
      {children}
    </Pressable>
  );
}

/** Whole body photo (`contain`, never cropped). Icon when there is none or it cannot be loaded. */
function BodyPhotoThumb({ uri }: { uri?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <View
      style={{
        width: 56,
        height: 64,
        borderRadius: radius.lg,
        backgroundColor: colors.card,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {uri && !failed ? (
        <Image
          source={{ uri }}
          accessibilityLabel={t('Tu foto de cuerpo actual')}
          accessibilityIgnoresInvertColors
          style={{ width: 56, height: 64 }}
          resizeMode="contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <MaterialIcons name="accessibility-new" size={28} color={colors.onPrimary} />
      )}
    </View>
  );
}

const [privacySummary, ...privacyDetails] = PRIVACY_POINTS;

/** Small white pill of the photo card. The touch area is taller than the pill (44 px). */
function PillButton({ label, onPress }: { label: string; onPress: () => void }) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('{action} foto de cuerpo', { action: label })}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={{ minHeight: touchTarget, justifyContent: 'center', opacity: pressed ? 0.7 : 1 }}
    >
      <View
        style={{
          borderRadius: radius.full,
          backgroundColor: colors.card,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
        }}
      >
        <AppText variant="labelMd">{label}</AppText>
      </View>
    </Pressable>
  );
}

export function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const screen = useProfileScreen();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const language = useLanguage();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [confirmFocused, setConfirmFocused] = useState(false);
  const canDelete = isDeleteConfirmed(confirmText);
  const openDeleteDialog = () => {
    setConfirmText('');
    setConfirmDelete(true);
  };
  const closeDeleteDialog = () => {
    setConfirmDelete(false);
    setConfirmText('');
  };

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.surface }}
        contentContainerStyle={{
          flexGrow: 1,
          padding: spacing.page,
          paddingTop: insets.top + spacing.bento,
          paddingBottom: Math.max(insets.bottom + spacing.sm, spacing.lg),
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 720,
            alignSelf: 'center',
            flexGrow: 1,
            gap: spacing.md,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Volver')}
              onPress={() => router.back()}
              style={{
                width: 44,
                height: 44,
                borderRadius: radius.full,
                backgroundColor: colors.card,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="back" />
            </Pressable>
            <AppText variant="labelMd" tone="muted" style={{ flex: 1, textAlign: 'center' }}>
              {t('Cuenta y ajustes')}
            </AppText>
            <View style={{ width: 44 }} />
          </View>

          {screen.status === 'loading' && (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <ActivityIndicator color={colors.primary} />
              <AppText variant="bodyMd" tone="muted">
                {t('Cargando tu perfil…')}
              </AppText>
            </Card>
          )}

          {screen.status === 'error' && (
            <>
              <StatusBanner
                tone="error"
                title={t('No hemos podido cargar tu perfil')}
                message={screen.error.message}
              />
              <Button label={t('Reintentar')} onPress={() => void screen.retry()} variant="secondary" />
              {screen.error.code === 'AUTH_REQUIRED' && (
                <Button
                  label={t('Iniciar sesión')}
                  onPress={() => router.replace('/welcome')}
                  fullWidth
                />
              )}
            </>
          )}

          {screen.status === 'ready' && (
            <>
              <ProfileAccountCard
                name={displayNameFor(screen.profile, screen.session.email)}
                email={screen.session.email}
                avatarUri={screen.avatarUri}
                hasAvatar={Boolean(screen.profile.avatarAsset)}
                busy={screen.busy === 'name' || screen.busy === 'avatar' ? screen.busy : null}
                onRename={screen.rename}
                onChangeAvatar={(source) => void screen.changeAvatar(source)}
                onRemoveAvatar={() => void screen.removeAvatar()}
              />

              <Card
                tone="tint"
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.bento }}
              >
                <BodyPhotoThumb key={screen.bodyPhotoUri} uri={screen.bodyPhotoUri} />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="titleMd">{t('Tu foto de cuerpo')}</AppText>
                  <AppText variant="bodySm" tone="muted">
                    {bodyPhotoLabel(screen.profile)}
                  </AppText>
                </View>
                <PillButton
                  label={screen.profile.bodyPhotoPath ? t('Cambiar') : t('Añadir')}
                  onPress={() => router.push('/onboarding/body-photo')}
                />
              </Card>

              <View style={{ gap: spacing.bento }}>
                <RowCard
                  icon="style"
                  title={t('Estilo y ciudad')}
                  subtitle={preferenceSummary(screen.profile)}
                  onPress={() => router.push('/onboarding/style')}
                />
                <RowCard
                  icon="language"
                  title={t('Idioma')}
                  subtitle={LANGUAGES.find((item) => item.value === language)!.label}
                  onPress={() => setLanguageOpen((open) => !open)}
                />
                {languageOpen && (
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    {LANGUAGES.map((item) => (
                      <Chip
                        key={item.value}
                        label={item.label}
                        selected={item.value === language}
                        onPress={() => changeLanguage(item.value)}
                      />
                    ))}
                  </View>
                )}
              </View>

              <Card style={{ gap: spacing.sm }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('Privacidad')}
                  accessibilityHint={privacyOpen ? t('Oculta los detalles') : t('Muestra los detalles')}
                  accessibilityState={{ expanded: privacyOpen }}
                  onPress={() => setPrivacyOpen((open) => !open)}
                  style={{ minHeight: touchTarget, gap: 2 }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <AppText variant="titleMd">{t('Privacidad')}</AppText>
                    <MaterialIcons
                      name={privacyOpen ? 'expand-less' : 'expand-more'}
                      size={24}
                      color={colors.muted}
                    />
                  </View>
                  <AppText variant="bodySm" tone="muted">
                    {t(privacySummary)}
                  </AppText>
                </Pressable>
                {privacyOpen &&
                  privacyDetails.map((point) => (
                    <AppText key={point} variant="bodySm" tone="muted">
                      {t(point)}
                    </AppText>
                  ))}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('Eliminar mi cuenta y mis datos')}
                  disabled={screen.busy === 'delete'}
                  onPress={openDeleteDialog}
                  style={{
                    minHeight: touchTarget,
                    borderRadius: radius.full,
                    backgroundColor: colors.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    gap: spacing.sm,
                    opacity: screen.busy === 'delete' ? 0.55 : 1,
                  }}
                >
                  <Icon name="delete" size={18} />
                  <AppText variant="labelMd" style={{ color: colors.error }}>
                    {t('Eliminar mi cuenta y mis datos')}
                  </AppText>
                </Pressable>
              </Card>

              {/* Pinned to the bottom when the content is shorter than the screen. */}
              <View style={{ marginTop: 'auto', paddingTop: spacing.xs, gap: spacing.md }}>
                {screen.actionError && (
                  <StatusBanner
                    tone="error"
                    title={t('No se ha podido completar')}
                    message={screen.actionError}
                  />
                )}
                <Button
                  label={t('Cerrar sesión')}
                  variant="secondary"
                  onPress={() => void screen.logout()}
                  loading={screen.busy === 'logout'}
                  disabled={screen.busy !== null}
                  fullWidth
                />
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={confirmDelete}
        transparent
        animationType="fade"
        onRequestClose={closeDeleteDialog}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(30,42,43,0.35)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: spacing.page,
          }}
        >
          <Card style={{ width: '100%', maxWidth: 420, gap: spacing.md }}>
            <AppText variant="headlineMd" accessibilityRole="header">
              {t('¿Eliminar tu cuenta?')}
            </AppText>
            <AppText variant="bodyMd" tone="muted">
              {t('Se borrarán tu cuenta, tu foto de cuerpo, tus prendas, outfits y looks. Esta acción no se puede deshacer.')}
            </AppText>
            <View style={{ gap: 6 }}>
              <AppText variant="labelMd">{t('Para confirmar, escribe')} {t(DELETE_CONFIRM_WORD)}</AppText>
              <TextInput
                accessibilityLabel={t('Escribe {word} para confirmar', { word: t(DELETE_CONFIRM_WORD) })}
                value={confirmText}
                onChangeText={setConfirmText}
                onFocus={() => setConfirmFocused(true)}
                onBlur={() => setConfirmFocused(false)}
                autoCapitalize="characters"
                autoCorrect={false}
                autoComplete="off"
                placeholder={t(DELETE_CONFIRM_WORD)}
                placeholderTextColor={colors.muted}
                style={{
                  minHeight: 48,
                  borderWidth: 1,
                  borderColor: confirmFocused ? colors.ink : colors.controlBorder,
                  borderRadius: radius.md,
                  paddingHorizontal: spacing.md,
                  backgroundColor: colors.card,
                  color: colors.ink,
                  fontFamily,
                  fontSize: 15,
                }}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Eliminar definitivamente')}
              accessibilityState={{ disabled: !canDelete }}
              disabled={!canDelete}
              onPress={() => {
                closeDeleteDialog();
                void screen.remove();
              }}
              style={{
                minHeight: Math.max(48, touchTarget),
                borderRadius: radius.full,
                backgroundColor: colors.error,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: canDelete ? 1 : 0.45,
              }}
            >
              <AppText variant="labelLg" style={{ color: colors.card }}>
                {t('Eliminar definitivamente')}
              </AppText>
            </Pressable>
            <Button label={t('Cancelar')} variant="secondary" onPress={closeDeleteDialog} fullWidth />
          </Card>
        </View>
      </Modal>
    </>
  );
}
