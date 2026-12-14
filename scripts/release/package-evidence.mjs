import { readdirSync, readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
function manifests(dir) {
  if(!existsSync(dir))return [];
  return readdirSync(dir,{withFileTypes:true}).flatMap((entry)=>{
    const path=join(dir,entry.name);
    return entry.isDirectory()?manifests(path):entry.name==='manifest.json'?[path]:[];
  });
}
const files=manifests('test-results');
if(files.length<2)throw Error('Missing mobile/desktop demo evidence');
for(const file of files) {
  const dir=dirname(file), parent=dirname(dir), manifest=JSON.parse(readFileSync(file,'utf8'));
  const video=join(parent,'video.webm');
  if(!existsSync(video))throw Error('Missing recorded demo: '+video);
  copyFileSync(video,join(dir,'domain-d.webm'));
  const converted=spawnSync('ffmpeg',['-y','-loglevel','error','-i',video,'-an','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',join(dir,'domain-d.mp4')],{stdio:'inherit'});
  if(converted.error)throw converted.error;
  if(converted.status)process.exit(converted.status);
  manifest.media.push({domain:'D',screenId:13,file:'domain-d.mp4',mode:'fixture',contractVersion:'v1.1',captionEn:'Recorded isolated flow: inspiration, matching, replacing a piece, named look saving and download. Fixture data; no live AI.',provenance:'Automated browser test with original geometric illustrations.',approved:false});
  writeFileSync(file,JSON.stringify(manifest,null,2)+'\n');
  const result=spawnSync(process.execPath,['scripts/release/compose-media.mjs',file,join(dir,'gallery.html')],{stdio:'inherit'});
  if(result.status)process.exit(result.status);
  console.log('Packaged',relative('.',file));
}
