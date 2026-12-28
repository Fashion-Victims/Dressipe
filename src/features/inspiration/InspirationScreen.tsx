import { useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { Image, View } from 'react-native';
import { DomainError } from '../../contracts/lookbook';
import type { ImageInput } from '../../contracts/lookbook';
import { getDomainRuntime } from '../lookbook/runtime';
import { Art, Button, caught, Loading, Notice, Page, styles } from '../lookbook/ui';
import { cropCapture, pickCapture } from './captureImage';
import type { Capture } from './captureImage';
import { CropCapture } from './CropCapture';
import type { Crop } from './captureCrop';
import { fixtureInspiration } from './fixtures';
import { Text, TextInput } from '../../ui/Text';
import { t } from '../../i18n/translate';

/** The illustrated example only exists in demo mode: the live service has no fixture to analyse. */
function isDemo() {
  try { return getDomainRuntime().domain.mode === 'fixture'; } catch { return false; }
}

export default function InspirationScreen({ headerAside }: { headerAside?: ReactNode } = {}) {
  const [url, setUrl] = useState(''); const [image, setImage] = useState<ImageInput>(); const [preview, setPreview] = useState('');
  const [capture, setCapture] = useState<Capture | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function pickImage() {
    setError('');
    try { setCapture(await pickCapture()); } catch (e) { setError(caught(e)); }
  }
  async function takeCrop(crop: Crop) {
    if (!capture) return;
    const cropped = await cropCapture(capture, crop);
    setImage(cropped.image); setPreview(cropped.uri); setUrl(''); setCapture(null);
  }
  async function analyze(fixture = false) {
    setBusy(true); setError('');
    try {
      if (!fixture && !image && !url.trim()) throw new DomainError('INVALID_INPUT', 'Pega un enlace o selecciona una captura.');
      const inspiration = await getDomainRuntime().domain.analyzeInspiration(fixture ? { fixture: true } : image ? { image } : { url: url.trim() });
      router.push({ pathname: '/your-version/[id]', params: { id: inspiration.id } });
    } catch (e) { setError(caught(e)); } finally { setBusy(false); }
  }
  return <Page eyebrow={t('Combina la inspiración con tu armario')} title={t('Un look que te gusta. Un armario que ya tienes.')} aside={headerAside}>
    <Text style={styles.body}>{t('Convierte una idea en tu propia combinación. Empieza con un enlace o una captura del look.')}</Text>
    <View style={styles.card}>
      <Text style={styles.heading}>{t('Trae tu inspiración')}</Text><Text style={styles.small}>{t('Enlace de Pinterest o de una página pública')}</Text>
      <TextInput accessibilityLabel={t('Enlace de inspiración')} placeholder="https://…" value={url} onChangeText={(value) => { setUrl(value); setImage(undefined); }} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={styles.input} editable={!busy} />
      <Text style={styles.small}>{t('Si una página no permite leer su imagen, utiliza una captura. Podrás recortarla para quedarte con una sola prenda.')}</Text>
      <Button label={image ? t('Cambiar captura seleccionada') : t('Subir una captura')} onPress={() => void pickImage()} disabled={busy} secondary />
      {image && <><Image source={{ uri: preview }} accessibilityLabel={t('Vista previa de la captura seleccionada')} style={{ width: '100%', height: 240 }} resizeMode="contain" />
        <Text style={styles.small}>{t('Captura lista para analizar.')}</Text></>}
      <Button label={t('Crear mi versión')} onPress={() => void analyze()} disabled={busy || (!url.trim() && !image)} />
    </View>
    {busy && <Loading label={t('Estamos identificando las prendas del look…')} />}{error && <Notice message={error} />}
    {isDemo() && <View style={styles.card}>
      <Text style={styles.eyebrow}>{t('PRUEBA EL RECORRIDO')}</Text><Text style={styles.heading}>{t('Más posibilidades con lo que ya tienes.')}</Text>
      <Art asset={fixtureInspiration.asset} label={t('Ilustración de ejemplo: camiseta blanca, pantalón azul y zapatillas')} />
      <Text style={styles.small}>{t('Ejemplo ilustrado. La demo no analiza tus imágenes ni consume créditos de IA.')}</Text>
      <Button label={t('Explorar el ejemplo')} onPress={() => void analyze(true)} disabled={busy} secondary />
    </View>}
    {capture && <CropCapture capture={capture} onCancel={() => setCapture(null)} onUse={takeCrop} />}
  </Page>;
}
