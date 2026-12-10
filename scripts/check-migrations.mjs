import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');
const json = (path) => JSON.parse(read(path));
const manifest = json('contracts/manifest.json');
const migrationsDir = join(root, 'supabase/migrations');

assert.ok(existsSync(migrationsDir), 'Falta supabase/migrations');

const files = readdirSync(migrationsDir)
  .filter((file) => file.endsWith('.sql'))
  .sort();
assert.ok(files.length > 0, 'No hay migraciones');

const pattern = /^(\d{14})_(shared|[abcd])_([a-z0-9]+(?:_[a-z0-9]+)*)\.sql$/;
const timestamps = new Set();

for (const file of files) {
  const match = pattern.exec(file);
  assert.ok(
    match,
    `${file}: nombre inválido. Usa <YYYYMMDDHHMMSS>_<shared|a|b|c|d>_<slug>.sql`,
  );
  const [, timestamp, , slug] = match;
  assert.ok(!timestamps.has(timestamp), `${file}: timestamp duplicado`);
  timestamps.add(timestamp);
  assert.ok(slug.length >= 3, `${file}: slug demasiado corto`);
  const sql = readFileSync(join(migrationsDir, file), 'utf8').trim();
  assert.ok(sql.length > 0, `${file}: migración vacía`);
  assert.ok(/;\s*$/.test(sql) || /--[^\n]*$/.test(sql), `${file}: no termina en SQL válido`);
}

const ordered = [...timestamps].sort();
assert.deepEqual(ordered, [...timestamps], 'Los timestamps deben ser crecientes y únicos');

const allSql = files.map((file) => readFileSync(join(migrationsDir, file), 'utf8')).join('\n');
const cSql = files
  .filter((file) => /^\d{14}_c_/.test(file))
  .map((file) => readFileSync(join(migrationsDir, file), 'utf8'))
  .join('\n');

for (const bucket of Object.values(manifest.assetBuckets).flat()) {
  assert.ok(allSql.includes(`'${bucket}'`), `Bucket sin definir: ${bucket}`);
}
for (const table of manifest.ownership.C) {
  assert.ok(cSql.includes(`public.${table}`), `Tabla C ausente: ${table}`);
  assert.match(
    cSql,
    new RegExp(`alter\\s+table\\s+public\\.${table}\\s+enable\\s+row\\s+level\\s+security`, 'i'),
    `Tabla C sin RLS: ${table}`,
  );
}

const demoReadonly = files
  .filter((file) => file.includes('_c_demo_readonly'))
  .map((file) => readFileSync(join(migrationsDir, file), 'utf8'))
  .join('\n');
assert.ok(demoReadonly.length > 0, 'Falta la migración de solo lectura del demo para C');
assert.match(demoReadonly, /create policy demo_anon_select/i, 'Falta lectura anónima del demo');
assert.match(demoReadonly, /as restrictive/i, 'La cuenta demo debe tener políticas restrictivas');
assert.match(demoReadonly, /public\.is_demo_user/, 'Las políticas demo deben usar is_demo_user');
assert.match(demoReadonly, /DEMO_READ_ONLY/, 'El RPC de C debe rechazar a la cuenta demo');

const storageDemo = files
  .filter((file) => file.includes('_shared_demo_storage'))
  .map((file) => readFileSync(join(migrationsDir, file), 'utf8'))
  .join('\n');
assert.ok(storageDemo.length > 0, 'Falta la política base de storage para el demo');
assert.match(storageDemo, /dressipe_demo_assets_select/, 'Falta lectura anónima del demo en storage');
assert.match(storageDemo, /public\.is_demo_path/, 'La lectura demo debe usar is_demo_path');
assert.match(storageDemo, /as restrictive/i, 'La cuenta demo no debe escribir en storage');

assert.ok(existsSync(join(root, 'supabase/seed.sql')), 'Falta supabase/seed.sql');
const seed = read('supabase/seed.sql');
assert.ok(seed.includes('demo@dressipe.local'), 'El seed no crea la cuenta demo');
assert.ok(seed.includes('dressipe-demo'), 'El seed no documenta la contraseña local');
const demoId = '00000000-0000-4000-8000-000000000001';
assert.ok(seed.includes(demoId), 'UUID demo inconsistente en el seed');
assert.ok(
  read('supabase/migrations/20261210130000_shared_demo_helpers.sql').includes(demoId),
  'demo_user_id() no coincide con el seed',
);

const config = read('supabase/config.jsonc');
assert.match(config, /"project_id"\s*:\s*"dressipe"/, 'config.jsonc debe usar el proyecto dressipe');
assert.match(config, /"auto_expose_new_tables"\s*:\s*false/, 'Los grants deben ser explícitos');
assert.match(config, /"sql_paths"\s*:\s*\[[^\]]*seed\.sql/, 'config.jsonc debe cargar el seed');

const pkg = json('package.json');
for (const script of ['db:start', 'db:reset', 'test:rls', 'db:lint', 'check:migrations']) {
  assert.ok(pkg.scripts[script], `Falta el script npm run ${script}`);
}

console.log(`Supabase migrations valid: ${files.length} files`);
for (const file of files) console.log('  ' + file);
