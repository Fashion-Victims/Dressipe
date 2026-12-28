import { useState } from 'react';
import { Image, Modal, StyleSheet, View } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, caught, Notice, styles } from '../lookbook/ui';
import { colors, radius, spacing } from '../../ui/theme';
import { Text } from '../../ui/Text';
import { dragCrop, fitImage, FULL_CROP } from './captureCrop';
import type { Crop, Handle } from './captureCrop';
import type { Capture } from './captureImage';
import { t } from '../../i18n/translate';

const HANDLE = 44;
const CORNERS = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as const;

/**
 * Crop step after choosing a capture. Own screen instead of the system one because iOS only offers a
 * square, which cuts full-body looks. The frame starts on the whole image, so cropping is optional.
 */
export function CropCapture({ capture, onCancel, onUse }: { capture: Capture; onCancel: () => void; onUse: (crop: Crop) => Promise<void> }) {
  const insets = useSafeAreaInsets();
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const [crop, setCrop] = useState<Crop>(FULL_CROP);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [drag, setDrag] = useState<{ start: Crop; x: number; y: number }>();

  // The stage keeps half a handle of margin: Android ignores touches outside the parent view.
  const image = fitImage(capture, { width: Math.max(1, stage.width - HANDLE), height: Math.max(1, stage.height - HANDLE) });
  const left = (stage.width - image.width) / 2; const top = (stage.height - image.height) / 2;
  const frame = { left: left + crop.x * image.width, top: top + crop.y * image.height, width: crop.width * image.width, height: crop.height * image.height };

  const dragWith = (handle: Handle) => ({
    onStartShouldSetResponder: () => !busy,
    onResponderTerminationRequest: () => false,
    onResponderGrant: ({ nativeEvent }: GestureResponderEvent) => setDrag({ start: crop, x: nativeEvent.pageX, y: nativeEvent.pageY }),
    onResponderMove: ({ nativeEvent }: GestureResponderEvent) => {
      if (drag) setCrop(dragCrop(drag.start, handle, (nativeEvent.pageX - drag.x) / image.width, (nativeEvent.pageY - drag.y) / image.height));
    },
  });
  async function use() {
    setBusy(true); setError('');
    try { await onUse(crop); } catch (e) { setError(caught(e)); setBusy(false); }
  }

  return <Modal visible animationType="slide" onRequestClose={onCancel}>
    <View style={[s.page, { paddingTop: insets.top + spacing.md, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      <Text accessibilityRole="header" style={styles.heading}>{t('Recorta la captura')}</Text>
      <Text style={styles.small}>{t('Mueve las esquinas para quedarte con una prenda, o usa la imagen entera.')}</Text>
      <View style={s.stage} onLayout={({ nativeEvent }) => setStage(nativeEvent.layout)}>
        {stage.width > 0 && <>
          <Image source={{ uri: capture.uri }} accessibilityLabel={t('Captura que vas a recortar')} style={{ position: 'absolute', left, top, width: image.width, height: image.height }} />
          <View pointerEvents="none" style={[s.shade, { left, top, width: image.width, height: frame.top - top }]} />
          <View pointerEvents="none" style={[s.shade, { left, top: frame.top + frame.height, width: image.width, height: top + image.height - frame.top - frame.height }]} />
          <View pointerEvents="none" style={[s.shade, { left, top: frame.top, width: frame.left - left, height: frame.height }]} />
          <View pointerEvents="none" style={[s.shade, { left: frame.left + frame.width, top: frame.top, width: left + image.width - frame.left - frame.width, height: frame.height }]} />
          <View testID="crop-frame" {...dragWith('move')} style={[s.frame, frame]} />
          {CORNERS.map((corner) => <View key={corner} testID={'crop-' + corner} {...dragWith(corner)} style={[s.handle, {
            left: frame.left + (corner.endsWith('Right') ? frame.width : 0) - HANDLE / 2,
            top: frame.top + (corner.startsWith('bottom') ? frame.height : 0) - HANDLE / 2,
          }]}><View style={s.knob} /></View>)}
        </>}
      </View>
      {error !== '' && <Notice message={error} />}
      <Button label={busy ? t('Preparando la imagen…') : t('Usar imagen')} onPress={() => void use()} disabled={busy} />
      <Button label={t('Cancelar')} onPress={onCancel} disabled={busy} secondary />
    </View>
  </Modal>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface, paddingHorizontal: spacing.page, gap: spacing.bento },
  stage: { flex: 1, overflow: 'hidden' },
  shade: { position: 'absolute', backgroundColor: 'rgba(30,42,43,0.55)' },
  frame: { position: 'absolute', borderWidth: 2, borderColor: colors.card },
  handle: { position: 'absolute', width: HANDLE, height: HANDLE, alignItems: 'center', justifyContent: 'center' },
  knob: { width: 20, height: 20, borderRadius: radius.full, backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.card },
});
