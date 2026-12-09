import { mkdtempSync, cpSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

// Match the deployed graph without pulling the mobile app's npm packages into Deno.
const root = mkdtempSync(join(tmpdir(), 'dressipe-edge-'));
try {
  for (const path of ['supabase/functions', 'src/contracts/lookbook/index.ts', 'src/features/inspiration/matching.ts']) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    cpSync(path, join(root, path), { recursive: true });
  }
  const check = spawnSync(process.env.DRESSIPE_DENO_BIN ?? 'deno', ['check', '--config', 'supabase/functions/deno.json', 'supabase/functions/domain-d/index.ts'], { cwd: root, stdio: 'inherit' });
  if (check.error) throw check.error;
  process.exitCode = check.status ?? 1;
} finally { rmSync(root, { recursive: true, force: true }); }
