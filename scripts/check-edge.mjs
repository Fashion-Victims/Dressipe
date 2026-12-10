import { mkdtempSync, cpSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

// Match the deployed graph without pulling the mobile app's npm packages into Deno.
const root = mkdtempSync(join(tmpdir(), 'dressipe-edge-'));
try {
  for (const path of ['supabase/functions', 'src/contracts/lookbook', 'src/features/inspiration/matching.ts', 'tests/domain-d/runtime/edge.test.ts']) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    cpSync(path, join(root, path), { recursive: true });
  }
  for (const name of ['domain-d', 'analyze-pin']) {
    const check = spawnSync(process.env.DRESSIPE_DENO_BIN ?? 'deno', ['check', '--config', `supabase/functions/${name}/deno.json`, `supabase/functions/${name}/index.ts`], { cwd: root, stdio: 'inherit' });
    if (check.error) throw check.error;
    if (check.status !== 0) { process.exitCode = check.status ?? 1; break; }
  }
  if (!process.exitCode) {
    const runtime = spawnSync(process.env.DRESSIPE_DENO_BIN ?? 'deno', ['test', '--config', 'supabase/functions/domain-d/deno.json', 'tests/domain-d/runtime/edge.test.ts'], { cwd: root, stdio: 'inherit' });
    if (runtime.error) throw runtime.error;
    if (runtime.status !== 0) process.exitCode = runtime.status ?? 1;
  }
} finally { rmSync(root, { recursive: true, force: true }); }
