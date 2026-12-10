import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = new URL('../../supabase/migrations/', import.meta.url);
const read = (name) => readFileSync(new URL(name, dir), 'utf8');
const files = [
  '20261210120000_a_profiles.sql',
  '20261210121000_b_garments.sql',
  '20261210122000_a_b_storage.sql',
  '20261210123000_c_outfits_history.sql',
  '20261210124000_d_inspiration_lookbook.sql',
];

test('all domain migrations and buckets are present', () => {
  for (const file of files) {
    assert.ok(existsSync(new URL(file, dir)), file + ' is missing');
  }
  const storage = read(files[2]) + read(files[4]);
  for (const bucket of [
    'garment-images',
    'body-photos',
    'tryon-images',
    'inspiration-images',
    'look-images',
  ]) {
    assert.match(storage, new RegExp("'" + bucket + "'"));
  }
});

test('A profiles are own-row only and created automatically on sign-up', () => {
  const sql = read(files[0]);
  assert.match(sql, /create table if not exists public\.profiles/);
  assert.match(sql, /alter table public\.profiles enable row level security/);
  assert.match(sql, /profiles_select_own/);
  assert.match(sql, /auth\.uid\(\) = user_id/);
  assert.match(sql, /create trigger on_auth_user_created/);
  assert.match(sql, /references auth\.users\(id\) on delete cascade/);
});

test('B garments match the adapter columns and RLS', () => {
  const sql = read(files[1]);
  assert.match(sql, /create table if not exists public\.garments/);
  for (const column of [
    'image_path',
    'category',
    'colors',
    'seasons',
    'style_tags',
    'tryonable',
    'status',
    'archived',
  ]) {
    assert.match(sql, new RegExp('\\b' + column + '\\b'));
  }
  assert.match(sql, /garments_select_own/);
  assert.match(sql, /garments_update_own/);
  assert.match(sql, /references auth\.users\(id\) on delete cascade/);
});

test('storage policies scope every bucket to the user folder', () => {
  const sql = read(files[2]) + read(files[4]);
  for (const bucket of [
    'garment-images',
    'body-photos',
    'tryon-images',
    'inspiration-images',
    'look-images',
  ]) {
    assert.match(
      sql,
      new RegExp(
        "bucket_id = '" + bucket + "'|bucket_id in \\('inspiration-images', 'look-images'\\)",
      ),
    );
  }
  assert.match(sql, /storage\.foldername\(name\)\)\[1\] = auth\.uid\(\)::text/);
  assert.match(sql, /file_size_limit/);
});

test('C keeps immutable wear history and a transactional RPC', () => {
  const sql = read(files[3]);
  for (const table of ['outfits', 'outfit_items', 'wear_events', 'wear_event_items']) {
    assert.match(sql, new RegExp('create table if not exists public\\.' + table));
  }
  assert.match(sql, /unique \(user_id, idempotency_key\)/);
  assert.match(sql, /create or replace function public\.c_mark_outfit_worn/);
  assert.match(sql, /security definer/);
  assert.match(sql, /set search_path = public/);
  assert.match(sql, /not g\.archived/);
  assert.match(sql, /worn_count = worn_count \+ 1/);
  assert.doesNotMatch(sql, /create policy [^;]*wear_events[^;]*for insert/i);
});

test('D saves looks idempotently and validates owned assets', () => {
  const sql = read(files[4]);
  assert.match(sql, /create table if not exists public\.inspirations/);
  assert.match(sql, /create table if not exists public\.looks/);
  assert.match(sql, /unique \(user_id, idempotency_key\)/);
  assert.match(sql, /create or replace function public\.d_save_look/);
  assert.match(sql, /security definer/);
  assert.match(sql, /set search_path = ''/);
  assert.match(sql, /IDEMPOTENCY_CONFLICT/);
  assert.match(sql, /FORBIDDEN_ASSET/);
});
