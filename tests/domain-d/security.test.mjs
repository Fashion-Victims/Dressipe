import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { fetchPublicResource, publicAddress, parsePublicUrl, ogImage, imageType, importImage, pinnedRequest } from '../../supabase/functions/_shared/d-safe-url.mjs';
import { createAIProvider } from '../../supabase/functions/_shared/d-ai.mjs';
import { createDomainHandler } from '../../supabase/functions/_shared/d-handler.mjs';
const png=readFileSync(new URL('../../assets/domain-d/top.png',import.meta.url));

test('SSRF rejects localhost, private, mapped, metadata, reserved and link-local ranges',()=>{
  for(const ip of ['127.0.0.1','10.2.3.4','192.168.1.1','172.16.0.1','169.254.169.254','100.64.0.1','0.0.0.0','::1','::ffff:127.0.0.1','fc00::1','fe80::1','192.0.2.1'])assert.equal(publicAddress(ip),false,ip);
  for(const url of ['http://example.com','https://user:pass@example.com','https://example.com:8443','https://localhost','https://2130706433','https://127.1','https://[::1]'])assert.throws(()=>parsePublicUrl(url),url);
  assert.equal(publicAddress('8.8.8.8'),true);
});
test('network destination is pinned to checked DNS and every redirect is checked anew',async()=>{
  let calls=0;
  const response=await fetchPublicResource('https://example.com/a',{resolve:async()=>[{address:'8.8.8.8',family:4}],transport:async(url,address)=>{
    calls++;assert.equal(address.address,'8.8.8.8');assert.equal(url.hostname,'example.com');
    return {status:200,headers:{'content-type':'image/png'},bytes:png};
  }});
  assert.equal(response.bytes,png);assert.equal(calls,1);
  await assert.rejects(fetchPublicResource('https://example.com',{resolve:async()=>[{address:'8.8.8.8',family:4},{address:'10.0.0.1',family:4}],transport:async()=>{throw Error('must not fetch');}}),/UNSAFE_ADDRESS/);
  await assert.rejects(fetchPublicResource('https://example.com',{resolve:async()=>[{address:'8.8.8.8',family:4}],transport:async()=>({status:302,headers:{location:'https://169.254.169.254/latest'},bytes:Buffer.alloc(0)})}),/UNSAFE_URL/);
});
test('redirect loops are bounded and HTML extraction handles either attribute order',async()=>{
  await assert.rejects(fetchPublicResource('https://example.com',{resolve:async()=>[{address:'8.8.8.8',family:4}],transport:async()=>({status:302,headers:{location:'/loop'},bytes:Buffer.alloc(0)})}),/TOO_MANY_REDIRECTS/);
  assert.equal(ogImage("<meta content='/img?a=1&amp;b=2' property='og:image'>",'https://example.com'),'https://example.com/img?a=1&b=2');
  assert.throws(()=>ogImage('<p>No photo</p>','https://example.com'),/NO_IMAGE/);
});
test('HTTPS connects to the checked IP while retaining certificate validation, SNI and Host', async () => {
  for (const address of [{ address: '8.8.8.8', family: 4 }, { address: '2606:4700:4700::1111', family: 6 }]) {
    const url = new URL('https://images.example.com/photo.png?size=small');
    const downloaded = await pinnedRequest(url, address, 4194304, (target, options, callback) => {
      assert.equal(target.href, url.href);
      assert.equal(options.hostname, address.address);
      assert.equal(options.servername, url.hostname);
      assert.equal(options.headers.Host, url.host);
      assert.equal(options.rejectUnauthorized, true);
      assert.equal(options.agent, false);
      assert.equal(options.lookup, undefined); // Not implemented in hosted Edge.
      const request = new EventEmitter();
      request.end = () => {
        const response = Object.assign(new EventEmitter(), { statusCode: 200, headers: { 'content-type': 'image/png' } });
        callback(response); response.emit('data', png); response.emit('end');
      };
      return request;
    });
    assert.deepEqual(downloaded.bytes, png);
  }
});
test('image import checks bytes and MIME, not a filename',async()=>{
  assert.equal(imageType(png),'image/png');assert.throws(()=>imageType(Buffer.from('<html>bad</html>')));
  const image=await importImage('https://example.com',async(url)=>url==='https://example.com'?{url,headers:{'content-type':'text/html'},bytes:Buffer.from('<meta property="og:image" content="/photo">')}:{url,headers:{'content-type':'image/png'},bytes:png});
  assert.equal(image.mimeType,'image/png');
  await assert.rejects(importImage('https://example.com',async()=>({url:'https://example.com',headers:{'content-type':'image/png'},bytes:Buffer.from('bad')})),/INVALID_IMAGE/);
});
test('AI adapter sends image content to a server-configured provider and validates IDs',async()=>{
  let payload;const ai=createAIProvider({apiKey:'server-test-key',model:'test-model',fetcher:async(_url,init)=>{payload=JSON.parse(init.body);return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({pieces:[{category:'top',colors:['blanco'],description:'Camiseta'}]})}}]}));}});
  assert.equal((await ai.analyze({bytes:png,mimeType:'image/png'}))[0].category,'top');assert.ok(payload.messages[1].content[1].image_url.url.startsWith('data:image/png;base64,'));
  const bad=createAIProvider({apiKey:'key',model:'test',fetcher:async()=>new Response(JSON.stringify({choices:[{message:{content:'{"garmentIds":["foreign"],"explanation":"x"}'}}]}))});
  await assert.rejects(bad.match({id:'i',pieces:[{category:'top'}]},[{id:'own',category:'top'}]),/INVALID_AI_RESPONSE/);
});
test('Edge handler checks real auth before work and does not trust a body userId',async()=>{
  const calls=[];const handler=createDomainHandler({url:'https://project.supabase.co',publishableKey:'public',allowedOrigins:['https://app.example'],fetcher:async(url,init)=>{
    calls.push({url,init});if(url.endsWith('/auth/v1/user'))return new Response('{"id":"alice"}');if(url.includes('/rest/v1/looks'))return new Response('[]');throw Error('unexpected path');
  }});
  const denied=await handler(new Request('https://edge.example',{method:'POST',headers:{origin:'https://evil.example'},body:'{}'}));assert.equal(denied.status,403);assert.equal(calls.length,0);
  const unauth=await handler(new Request('https://edge.example',{method:'POST',body:'{}'}));assert.equal(unauth.status,401);
  const good=await handler(new Request('https://edge.example',{method:'POST',headers:{Authorization:'Bearer test',origin:'https://app.example'},body:JSON.stringify({action:'list',input:{userId:'bob'}})}));
  assert.equal(good.status,200);assert.ok(calls[1].url.includes('user_id=eq.alice'));assert.equal(good.headers.get('Access-Control-Allow-Origin'),'https://app.example');
});
test('Edge rejects signing another user’s image and gives screenshot fallback on unsafe imports',async()=>{
  const handler=createDomainHandler({url:'https://project.supabase.co',publishableKey:'public',fetcher:async()=>new Response('{"id":"alice"}'),imageImporter:async()=>{throw Error('UNSAFE_ADDRESS');}});
  const call=(action,input)=>handler(new Request('https://edge.example',{method:'POST',headers:{Authorization:'Bearer token'},body:JSON.stringify({action,input})}));
  assert.equal((await (await call('asset',{bucket:'look-images',path:'bob/private.png'})).json()).error.code,'FORBIDDEN_ASSET');
  assert.equal((await (await call('analyze',{url:'https://example.com'})).json()).error.code,'IMPORT_FAILED');
});
