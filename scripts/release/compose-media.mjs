import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
const manifestPath=process.argv[2], output=process.argv[3];
if(!manifestPath||!output)throw Error('Usage: node scripts/release/compose-media.mjs manifest.json output.html');
const check=spawnSync(process.execPath,['scripts/release/check-media.mjs',manifestPath],{stdio:'inherit'});if(check.status)process.exit(check.status);
const {media}=JSON.parse(readFileSync(manifestPath,'utf8'));
const esc=(x)=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const cards=media.map(m=>{
  const bytes=readFileSync(resolve(dirname(manifestPath),m.file));
  const video=/\.(mp4|webm)$/i.test(m.file);const mime=video?(m.file.endsWith('.webm')?'video/webm':'video/mp4'):'image/png';
  return '<figure><'+(video?'video controls':'img alt="'+esc(m.captionEn)+'"')+' src="data:'+mime+';base64,'+bytes.toString('base64')+'"></'+(video?'video':'img')+'><figcaption><strong>'+esc(m.domain+' · '+m.screenId+' · '+m.mode)+'</strong><p>'+esc(m.captionEn)+'</p></figcaption></figure>';
}).join('');
writeFileSync(output,'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Dressipe · demo evidence</title><style>body{background:#f5f8f3;color:#123d3d;font:16px system-ui;margin:30px}main{display:flex;flex-wrap:wrap;gap:24px}figure{background:white;border:1px solid #d8e6df;border-radius:20px;padding:20px;margin:0;width:300px}img,video{width:100%;border-radius:12px}figcaption{padding-top:12px}</style><h1>Dressipe · demo evidence</h1><p>Fixture media demonstrates the isolated domain. It is not evidence of live AI or cross-domain integration.</p><main>'+cards+'</main></html>');
console.log('Written',output);
