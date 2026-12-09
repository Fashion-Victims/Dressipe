import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
const path=process.argv[2];if(!path)throw Error('Usage: node scripts/release/check-media.mjs path/to/manifest.json [--final]');
const manifest=JSON.parse(readFileSync(path,'utf8'));const final=process.argv.includes('--final');const seen=new Set();
if(!Array.isArray(manifest.media)||!manifest.media.length)throw Error('Empty media manifest');
for(const m of manifest.media){
  if(!['A','B','C','D'].includes(m.domain)||!Number.isInteger(m.screenId)||m.screenId<1||m.screenId>16)throw Error('Invalid domain/screen');
  if(!['fixture','real'].includes(m.mode)||m.contractVersion!=='v1.1')throw Error('Missing fixture/real label or contract version');
  if(!m.file||m.file.includes('..')||!existsSync(resolve(dirname(path),m.file)))throw Error('Missing media file: '+m.file);
  if(!m.captionEn||!m.provenance)throw Error('Missing English caption or provenance');
  if(final&&(m.mode!=='real'||m.approved!==true))throw Error('Final release requires approved real media');
  const key=m.domain+':'+m.screenId+':'+m.file;if(seen.has(key))throw Error('Duplicate media');seen.add(key);
}
console.log('Media manifest valid:',manifest.media.length,'items; mode:',final?'final':'preparation');
