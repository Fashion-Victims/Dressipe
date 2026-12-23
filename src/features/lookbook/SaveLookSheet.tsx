import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, TextInput, View } from 'react-native';
import { object } from '../../contracts/lookbook';
import type { SaveLookRequest } from '../../contracts/lookbook';
import { getDomainRuntime, newRequestId } from './runtime';
import { Button, caught, Loading, Notice, Page, styles } from './ui';

export function SaveLookSheet() {
  const { request } = useLocalSearchParams<{ request?: string }>();
  const [input] = useState(() => { try { if (!request || request.length > 12000) return null; return object(JSON.parse(request)) as unknown as SaveLookRequest; } catch { return null; } });
  // The field starts empty: the suggestion is only a grey example, so nothing has to be deleted first.
  const [name, setName] = useState('');
  const suggestion = typeof input?.suggestedName === 'string' && input.suggestedName.trim() ? input.suggestedName.trim().slice(0, 80) : 'Un sábado sin planes';
  const [key] = useState(() => input?.idempotencyKey || newRequestId());
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function save() {
    if (!input) return; setBusy(true); setError('');
    try { const look = await getDomainRuntime().domain.saveLook({ ...input, name, idempotencyKey: key }); router.replace({ pathname: '/lookbook/[id]', params: { id: look.id } }); }
    catch (e) { setError(caught(e)); } finally { setBusy(false); }
  }
  return <Page eyebrow="03 / GUÁRDALO" title="Un look para volver a ti.">
    {!input ? <Notice message="Abre Guardar desde un outfit o desde Tu versión para seleccionar las prendas." /> :
      <View style={styles.card}><Text style={styles.heading}>Ponle un nombre</Text><Text style={styles.body}>Encuéntralo cuando quieras repetir esa sensación.</Text>
        <TextInput accessibilityLabel="Nombre del look" placeholder={'Por ejemplo: ' + suggestion} value={name} onChangeText={setName} maxLength={80} style={styles.input} editable={!busy} />
        <Button label="Guardar en mi lookbook" onPress={() => void save()} disabled={busy || !name.trim()} />
        <Button label="Cancelar" onPress={() => router.back()} secondary disabled={busy} />
      </View>}
    {busy && <Loading label="Guardando tu look…" />}{error && <Notice message={error} retry={() => void save()} />}
  </Page>;
}
