/**
 * US-16 (#90): account card of the profile (Stitch `profile`): avatar, name and email.
 * The name is editable in place; tapping the avatar offers gallery, camera or removal.
 */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, View } from 'react-native';
import { AppText, TextInput, Button, Card, colors, radius, spacing, touchTarget } from '@/ui';
import { DISPLAY_NAME_MAX } from '../../contracts/account/index.ts';
import { cameraAvailable, type PhotoSource } from './bodyPhotoImage.ts';
import { avatarInitials } from './profileView.ts';
import { t } from '../../i18n/translate';

const AVATAR = 64;

function Avatar({ name, uri, busy }: { name: string; uri?: string; busy: boolean }) {
  return (
    <View
      style={{
        width: AVATAR,
        height: AVATAR,
        borderRadius: radius.full,
        backgroundColor: colors.tint,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {uri ? (
        <Image
          source={{ uri }}
          accessibilityIgnoresInvertColors
          style={{ width: AVATAR, height: AVATAR }}
          resizeMode="cover"
        />
      ) : (
        <AppText variant="headlineMd">{avatarInitials(name)}</AppText>
      )}
      {busy && (
        <View
          style={{
            position: 'absolute',
            width: AVATAR,
            height: AVATAR,
            backgroundColor: 'rgba(255,255,255,0.7)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ActivityIndicator color={colors.ink} />
        </View>
      )}
    </View>
  );
}

function SheetOption({
  icon,
  label,
  onPress,
  danger,
}: {
  icon: 'photo-library' | 'photo-camera' | 'delete-outline';
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: Math.max(48, touchTarget),
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.md,
        borderRadius: radius.md,
        backgroundColor: danger ? colors.errorBg : colors.surface,
      }}
    >
      <MaterialIcons name={icon} size={22} color={danger ? colors.error : colors.ink} />
      <AppText variant="labelLg" style={{ color: danger ? colors.error : colors.ink }}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function ProfileAccountCard({
  name,
  email,
  avatarUri,
  hasAvatar,
  busy,
  onRename,
  onChangeAvatar,
  onRemoveAvatar,
}: {
  name: string;
  email: string;
  avatarUri?: string;
  hasAvatar: boolean;
  busy: 'name' | 'avatar' | null;
  onRename: (name: string) => Promise<boolean>;
  onChangeAvatar: (source: PhotoSource) => void;
  onRemoveAvatar: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [focused, setFocused] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  function startEditing() {
    setDraft(name);
    setEditing(true);
  }

  async function save() {
    if (await onRename(draft)) setEditing(false);
  }

  function choose(action: () => void) {
    setSheetOpen(false);
    action();
  }

  return (
    <>
      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hasAvatar ? t('Cambiar foto de perfil') : t('Añadir foto de perfil')}
            disabled={busy === 'avatar'}
            onPress={() => setSheetOpen(true)}
          >
            <Avatar name={name} uri={avatarUri} busy={busy === 'avatar'} />
            <View
              style={{
                position: 'absolute',
                right: -2,
                bottom: -2,
                width: 26,
                height: 26,
                borderRadius: radius.full,
                backgroundColor: colors.ink,
                borderWidth: 2,
                borderColor: colors.card,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MaterialIcons name="photo-camera" size={13} color={colors.card} />
            </View>
          </Pressable>

          {!editing && (
            <>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="headlineLgMobile" accessibilityRole="header" numberOfLines={2}>
                  {name}
                </AppText>
                <AppText variant="bodySm" tone="muted" numberOfLines={1}>
                  {email}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Editar nombre')}
                onPress={startEditing}
                style={{
                  width: touchTarget,
                  height: touchTarget,
                  borderRadius: radius.full,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.surface,
                }}
              >
                <MaterialIcons name="edit" size={20} color={colors.ink} />
              </Pressable>
            </>
          )}

          {editing && (
            <View style={{ flex: 1, gap: 6 }}>
              <AppText variant="labelMd" tone="muted">
                {t('Tu nombre')}
              </AppText>
              <TextInput
                accessibilityLabel={t('Tu nombre')}
                value={draft}
                onChangeText={setDraft}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onSubmitEditing={() => void save()}
                autoFocus
                autoCapitalize="words"
                autoComplete="name"
                maxLength={DISPLAY_NAME_MAX}
                returnKeyType="done"
                style={{
                  minHeight: 48,
                  borderWidth: 1,
                  borderColor: focused ? colors.ink : colors.controlBorder,
                  borderRadius: radius.md,
                  paddingHorizontal: spacing.md,
                  backgroundColor: colors.card,
                  color: colors.ink,
                  fontSize: 15,
                }}
              />
            </View>
          )}
        </View>

        {editing && (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                label={t('Cancelar')}
                variant="secondary"
                onPress={() => setEditing(false)}
                disabled={busy === 'name'}
                fullWidth
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label={t('Guardar')}
                onPress={() => void save()}
                loading={busy === 'name'}
                disabled={busy === 'name' || draft.trim() === ''}
                fullWidth
              />
            </View>
          </View>
        )}
      </Card>

      <Modal
        visible={sheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSheetOpen(false)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Cerrar')}
          onPress={() => setSheetOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(30,42,43,0.35)' }}
        />
        <View
          style={{
            backgroundColor: colors.card,
            borderTopLeftRadius: radius.card,
            borderTopRightRadius: radius.card,
            padding: spacing.page,
            paddingBottom: spacing.xl,
            gap: spacing.sm,
          }}
        >
          <AppText variant="headlineMd" accessibilityRole="header">
            {t('Foto de perfil')}
          </AppText>
          <AppText variant="bodySm" tone="muted">
            {t('Es privada: solo la ves tú. Se borra si eliminas tu cuenta.')}
          </AppText>
          <SheetOption
            icon="photo-library"
            label={t('Elegir de la galería')}
            onPress={() => choose(() => onChangeAvatar('library'))}
          />
          {cameraAvailable && (
            <SheetOption
              icon="photo-camera"
              label={t('Hacer una foto')}
              onPress={() => choose(() => onChangeAvatar('camera'))}
            />
          )}
          {hasAvatar && (
            <SheetOption
              icon="delete-outline"
              label={t('Quitar foto')}
              danger
              onPress={() => choose(onRemoveAvatar)}
            />
          )}
          <Button
            label={t('Cancelar')}
            variant="secondary"
            onPress={() => setSheetOpen(false)}
            fullWidth
          />
        </View>
      </Modal>
    </>
  );
}
