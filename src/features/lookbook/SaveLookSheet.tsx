import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { object } from '../../contracts/lookbook';
import type { SaveLookRequest } from '../../contracts/lookbook';
import { getDomainRuntime, newRequestId } from './runtime';
import { Button, caught, Loading, Notice, Page, styles } from './ui';
import { Text, TextInput } from '../../ui/Text';
import { t } from '../../i18n/translate';

export function SaveLookSheet() {
  const { request } = useLocalSearchParams<{ request?: string }>();
  const [input] = useState(() => { try { if (!request || request.length > 12000) return null; return object(JSON.parse(request)) as unknown as SaveLookRequest; } catch { return null; } });
  // The field starts empty and shows the suggestion in grey; left empty, the look keeps the suggestion.
  const [name, setName] = useState('');
  const suggestion = typeof input?.suggestedName === 'string' && input.suggestedName.trim() ? input.suggestedName.trim().slice(0, 80) : '';
  const finalName = name.trim() || suggestion;
  const [key] = useState(() => input?.idempotencyKey || newRequestId());
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function save() {
    if (!input) return; setBusy(true); setError('');
    try { const look = await getDomainRuntime().domain.saveLook({ ...input, name: finalName, idempotencyKey: key }); router.replace({ pathname: '/lookbook/[id]', params: { id: look.id } }); }
    catch (e) { setError(caught(e)); } finally { setBusy(false); }
  }
  return <Page eyebrow={t('03 / GUÁRDALO')} title={t('Un look para volver a ti.')}>
    {!input ? <Notice message={t('Abre Guardar desde un outfit o desde Tu versión para seleccionar las prendas.')} /> :
      <View style={styles.card}><Text style={styles.heading}>{t('Ponle un nombre')}</Text><Text style={styles.body}>{t('Encuéntralo cuando quieras repetir esa sensación.')}</Text>
        <TextInput accessibilityLabel={t('Nombre del look')} placeholder={suggestion || t('Por ejemplo: Un sábado sin planes')} value={name} onChangeText={setName} maxLength={80} style={styles.input} editable={!busy} />
        <Button label={t('Guardar en mi lookbook')} onPress={() => void save()} disabled={busy || !finalName} />
        <Button label={t('Cancelar')} onPress={() => router.back()} secondary disabled={busy} />
      </View>}
    {busy && <Loading label={t('Guardando tu look…')} />}{error && <Notice message={error} retry={() => void save()} />}
  </Page>;
}
