/** `onClose` must be stable (useCallback) so the timer is not restarted on every render. */
/** Small floating notice for quick feedback (download done / failed). Local to A: no toast in @/ui. */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { AppText, colors, radius, spacing, touchTarget } from '@/ui';
import { toastDuration, type ToastTone } from './exportImage.ts';
import { t } from '../../i18n/translate';

export type ToastNotice = { id: number; tone: ToastTone; message: string };

export function Toast({ notice, onClose }: { notice?: ToastNotice; onClose: () => void }) {
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!notice) return;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    const duration = toastDuration(notice.tone);
    if (duration === undefined) return;
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 150, useNativeDriver: true }).start(onClose);
    }, duration);
    return () => clearTimeout(timer);
  }, [notice, opacity, onClose]);

  if (!notice) return null;
  const error = notice.tone === 'error';
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: spacing.page,
        right: spacing.page,
        bottom: spacing.lg,
        alignItems: 'center',
      }}
    >
      <Animated.View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{
          opacity,
          maxWidth: 440,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          borderRadius: radius.full,
          backgroundColor: colors.ink,
          paddingLeft: spacing.md,
          paddingRight: spacing.sm,
          paddingVertical: spacing.sm,
          shadowColor: colors.ink,
          shadowOpacity: 0.18,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 4,
        }}
      >
        <MaterialIcons
          name={error ? 'error-outline' : 'check-circle'}
          size={18}
          color={error ? colors.errorBg : colors.primary}
        />
        <AppText variant="labelMd" style={{ color: colors.card, flexShrink: 1 }}>
          {t(notice.message)}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Cerrar aviso')}
          hitSlop={(touchTarget - 28) / 2}
          onPress={onClose}
          style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}
        >
          <MaterialIcons name="close" size={18} color={colors.card} />
        </Pressable>
      </Animated.View>
    </View>
  );
}
