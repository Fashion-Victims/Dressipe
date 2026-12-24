import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { colors, fontFamily, radius, spacing, touchTarget, typography } from './theme.ts';
import type { TypographyVariant } from './theme.ts';
import { Text } from './Text.tsx';
import { t } from '../i18n/translate';

type IconName = ComponentProps<typeof Ionicons>['name'];
type TextTone = 'ink' | 'muted' | 'onPrimary' | 'error' | 'warning' | 'success';

const TONE_COLORS: Record<TextTone, string> = {
  ink: colors.ink,
  muted: colors.muted,
  onPrimary: colors.onPrimary,
  error: colors.error,
  warning: colors.warning,
  success: colors.success,
};

export function AppText({
  children,
  variant = 'bodyMd',
  tone = 'ink',
  style,
  accessibilityRole,
  numberOfLines,
}: {
  children: ReactNode;
  variant?: TypographyVariant;
  tone?: TextTone;
  style?: StyleProp<TextStyle>;
  accessibilityRole?: 'header' | 'text';
  numberOfLines?: number;
}) {
  return (
    <Text
      accessibilityRole={accessibilityRole}
      numberOfLines={numberOfLines}
      style={[typography[variant], { color: TONE_COLORS[tone], fontFamily: fontFamily }, style]}
    >
      {children}
    </Text>
  );
}

export function Card({
  children,
  tone = 'card',
  style,
}: {
  children: ReactNode;
  tone?: 'card' | 'tint' | 'surface';
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor:
            tone === 'tint' ? colors.tint : tone === 'surface' ? colors.surface : colors.card,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost';

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  icon,
  accessibilityLabel,
  fullWidth = false,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  accessibilityLabel?: string;
  fullWidth?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  // Plain style object: NativeWind's Pressable wrapper ignores style callbacks on native,
  // so the pressed state is tracked here instead of with style={({ pressed }) => ...}.
  const [pressed, setPressed] = useState(false);
  const inactive = disabled || loading;
  const palette =
    variant === 'primary'
      ? { background: colors.primary, border: colors.primary, text: colors.onPrimary }
      : variant === 'secondary'
        ? { background: colors.card, border: colors.controlBorder, text: colors.onPrimary }
        : { background: 'transparent', border: 'transparent', text: colors.onPrimary };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={{
        minHeight: Math.max(48, touchTarget),
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.bento,
        borderRadius: radius.full,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.sm,
        alignSelf: fullWidth ? 'stretch' : 'flex-start',
        backgroundColor: palette.background,
        borderWidth: variant === 'ghost' ? 0 : 1.5,
        borderColor: focused ? colors.ink : palette.border,
        opacity: inactive ? 0.55 : pressed ? 0.85 : 1,
      }}
    >
      {loading ? (
        <ActivityIndicator color={palette.text} />
      ) : (
        icon && <Ionicons name={icon} size={20} color={palette.text} />
      )}
      <Text style={[typography.labelLg, { color: palette.text, fontFamily }]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  disabled = false,
  swatch,
  accessibilityLabel,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  swatch?: string;
  accessibilityLabel?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={{
        minHeight: touchTarget,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.full,
        borderWidth: selected ? 2 : 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.xs + 2,
        backgroundColor: selected ? colors.primary : colors.card,
        borderColor: focused || selected ? colors.ink : colors.controlBorder,
        opacity: disabled ? 0.55 : pressed ? 0.85 : 1,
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
      <Text style={[typography.labelMd, { color: colors.onPrimary, fontFamily }]}>{label}</Text>
    </Pressable>
  );
}

type BannerTone = 'info' | 'success' | 'warning' | 'error';

const BANNER: Record<BannerTone, { background: string; foreground: string; icon: IconName }> = {
  info: {
    background: colors.tint,
    foreground: colors.onPrimary,
    icon: 'information-circle-outline',
  },
  success: {
    background: colors.successBg,
    foreground: colors.success,
    icon: 'checkmark-circle-outline',
  },
  warning: { background: colors.warningBg, foreground: colors.warning, icon: 'warning-outline' },
  error: { background: colors.errorBg, foreground: colors.error, icon: 'alert-circle-outline' },
};

/** The texts are translated here: error messages come in Spanish from the models and contracts. */
export function StatusBanner({
  tone,
  title,
  message,
  actionLabel,
  onAction,
}: {
  tone: BannerTone;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const palette = BANNER[tone];
  return (
    <View
      accessibilityRole={tone === 'error' || tone === 'warning' ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
      style={[styles.card, { backgroundColor: palette.background, gap: spacing.sm }]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Ionicons name={palette.icon} size={22} color={palette.foreground} />
        <Text style={[typography.titleMd, { color: colors.ink, fontFamily, flex: 1 }]}>
          {t(title)}
        </Text>
      </View>
      {message && (
        <Text style={[typography.bodySm, { color: colors.muted, fontFamily }]}>{t(message)}</Text>
      )}
      {actionLabel && onAction && (
        <View style={{ alignItems: 'flex-start' }}>
          <Button label={t(actionLabel)} onPress={onAction} variant="secondary" />
        </View>
      )}
    </View>
  );
}

/**
 * Round profile button of the tab headers (Stitch «Hoy», «Armario», «Inspiración», «Lookbook»):
 * the avatar photo, or the initial, or a person icon. Navigation is passed in by the caller.
 */
export function ProfileAvatarButton({
  name,
  uri,
  onPress,
}: {
  name?: string;
  uri?: string;
  onPress: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const initial = (name?.trim()[0] ?? '').toUpperCase();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Abrir perfil')}
      onPress={onPress}
      style={styles.avatar}
    >
      {uri && !failed ? (
        <Image
          source={{ uri }}
          accessibilityIgnoresInvertColors
          style={styles.avatarImage}
          onError={() => setFailed(true)}
        />
      ) : initial ? (
        <AppText variant="titleMd">{initial}</AppText>
      ) : (
        <Ionicons name="person-outline" size={22} color={colors.ink} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: spacing.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.tint,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: { width: '100%', height: '100%' },
});
