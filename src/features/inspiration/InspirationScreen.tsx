import { useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Text, TextInput, View } from 'react-native';
import { DomainError } from '../../contracts/lookbook';
import type { ImageInput } from '../../contracts/lookbook';
import { getDomainRuntime } from '../lookbook/runtime';
import { Art, Button, caught, Loading, Notice, Page, styles } from '../lookbook/ui';
import { fixtureInspiration } from './fixtures';

export default function InspirationScreen({ headerAside }: { headerAside?: ReactNode } = {}) {
  const [url, setUrl] = useState(''); const [image, setImage] = useState<ImageInput>();
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function pickImage() {
    setError('');
    try {
      const selected = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.8, allowsMultipleSelection: false });
      if (selected.canceled) return;
      const asset = selected.assets[0];
      if (!asset.base64 || !['image/png', 'image/jpeg'].includes(asset.mimeType ?? '') || asset.base64.length * 0.75 > 4 * 1024 * 1024) throw new DomainError('INVALID_IMAGE', 'Elige una imagen JPG o PNG de hasta 4 MB.');
      setImage({ base64: asset.base64, mimeType: asset.mimeType!, fileName: asset.fileName ?? 'inspiracion.jpg' }); setUrl('');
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
      {image && <Text style={styles.body}>Captura seleccionada: {image.fileName}</Text>}
      <Button label="Crear mi versión" onPress={() => void analyze()} disabled={busy || (!url.trim() && !image)} />
    </View>
    {busy && <Loading label="Estamos identificando las prendas del look…" />}{error && <Notice message={error} />}
    <View style={styles.card}>
      <Text style={styles.eyebrow}>PRUEBA EL RECORRIDO</Text><Text style={styles.heading}>Más posibilidades con lo que ya tienes.</Text>
      <Art asset={fixtureInspiration.asset} label="Ilustración de ejemplo: camiseta blanca, pantalón azul y zapatillas" />
      <Text style={styles.small}>Ejemplo ilustrado. La demo no analiza tus imágenes ni consume créditos de IA.</Text>
      <Button label="Explorar el ejemplo" onPress={() => void analyze(true)} disabled={busy} secondary />
    </View>
  </Page>;
}
