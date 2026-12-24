import { useCallback, useState, type ReactNode } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Text, View } from 'react-native';
import type { LookRef } from '../../contracts/lookbook';
import { getDomainRuntime } from './runtime';
import { Art, Button, caught, Loading, Notice, Page, styles } from './ui';

export default function LookbookScreen({ headerAside }: { headerAside?: ReactNode } = {}) {
  const [looks, setLooks] = useState<LookRef[]>([]); const [busy, setBusy] = useState(true); const [error, setError] = useState('');
  const load = useCallback(async () => { setBusy(true); setError(''); try { setLooks(await getDomainRuntime().domain.listLooks()); } catch (e) { setError(caught(e)); } finally { setBusy(false); } }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  return <Page eyebrow="Tus outfits guardados" title="Looks para repetir." aside={headerAside}>
    <Text style={styles.body}>Tus combinaciones favoritas, listas para volver a salir.</Text>
    {busy && <Loading />}{error && <Notice message={error} retry={() => void load()} />}
    {!busy && !error && !looks.length && <View style={styles.card}><Text style={styles.heading}>Tu próximo favorito empieza aquí</Text><Text style={styles.body}>Guarda una combinación desde Tu versión o desde un outfit. Este espacio irá creciendo contigo.</Text><Button label="Buscar inspiración" onPress={() => router.push('/inspiration')} /></View>}
    <View style={styles.grid}>{looks.map((look) => <View key={look.id} style={[styles.card, styles.tile]}>
      {look.assets[0] && <Art asset={look.assets[0]} label={look.name} />}
      <Text style={styles.heading}>{look.name}</Text><Text style={styles.small}>{look.garmentIds.length} prendas · {new Date(look.createdAt).toLocaleDateString('es-ES')}</Text>
      <Button label={'Ver ' + look.name} onPress={() => router.push({ pathname: '/lookbook/[id]', params: { id: look.id } })} secondary />
    </View>)}</View>
  </Page>;
}
