// Original geometric garment illustrations. No photographs, external assets or personal data.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
const size = 640;
const rgb = (hex) => hex.match(/\w\w/g).map((v) => parseInt(v,16));
function crc32(bytes) { let crc = -1; for (const byte of bytes) { crc ^= byte; for (let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0); } return (crc^-1)>>>0; }
function chunk(type, bytes) { const data=Buffer.concat([Buffer.from(type),bytes]); const n=Buffer.alloc(4);n.writeUInt32BE(bytes.length);const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(data));return Buffer.concat([n,data,crc]); }
function draw(name, shapes) {
  const pixels=Buffer.alloc(size*size*3); const bg=rgb('edf2ea');for(let i=0;i<pixels.length;i+=3)for(let c=0;c<3;c++)pixels[i+c]=bg[c];
  for(const [color,points] of shapes) {
    const fill=rgb(color);
    for(let y=0;y<size;y++) {
      const xs=[];
      for(let i=0,j=points.length-1;i<points.length;j=i++) { const [x1,y1]=points[j], [x2,y2]=points[i]; if((y1>y)!==(y2>y))xs.push(x1+(y-y1)*(x2-x1)/(y2-y1)); }
      xs.sort((a,b)=>a-b);
      for(let i=0;i<xs.length;i+=2)for(let x=Math.max(0,Math.ceil(xs[i]));x<Math.min(size,xs[i+1]);x++)for(let c=0;c<3;c++)pixels[(y*size+x)*3+c]=fill[c];
    }
  }
  const rows=[];for(let y=0;y<size;y++)rows.push(Buffer.from([0]),pixels.subarray(y*size*3,(y+1)*size*3));
  const header=Buffer.alloc(13);header.writeUInt32BE(size,0);header.writeUInt32BE(size,4);header[8]=8;header[9]=2;
  writeFileSync('assets/domain-d/'+name+'.png',Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(Buffer.concat(rows))),chunk('IEND',Buffer.alloc(0))]));
}
const top=(color='fffdf6')=>[[color,[[220,110],[270,90],[290,120],[350,120],[370,90],[420,110],[520,220],[450,275],[420,240],[420,525],[220,525],[220,240],[190,275],[120,220]]],['ced9d1',[[290,120],[350,120],[340,145],[300,145]]]];
const bottom=[['7188a6',[[190,90],[450,90],[470,545],[345,545],[320,270],[295,545],[170,545]]],['536b8a',[[190,100],[450,100],[450,125],[190,125]]],['536b8a',[[310,130],[330,130],[330,265],[310,265]]]];
const shoes=[['fffdf6',[[110,260],[240,260],[290,335],[405,370],[510,370],[535,435],[110,435]]],['c4d2ca',[[110,420],[535,420],[530,450],[110,450]]],['8b9b91',[[230,290],[290,315],[284,332],[224,307]]],['8b9b91',[[258,323],[324,344],[318,360],[252,340]]]];
mkdirSync('assets/domain-d',{recursive:true});draw('top',top());draw('alternate',top('95b9a2'));draw('bottom',bottom);draw('shoes',shoes);
const transform=(shapes,scale,dx,dy)=>shapes.map(([c,pts])=>[c,pts.map(([x,y])=>[x*scale+dx,y*scale+dy])]);
draw('inspiration',[...transform(top(),0.55,-15,0),...transform(bottom,0.65,290,5),...transform(shoes,0.5,20,330)]);
console.log('Generated 5 original fixture illustrations.');
