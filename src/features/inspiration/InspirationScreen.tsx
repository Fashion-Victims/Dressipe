import { useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Image, Platform, View } from 'react-native';
import { DomainError } from '../../contracts/lookbook';
import type { ImageInput } from '../../contracts/lookbook';
import { getDomainRuntime } from '../lookbook/runtime';
import { Art, Button, caught, Loading, Notice, Page, styles } from '../lookbook/ui';
import { fixtureInspiration } from './fixtures';
import { Text, TextInput } from '../../ui/Text';

/** The illustrated example only exists in demo mode: the live service has no fixture to analyse. */
function isDemo() {
  try { return getDomainRuntime().domain.mode === 'fixture'; } catch { return false; }
}

export default function InspirationScreen({ headerAside }: { headerAside?: ReactNode } = {}) {
  const [url, setUrl] = useState(''); const [image, setImage] = useState<ImageInput>(); const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  // Cropping is optional: on iOS the system crop is always square and would cut a full-body look.
  async function pickImage(crop = false) {
    setError('');
    try {
      const selected = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.8, allowsMultipleSelection: false, allowsEditing: crop });
      if (selected.canceled) return;
      const asset = selected.assets[0];
      if (!asset.base64 || !['image/png', 'image/jpeg'].includes(asset.mimeType ?? '') || asset.base64.length * 0.75 > 4 * 1024 * 1024) throw new DomainError('INVALID_IMAGE', 'Elige una imagen JPG o PNG de hasta 4 MB.');
      setImage({ base64: asset.base64, mimeType: asset.mimeType!, fileName: asset.fileName ?? 'inspiracion.jpg' }); setPreview(asset.uri); setUrl('');
    } catch (e) { setError(caught(e)); }
  }
  async function analyze(fixture = false) {
    setBusy(true); setError('');
    try {
      if (!fixture && !image && !url.trim()) throw new DomainError('INVALID_INPUT', 'Pega un enlace o selecciona una captura.');
      const inspiration = await getDomainRuntime().domain.analyzeInspiration(fixture ? { fixture: true } : image ? { image } : { url: url.trim() });
      router.push({ pathname: '/your-version/[id]', params: { id: inspiration.id } });
    } catch (e) { setError(caught(e)); } finally { setBusy(false); }
  }
  return <Page eyebrow="Combina la inspiración con tu armario" title="Un look que te gusta. Un armario que ya tienes." aside={headerAside}>
    <Text style={styles.body}>Convierte una idea en tu propia combinación. Empieza con un enlace o una captura del look.</Text>
    <View style={styles.card}>
      <Text style={styles.heading}>Trae tu inspiración</Text><Text style={styles.small}>Enlace de Pinterest o de una página pública</Text>
      <TextInput accessibilityLabel="Enlace de inspiración" placeholder="https://…" value={url} onChangeText={(value) => { setUrl(value); setImage(undefined); }} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={styles.input} editable={!busy} />
      <Text style={styles.small}>Si una página no permite leer su imagen, utiliza una captura. JPG o PNG, hasta 4 MB.</Text>
      <Button label={image ? 'Cambiar captura seleccionada' : 'Subir una captura'} onPress={() => void pickImage()} disabled={busy} secondary />
      {Platform.OS !== 'web' && <><Button label="Recortar una prenda" onPress={() => void pickImage(true)} disabled={busy} secondary />
        <Text style={styles.small}>¿Solo te interesa una prenda? Elige la foto y recorta esa parte.</Text></>}
      {image && <><Image source={{ uri: preview }} accessibilityLabel="Vista previa de la captura seleccionada" style={{ width: '100%', height: 240 }} resizeMode="contain" />
        <Text style={styles.body}>Captura seleccionada: {image.fileName}</Text></>}
      <Button label="Crear mi versión" onPress={() => void analyze()} disabled={busy || (!url.trim() && !image)} />
    </View>
    {busy && <Loading label="Estamos identificando las prendas del look…" />}{error && <Notice message={error} />}
    {isDemo() && <View style={styles.card}>
      <Text style={styles.eyebrow}>PRUEBA EL RECORRIDO</Text><Text style={styles.heading}>Más posibilidades con lo que ya tienes.</Text>
      <Art asset={fixtureInspiration.asset} label="Ilustración de ejemplo: camiseta blanca, pantalón azul y zapatillas" />
      <Text style={styles.small}>Ejemplo ilustrado. La demo no analiza tus imágenes ni consume créditos de IA.</Text>
      <Button label="Explorar el ejemplo" onPress={() => void analyze(true)} disabled={busy} secondary />
    </View>}
  </Page>;
}
