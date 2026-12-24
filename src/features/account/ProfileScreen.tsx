import MaterialIcons from '@expo/vector-icons/MaterialIcons';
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
import { AppText, Button, Card, StatusBanner, colors, radius, spacing, touchTarget } from '@/ui';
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

function IconCircle({ icon }: { icon: 'style' | 'language' | 'accessibility-new' | 'person' }) {
  return (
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
      <MaterialIcons name={icon} size={20} color={colors.onPrimary} />
    </View>
  );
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
        <IconCircle icon={icon} />
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="titleMd">{title}</AppText>
          <AppText variant="bodySm" tone="muted">
            {subtitle}
          </AppText>
        </View>
      </View>
      {onPress && <MaterialIcons name="chevron-right" size={22} color={colors.muted} />}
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
        width: 96,
        height: 128,
        borderRadius: radius.md,
        backgroundColor: colors.card,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {uri && !failed ? (
        <Image
          source={{ uri }}
          accessibilityLabel="Tu foto de cuerpo actual"
          accessibilityIgnoresInvertColors
          style={{ width: 96, height: 128 }}
          resizeMode="contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <MaterialIcons name="accessibility-new" size={32} color={colors.onPrimary} />
      )}
    </View>
  );
}

export function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const screen = useProfileScreen();
  const [confirmDelete, setConfirmDelete] = useState(false);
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
          padding: spacing.page,
          paddingTop: insets.top + spacing.bento,
          paddingBottom: spacing.section,
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 720,
            alignSelf: 'center',
            gap: spacing.md,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Volver"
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
              <MaterialIcons name="arrow-back" size={22} color={colors.onPrimary} />
            </Pressable>
            <AppText variant="labelMd" tone="muted" style={{ flex: 1, textAlign: 'center' }}>
              Cuenta y ajustes
            </AppText>
            <View style={{ width: 44 }} />
          </View>

          {screen.status === 'loading' && (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <ActivityIndicator color={colors.primary} />
              <AppText variant="bodyMd" tone="muted">
                Cargando tu perfil…
              </AppText>
            </Card>
          )}

          {screen.status === 'error' && (
            <>
              <StatusBanner
                tone="error"
                title="No hemos podido cargar tu perfil"
                message={screen.error.message}
              />
              <Button label="Reintentar" onPress={() => void screen.retry()} variant="secondary" />
              {screen.error.code === 'AUTH_REQUIRED' && (
                <Button
                  label="Iniciar sesión"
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
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
              >
                <BodyPhotoThumb key={screen.bodyPhotoUri} uri={screen.bodyPhotoUri} />
                <View style={{ flex: 1, gap: spacing.sm, alignItems: 'flex-start' }}>
                  <View style={{ gap: 2 }}>
                    <AppText variant="titleMd">Tu foto de cuerpo</AppText>
                    <AppText variant="bodySm" tone="muted">
                      {bodyPhotoLabel(screen.profile)}
                    </AppText>
                  </View>
                  <Button
                    label={screen.profile.bodyPhotoPath ? 'Cambiar' : 'Añadir'}
                    variant="secondary"
                    onPress={() => router.push('/onboarding/body-photo')}
                  />
                </View>
              </Card>

              <RowCard
                icon="style"
                title="Estilo y ciudad"
                subtitle={preferenceSummary(screen.profile)}
                onPress={() => router.push('/onboarding/style')}
              />
              <RowCard icon="language" title="Idioma" subtitle="Español" />

              <Card style={{ gap: spacing.sm }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Privacidad"
                  accessibilityHint={privacyOpen ? 'Oculta los detalles' : 'Muestra los detalles'}
                  accessibilityState={{ expanded: privacyOpen }}
                  onPress={() => setPrivacyOpen((open) => !open)}
                  style={{
                    minHeight: touchTarget,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <AppText variant="titleMd">Privacidad</AppText>
                  <MaterialIcons
                    name={privacyOpen ? 'expand-less' : 'expand-more'}
                    size={24}
                    color={colors.ink}
                  />
                </Pressable>
                {privacyOpen &&
                  PRIVACY_POINTS.map((point) => (
                    <AppText key={point} variant="bodySm" tone="muted">
                      {point}
                    </AppText>
                  ))}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Eliminar mi cuenta y mis datos"
                  disabled={screen.busy === 'delete'}
                  onPress={openDeleteDialog}
                  style={{
                    minHeight: touchTarget,
                    borderRadius: radius.full,
                    backgroundColor: colors.errorBg,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    gap: spacing.sm,
                    opacity: screen.busy === 'delete' ? 0.55 : 1,
                  }}
                >
                  <MaterialIcons name="delete-outline" size={20} color={colors.error} />
                  <AppText variant="labelMd" style={{ color: colors.error }}>
                    Eliminar mi cuenta y mis datos
                  </AppText>
                </Pressable>
              </Card>

              {screen.actionError && (
                <StatusBanner
                  tone="error"
                  title="No se ha podido completar"
                  message={screen.actionError}
                />
              )}

              <Button
                label="Cerrar sesión"
                variant="secondary"
                onPress={() => void screen.logout()}
                loading={screen.busy === 'logout'}
                disabled={screen.busy !== null}
                fullWidth
              />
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
              ¿Eliminar tu cuenta?
            </AppText>
            <AppText variant="bodyMd" tone="muted">
              Se borrarán tu cuenta, tu foto de cuerpo, tus prendas, outfits y looks. Esta acción no
              se puede deshacer.
            </AppText>
            <View style={{ gap: 6 }}>
              <AppText variant="labelMd">Para confirmar, escribe {DELETE_CONFIRM_WORD}</AppText>
              <TextInput
                accessibilityLabel={'Escribe ' + DELETE_CONFIRM_WORD + ' para confirmar'}
                value={confirmText}
                onChangeText={setConfirmText}
                onFocus={() => setConfirmFocused(true)}
                onBlur={() => setConfirmFocused(false)}
                autoCapitalize="characters"
                autoCorrect={false}
                autoComplete="off"
                placeholder={DELETE_CONFIRM_WORD}
                placeholderTextColor={colors.muted}
                style={{
                  minHeight: 48,
                  borderWidth: 1,
                  borderColor: confirmFocused ? colors.ink : colors.controlBorder,
                  borderRadius: radius.md,
                  paddingHorizontal: spacing.md,
                  backgroundColor: colors.card,
                  color: colors.ink,
                  fontSize: 15,
                }}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Eliminar definitivamente"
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
                Eliminar definitivamente
              </AppText>
            </Pressable>
            <Button label="Cancelar" variant="secondary" onPress={closeDeleteDialog} fullWidth />
          </Card>
        </View>
      </Modal>
    </>
  );
}
