import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Alert, Platform, Text, View } from 'react-native';
import type { LookRef } from '../../contracts/lookbook';
import { getDomainRuntime } from './runtime';
import { exportLookImage } from './sharing';
import { Art, Button, caught, Loading, Notice, Page, styles } from './ui';

export default function LookDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [look, setLook] = useState<LookRef>(); const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(true); const [selected, setSelected] = useState(0);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => getDomainRuntime().domain.getLook(id))
      .then((value) => { if (active) { setLook(value); setBusy(false); } })
      .catch((e) => { if (active) { setError(caught(e)); setBusy(false); } });
    return () => { active = false; };
  }, [id, revision]);
  async function perform(intent: 'share' | 'download') {
    if (!look?.assets[selected]) return; setBusy(true); setError(''); setMessage('');
    try {
      const { domain } = getDomainRuntime();
      const asset = look.assets[selected];
      const uri = await domain.resolveAsset(asset);
      // Android drawable names have no extension. The demo try-on is always a JPEG.
      const status = await exportLookImage(uri, intent, domain.mode === 'fixture' && asset.bucket === 'tryon-images');
      setMessage(status === 'shared' ? 'Se han abierto las opciones para compartir.' : status === 'downloaded' ? 'Imagen descargada.' : 'Has cancelado el envío.'); }
    catch (e) { setError(caught(e)); } finally { setBusy(false); }
  }
  function exportImage(intent: 'share' | 'download') {
    if (look?.assets[selected]?.bucket === 'body-photos') {
      const note = 'Esta imagen incluye tu foto corporal. ¿Quieres continuar?';
      if (Platform.OS === 'web') { if (window.confirm(note)) void perform(intent); }
      else Alert.alert('Foto personal', note, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Continuar', onPress: () => void perform(intent) }]);
    } else void perform(intent);
  }
  return <Page eyebrow="TU LOOKBOOK" title={look?.name ?? 'Tu look'}>
    {busy && <Loading />}{error && <Notice message={error} retry={() => { setBusy(true); setError(''); setRevision((n) => n + 1); }} />}
    {look?.id === id && <View style={styles.card}>
      {look.assets[selected] ? <Art asset={look.assets[selected]} label={look.name} height={350} /> : <Text style={styles.body}>Las prendas siguen guardadas; este look no tiene una imagen disponible.</Text>}
      {look.assets.length > 1 && <View style={styles.row}>{look.assets.map((_, i) => <Button key={i} label={'Imagen ' + (i + 1)} onPress={() => setSelected(i)} secondary={selected !== i} />)}</View>}
      <Text style={styles.body}>{look.garmentIds.length} prendas de tu armario</Text>
      <Text style={styles.small}>Compartir y descargar utiliza la imagen seleccionada. Tus originales siguen siendo privados.</Text>
      <Button label="Compartir imagen" onPress={() => exportImage('share')} disabled={busy || !look.assets.length} />
      <Button label="Descargar imagen" onPress={() => exportImage('download')} disabled={busy || !look.assets.length} secondary />
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.body}>{message}</Text>}
    </View>}
  </Page>;
}
