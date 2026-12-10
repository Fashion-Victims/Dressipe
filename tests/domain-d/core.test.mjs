import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAsset, parsePieces, parseSaveLook, result } from '../../src/contracts/lookbook/index.ts';
import { matchByAttributes, outfitFromMatch, replaceMatch } from '../../src/features/inspiration/matching.ts';
import { createLocalLookRepository } from '../../src/features/lookbook/repository.ts';
import { createRemoteDomainD } from '../../src/features/lookbook/api.ts';
import { consumePublicPorts, publishLookbookPort } from '../../src/contracts/lookbook/ports.ts';
import { createLookExportPort } from '../../src/features/lookbook/export.ts';

const inspiration = { id:'pin',userId:'alice',pieces:[{category:'top',colors:['blanco'],description:'Camiseta'},{category:'bag',colors:['beige'],description:'Bolso'}] };
const garments = [
  {id:'top-1',userId:'alice',category:'top',colors:['blanco'],status:'ready'},
  {id:'top-2',userId:'alice',category:'top',colors:['verde'],status:'ready'},
  {id:'private-bag',userId:'bob',category:'bag',colors:['beige'],status:'ready'},
  {id:'archived-bag',userId:'alice',category:'bag',colors:['beige'],status:'ready',archived:true},
];
const request = { name:'Mi sábado',garmentIds:['top-1'],imagePaths:['alice/look.png'],idempotencyKey:'save-1' };
const memory = () => { const data=new Map(); return {async getItem(k){return data.get(k)??null;},async setItem(k,v){data.set(k,v);}}; };
test('matching uses only active owned pieces, and reports missing items without shopping',()=>{
  const m=matchByAttributes(inspiration,garments,'alice');
  assert.deepEqual(m.matches.map(x=>x.garmentId),['top-1',null]);assert.equal(m.mode,'rules');
  assert.throws(()=>matchByAttributes(inspiration,garments,'bob'),/acceder/);
});
test('empty wardrobes and unsuitable categories yield an actionable empty result',()=>{
  const m=matchByAttributes(inspiration,[],'alice');assert.equal(m.matches.every(x=>x.garmentId===null),true);
  assert.throws(()=>outfitFromMatch(m,[],'alice'),/Añade/);
});
test('replacement preserves category, ownership and unique usage',()=>{
  const m=matchByAttributes(inspiration,garments,'alice');const next=replaceMatch(m,0,'top-2',garments,'alice');
  assert.equal(next.matches[0].garmentId,'top-2');assert.equal(m.matches[0].garmentId,'top-1');
  assert.throws(()=>replaceMatch(m,1,'private-bag',garments,'alice'));assert.throws(()=>replaceMatch(m,1,'top-1',garments,'alice'));
  assert.deepEqual(outfitFromMatch(next,garments,'alice').garmentIds,['top-2']);
});
test('AI data is validated rather than trusted',()=>{
  assert.throws(()=>parsePieces([{category:'buy-now',colors:[],description:'x'}]));assert.throws(()=>parsePieces([]));
  assert.throws(()=>parsePieces([{category:'top',colors:'white',description:'x'}]));assert.equal(parsePieces(inspiration.pieces).length,2);
});
test('private asset paths reject traversal, foreign owners, URLs and ambiguous encodings',()=>{
  for(const path of ['bob/a.png','alice/../bob/a.png','https://private/img','alice/%2e%2e/img','alice/a\\b','/alice/a.png']) assert.throws(()=>parseAsset({bucket:'look-images',path},'alice'),path);
  assert.throws(()=>parseAsset({bucket:'public',path:'alice/a.png'},'alice'));
  assert.equal(parseAsset({bucket:'look-images',path:'alice/a.png'},'alice').path,'alice/a.png');
  assert.throws(()=>parseSaveLook({...request,garmentIds:[]},'alice'));
});
test('concurrent retries persist one look, including after recreating the adapter',async()=>{
  const store=memory();let n=0;const repo=createLocalLookRepository(store,'alice',()=>String(++n));
  const [a,b]=await Promise.all([repo.saveLook(request),repo.saveLook(request)]);
  assert.equal(a.id,b.id);assert.equal((await repo.listLooks()).length,1);
  const restart=createLocalLookRepository(store,'alice',()=>String(++n));assert.equal((await restart.getLook(a.id)).name,'Mi sábado');
  await assert.rejects(repo.saveLook({...request,name:'Otro'}),/otro look/);
  const another=createLocalLookRepository(store,'bob',()=>String(++n));
  assert.equal((await another.listLooks()).length,0);await assert.rejects(another.getLook(a.id),/encontrado/);
});
test('a failed storage write can be retried without poisoning subsequent operations',async()=>{
  const backing=memory();let fail=true;
  const repo=createLocalLookRepository({...backing,async setItem(k,v){if(fail){fail=false;throw Error('offline');}await backing.setItem(k,v);}},'alice',()=>String(Date.now()));
  await assert.rejects(repo.saveLook(request));assert.equal((await repo.saveLook(request)).name,request.name);
});
test('Result envelopes interoperate with other domains and preserve retryable errors',async()=>{
  const ports=consumePublicPorts({
    wardrobe:{async listGarments(){return {ok:true,data:garments};}},
    outfits:{async saveOutfit(){return {ok:false,error:{code:'OFFLINE',message:'Sin conexión',retryable:true}};}},
  });
  assert.equal((await ports.wardrobe.listGarments()).length,4);
  await assert.rejects(ports.outfits.saveOutfit({}),e=>e.code==='OFFLINE'&&e.retryable);
  const published=publishLookbookPort({async listLooks(){return [];}});
  assert.deepEqual(await published.listLooks(),{ok:true,data:[]});
});
test('network timeout is a retryable domain failure',async()=>{
  const api=createRemoteDomainD({url:'https://example.supabase.co',publishableKey:'public',session:{userId:'alice',accessToken:'test-session'},fetcher:async()=>{throw new DOMException('timeout','TimeoutError');}});
  const response=await result(()=>api.listLooks());assert.equal(response.error.code,'NETWORK');assert.equal(response.error.retryable,true);
});
test('legacy save requests stay compatible and reuse the generated key on retry', async () => {
  const repo = createLocalLookRepository(memory(), 'alice', () => 'look-1');
  const publicPort = publishLookbookPort(repo, () => 'generated-key');
  const { idempotencyKey: _, ...legacy } = request;
  const first = await publicPort.saveLook(legacy);
  const retry = await publicPort.saveLook(legacy);
  assert.equal(first.ok, true); assert.equal(retry.data.id, first.data.id);
  assert.equal((await publicPort.listLooks()).data.length, 1);
});
test('public exports resolve private assets and require body-photo consent before platform effects', async () => {
  const calls = [];
  const domain = {
    async getLook(id) { return { assets: [{ bucket: id === 'body' ? 'body-photos' : 'look-images', path: 'alice/image.png' }] }; },
    async resolveAsset(asset) { calls.push(asset); return 'https://storage.example/temporary-url'; },
  };
  const exports = createLookExportPort(domain, async (uri, intent) => { calls.push({ uri, intent }); return 'downloaded'; });
  assert.equal((await exports.shareLook('body')).error.code, 'CONSENT_REQUIRED'); assert.equal(calls.length, 0);
  assert.equal((await exports.downloadLook('look', { assetIndex: -1 })).error.code, 'NO_IMAGE');
  assert.deepEqual(await exports.shareLook('body', { bodyPhotoConsent: true }), { ok: true, data: 'downloaded' });
  assert.equal(calls[1].intent, 'share');
});
test('producer-consumer port serializes the public contract and handles expired sessions',async()=>{
  const calls=[];
  const api=createRemoteDomainD({url:'https://example.supabase.co',publishableKey:'public',session:{userId:'alice',accessToken:'test-session'},fetcher:async(url,init)=>{
    calls.push({url,init});return new Response(JSON.stringify({ok:true,data:{...request,id:'look-1',userId:'alice',assets:[{bucket:'look-images',path:'alice/look.png'}]}}),{status:200});
  }});
  assert.equal((await api.saveLook(request)).id,'look-1');assert.equal(JSON.parse(calls[0].init.body).action,'save');assert.equal(calls[0].init.headers.Authorization,'Bearer test-session');
  const expired=createRemoteDomainD({url:'https://example.supabase.co',publishableKey:'public',session:{userId:'alice',accessToken:'expired'},fetcher:async()=>new Response(JSON.stringify({ok:false,error:{code:'AUTH_REQUIRED',message:'Sesión caducada',retryable:false}}),{status:401})});
  assert.equal((await result(()=>expired.listLooks())).error.code,'AUTH_REQUIRED');
});
test('gateway JWT rejection remains AUTH_REQUIRED without an Edge error envelope', async () => {
  for (const body of [JSON.stringify({ code: 401, message: 'Invalid JWT' }), 'Unauthorized']) {
    const api = createRemoteDomainD({ url: 'https://example.supabase.co', publishableKey: 'public', session: { userId: 'alice', accessToken: 'invalid' }, fetcher: async () => new Response(body, { status: 401 }) });
    const response = await publishLookbookPort(api).listLooks();
    assert.equal(response.error.code, 'AUTH_REQUIRED');
    assert.equal(response.error.retryable, false);
  }
});
