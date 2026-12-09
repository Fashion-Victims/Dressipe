import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002';
const db=await PGlite.create();
await db.exec(readFileSync(new URL('./bootstrap.sql',import.meta.url),'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261209160000_d_inspiration_lookbook.sql',import.meta.url),'utf8'));
async function asUser(user,fn) {
  return db.transaction(async(tx)=>{await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[user]);return fn(tx);});
}
const save=(tx,{name='Mi look',key='save-1',ids=['a-top'],assets=[{bucket:'look-images',path:a+'/look.png'}]}={})=>tx.query('select * from public.d_save_look($1,$2,$3,$4,null)',[name,ids,JSON.stringify(assets),key]);
test('real PostgreSQL migration has private buckets and authenticated row isolation',async()=>{
  const buckets=await db.query('select * from storage.buckets');assert.equal(buckets.rows.length,2);assert.ok(buckets.rows.every(x=>x.public===false));
  await asUser(a,tx=>tx.query('insert into public.inspirations(user_id,asset,pieces) values($1,$2,$3)',[a,JSON.stringify({bucket:'inspiration-images',path:a+'/pin.png'}),'[{"category":"top","colors":["blanco"],"description":"Camiseta"}]']));
  assert.equal((await asUser(a,tx=>tx.query('select * from public.inspirations'))).rows.length,1);
  assert.equal((await asUser(b,tx=>tx.query('select * from public.inspirations'))).rows.length,0);
  await assert.rejects(asUser(b,tx=>tx.query('insert into public.inspirations(user_id,asset,pieces) values($1,$2,$3)',[a,JSON.stringify({bucket:'inspiration-images',path:a+'/bad.png'}),'[{}]'])),/row-level security/);
});
test('database save is idempotent and rejects a conflicting retry',async()=>{
  const first=(await asUser(a,tx=>save(tx))).rows[0];const retry=(await asUser(a,tx=>save(tx))).rows[0];assert.equal(first.id,retry.id);
  await assert.rejects(asUser(a,tx=>save(tx,{name:'Different'})),/IDEMPOTENCY_CONFLICT/);
  assert.equal((await asUser(a,tx=>tx.query('select * from public.looks'))).rows.length,1);
});
test('database disallows foreign/archived pieces, foreign assets and direct insert bypass',async()=>{
  assert.equal((await asUser(b,tx=>tx.query('select * from public.looks'))).rows.length,0);
  await assert.rejects(asUser(a,tx=>save(tx,{key:'foreign',ids:['b-top']})),/INVALID_GARMENTS/);
  await assert.rejects(asUser(a,tx=>save(tx,{key:'archived',ids:['archived']})),/INVALID_GARMENTS/);
  await assert.rejects(asUser(a,tx=>save(tx,{key:'asset',assets:[{bucket:'look-images',path:b+'/private.png'}]})),/FORBIDDEN_ASSET/);
  await assert.rejects(asUser(a,tx=>tx.query("insert into public.looks(user_id,name,garment_ids,idempotency_key) values($1,'bypass',array['b-top'],'bypass')",[a])),/permission denied/);
});
test('storage policy keeps each users files private',async()=>{
  await asUser(a,tx=>tx.query('insert into storage.objects(bucket_id,name) values($1,$2)',['look-images',a+'/one.png']));
  assert.equal((await asUser(b,tx=>tx.query('select * from storage.objects'))).rows.length,0);
  await assert.rejects(asUser(b,tx=>tx.query('insert into storage.objects(bucket_id,name) values($1,$2)',['look-images',a+'/two.png'])),/row-level security/);
  assert.equal((await asUser(b,tx=>tx.query('delete from storage.objects returning *'))).rows.length,0);
});
test('deleting Auth identity cascades domain records (storage cleanup remains an explicit A operation)',async()=>{
  await db.query('delete from auth.users where id=$1',[a]);
  assert.equal((await db.query('select * from public.looks')).rows.length,0);
  assert.equal((await db.query('select * from public.inspirations')).rows.length,0);
});
test.after(()=>db.close());
