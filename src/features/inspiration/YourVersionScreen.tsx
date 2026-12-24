import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import type { GarmentRef, InspirationRef, MatchResult } from '../../contracts/lookbook';
import { getDomainRuntime } from '../lookbook/runtime';
import { Art, Button, caught, Loading, Notice, Page, styles } from '../lookbook/ui';
import { outfitFromMatch, replaceMatch } from './matching';
import { Text } from '../../ui/Text';

export default function YourVersionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [inspiration, setInspiration] = useState<InspirationRef>(); const [garments, setGarments] = useState<GarmentRef[]>([]);
  const [match, setMatch] = useState<MatchResult>(); const [error, setError] = useState(''); const [busy, setBusy] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      const r = getDomainRuntime();
      const [i, g] = await Promise.all([r.domain.getInspiration(id), r.wardrobe.listGarments()]);
      return { i, g, m: await r.domain.matchInspiration(i, g) };
    }).then(({ i, g, m }) => { if (active) { setInspiration(i); setGarments(g); setMatch(m); setBusy(false); } })
      .catch((e) => { if (active) { setError(caught(e)); setBusy(false); } });
    return () => { active = false; };
  }, [id, revision]);
  async function navigate(action: 'tryon' | 'save') {
    if (!match) return; setBusy(true); setError('');
    try {
      const r = getDomainRuntime(); const draft = outfitFromMatch(match, garments, r.domain.userId);
      if (action === 'tryon') {
        const outfit = await r.outfits.saveOutfit(draft);
        router.push({ pathname: '/tryon/[id]', params: { id: outfit.id } });
      } else {
        const assets = draft.garmentIds.flatMap((id) => { const g = garments.find((x) => x.id === id); return g ? [g.asset ?? { bucket: 'garment-images', path: g.imagePath }] : []; });
        router.push({ pathname: '/lookbook/save', params: { request: JSON.stringify({ garmentIds: draft.garmentIds, assets, imagePaths: assets.map((a) => a.path), suggestedName: 'Mi versión' }) } });
      }
    } catch (e) { setError(caught(e)); } finally { setBusy(false); }
  }
  const count = match?.matches.filter((m) => m.garmentId).length ?? 0;
  const selectedGarments = match?.matches.flatMap((m) => {
    const garment = garments.find((g) => g.id === m.garmentId);
    return garment ? [garment] : [];
  }) ?? [];
  return <Page eyebrow="02 / REINTERPRETA" title="Tu versión. Tu estilo.">
    <Text style={styles.body}>No necesitas copiarlo todo. Empieza por lo que ya tienes y cambia las piezas a tu manera.</Text>
    {busy && <Loading />}{error && <Notice message={error} retry={() => { setBusy(true); setError(''); setRevision((n) => n + 1); }} />}
    {inspiration?.id === id && match && <>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'stretch' }}>
        <View style={[styles.card, { flex: 1, minWidth: 0, padding: 10 }]}><Text style={styles.small}>La inspiración</Text><Art asset={inspiration.asset} label="Look de inspiración" height={240} /><Text style={styles.small}>{inspiration.mode === 'fixture' ? 'Descripción de ejemplo' : 'Hecho con IA · revisa la descripción'}</Text></View>
        <View style={[styles.card, { flex: 1, minWidth: 0, padding: 10 }]}><Text style={styles.small}>Tu versión</Text>
          {selectedGarments.map((garment) => <Art key={garment.id} asset={garment.asset ?? { bucket: 'garment-images', path: garment.imagePath }} label={'Prenda de tu versión: ' + garment.category} height={Math.max(64, 240 / selectedGarments.length - 12)} />)}
          {count === 0 && <Text style={styles.small}>Sin coincidencias todavía</Text>}
        </View>
      </View>
      <View style={styles.card}><Text style={styles.heading}>En tu armario</Text><Text style={styles.title}>{count} de {match.matches.length}</Text><Text style={styles.body}>piezas para reinterpretar este look</Text><Text style={styles.small}>{match.explanation}</Text>
        {count === 0 && <><Text style={styles.body}>Todavía no encontramos coincidencias. Añade alguna prenda de estas categorías o prueba otra inspiración.</Text><Button label="Ir a mi armario" onPress={() => router.push('/wardrobe')} secondary /></>}
        <Button label="Guardar mi versión" onPress={() => void navigate('save')} disabled={busy || count === 0} />
        <Button label="Probar el outfit" onPress={() => void navigate('tryon')} disabled={busy || count === 0} secondary />
        {getDomainRuntime().domain.mode === 'fixture' && <Text style={styles.small}>La prueba virtual aún no está disponible en esta demo.</Text>}
      </View>
      {match.matches.map((m, index) => {
        const garment = garments.find((g) => g.id === m.garmentId);
        const alternatives = garments.filter((g) => g.category === m.piece.category && !g.archived && g.status === 'ready' && !match.matches.some((x, i) => i !== index && x.garmentId === g.id));
        return <View key={index} style={styles.card}><Text style={styles.heading}>{m.piece.description}</Text>
          {garment ? <><Art asset={garment.asset ?? { bucket: 'garment-images', path: garment.imagePath }} label={m.piece.description + ' de tu armario'} height={160} /><Text style={styles.body}>Tu prenda · {garment.colors.join(', ')}</Text></> : <Text style={styles.body}>Te falta esta pieza. Puedes continuar con las que tienes.</Text>}
          {alternatives.length > 1 && <Button label={'Cambiar ' + m.piece.description.toLowerCase()} secondary disabled={busy} onPress={() => { try { const next = alternatives[(alternatives.findIndex((g) => g.id === m.garmentId) + 1) % alternatives.length]; setMatch(replaceMatch(match, index, next.id, garments, getDomainRuntime().domain.userId)); } catch (e) { setError(caught(e)); } }} />}
        </View>;
      })}
    </>}
  </Page>;
}
