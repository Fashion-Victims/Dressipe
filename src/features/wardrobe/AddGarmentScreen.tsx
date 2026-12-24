import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import type { ComponentProps } from 'react';
import { INTAKE_COPY } from './intakeMachine.ts';
import { getWardrobeRuntime } from './runtime.ts';
import { colors, DemoBadge, styles } from './ui.tsx';
import { useAddGarment } from './useAddGarment.ts';
import { Text } from '../../ui/Text.tsx';
import { t } from '../../i18n/translate';

type IconName = ComponentProps<typeof Ionicons>['name'];

function ActionButton({
  label,
  icon,
  onPress,
  variant = 'primary',
  disabled = false,
}: {
  label: string;
  icon: IconName;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={{
        minHeight: 52,
        paddingHorizontal: 22,
        paddingVertical: 12,
        borderRadius: 999,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: variant === 'primary' ? colors.primary : colors.card,
        borderWidth: variant === 'primary' ? 1.5 : 1.5,
        borderColor: focused
          ? colors.ink
          : variant === 'primary'
            ? colors.primary
            : colors.controlBorder,
        opacity: disabled ? 0.6 : pressed ? 0.85 : 1,
      }}
    >
      <Ionicons name={icon} size={20} color={colors.onPrimary} />
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.onPrimary }}>{label}</Text>
    </Pressable>
  );
}

function Preview({ uri }: { uri?: string }) {
  return (
    <View
      style={{
        height: 300,
        borderRadius: 20,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        padding: 12,
      }}
    >
      {uri ? (
        <Image
          accessibilityLabel={t('Imagen de la prenda capturada')}
          source={{ uri }}
          resizeMode="contain"
          style={{ width: '100%', height: '100%' }}
        />
      ) : (
        <Ionicons name="image-outline" size={40} color={colors.muted} />
      )}
    </View>
  );
}

function Guide() {
  return (
    <View style={[styles.card, { alignItems: 'center', paddingVertical: 28, gap: 16 }]}>
      <View
        style={{
          width: '100%',
          minHeight: 260,
          borderRadius: 20,
          borderWidth: 2,
          borderStyle: 'dashed',
          borderColor: colors.primary,
          backgroundColor: colors.tint,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          padding: 20,
        }}
      >
        <Ionicons name="shirt-outline" size={72} color={colors.onPrimary} />
        <Text style={[styles.body, { textAlign: 'center', maxWidth: 240 }]}>
          {t('Centra una sola prenda sobre un fondo liso.')}
        </Text>
      </View>
      <Text style={[styles.small, { textAlign: 'center', maxWidth: 320 }]}>
        {t('Recortaremos y comprimiremos la imagen automáticamente. El archivo final no supera 4 MB.')}
      </Text>
    </View>
  );
}

export function AddGarmentScreen() {
  const flow = useAddGarment();
  let mode: 'fixture' | 'live' = 'fixture';
  try {
    mode = getWardrobeRuntime().mode;
  } catch {
    mode = 'live';
  }
  const canRetry = Boolean(flow.requestId);

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.inner}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 16 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.eyebrow}>{t('Añade a tu armario')}</Text>
            <Text accessibilityRole="header" style={styles.title}>
              {t('Añadir prenda')}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Cerrar y volver')}
            onPress={flow.cancel}
            style={{
              width: 44,
              height: 44,
              borderRadius: 999,
              backgroundColor: colors.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close" size={22} color={colors.onPrimary} />
          </Pressable>
        </View>

        {mode === 'fixture' && <DemoBadge />}

        {flow.status === 'idle' && (
          <>
            <Guide />
            <ActionButton
              label={t('Hacer foto')}
              icon="camera-outline"
              disabled={flow.picking}
              onPress={() => void flow.select('camera')}
            />
            <ActionButton
              label={t('Elegir de la galería')}
              icon="images-outline"
              variant="secondary"
              disabled={flow.picking}
              onPress={() => void flow.select('library')}
            />
            {Platform.OS === 'web' && (
              <Text style={[styles.small, { textAlign: 'center' }]}>
                {t('En web, ambas opciones abren el selector de archivos.')}
              </Text>
            )}
          </>
        )}

        {flow.busy && (
          <>
            <View style={styles.card}>
              <Preview uri={flow.previewUri} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <ActivityIndicator color={colors.onPrimary} />
                <Text accessibilityLiveRegion="polite" style={styles.body}>
                  {t(INTAKE_COPY[flow.status])}
                </Text>
              </View>
            </View>
            <ActionButton
              label={t('Cancelar')}
              icon="close-outline"
              variant="secondary"
              onPress={flow.cancel}
            />
          </>
        )}

        {flow.status === 'analyzing' && (
          <>
            <View style={styles.card}>
              <Preview uri={flow.previewUri} />
            </View>
            <View style={[styles.card, { backgroundColor: colors.tint }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 999,
                    backgroundColor: colors.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="sparkles-outline" size={22} color={colors.onPrimary} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    accessibilityLiveRegion="polite"
                    style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}
                  >
                    {t('Analizando tu prenda…')}
                  </Text>
                  <Text style={styles.small}>
                    {t('Detectaremos la categoría, el color y la temporada. Después podrás revisarlo.')}
                  </Text>
                  <Text style={styles.small}>
                    {t('Continuando con las etiquetas…')}
                    {mode === 'fixture' ? t(' Demo: el análisis es simulado.') : ''}
                  </Text>
                </View>
              </View>
            </View>
            <ActionButton
              label={t('Revisar etiquetas')}
              icon="pricetags-outline"
              onPress={flow.goToTags}
            />
            <ActionButton
              label={t('Cancelar')}
              icon="close-outline"
              variant="secondary"
              onPress={flow.cancel}
            />
          </>
        )}

        {flow.status === 'error' && (
          <>
            {flow.previewUri && (
              <View style={styles.card}>
                <Preview uri={flow.previewUri} />
              </View>
            )}
            <View style={[styles.card, { backgroundColor: colors.errorBg }]}>
              <Text
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                style={{ color: colors.error, fontSize: 15, lineHeight: 22 }}
              >
                {t(flow.error?.message ?? 'No se ha podido añadir la prenda.')}
              </Text>
              {flow.error?.code === 'PERMISSION_DENIED' && (
                <Text style={styles.small}>
                  {t('Puedes activar el permiso en los ajustes del sistema y volver a intentarlo.')}
                </Text>
              )}
            </View>
            {canRetry && (
              <ActionButton
                label={t('Reintentar')}
                icon="refresh-outline"
                onPress={() => void flow.retry()}
              />
            )}
            <ActionButton
              label={t('Elegir otra imagen')}
              icon="images-outline"
              variant="secondary"
              onPress={flow.reset}
            />
          </>
        )}
      </View>
    </ScrollView>
  );
}
