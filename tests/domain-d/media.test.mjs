import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

test('media gallery preserves fixture labels and rejects them as final submission evidence', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dressipe-media-'));
  try {
    copyFileSync('assets/domain-d/top.png', join(dir, 'top.png'));
    const path = join(dir, 'manifest.json');
    const item = { domain: 'D', screenId: 13, file: 'top.png', mode: 'fixture', contractVersion: 'v1.1', captionEn: '<Test image>', provenance: 'Original fixture', approved: false };
    writeFileSync(path, JSON.stringify({ media: [item] }));
    const gallery = join(dir, 'gallery.html');
    assert.equal(spawnSync(process.execPath, ['scripts/release/compose-media.mjs', path, gallery]).status, 0);
    assert.match(readFileSync(gallery, 'utf8'), /&lt;Test image>/);
    assert.equal(spawnSync(process.execPath, ['scripts/release/check-media.mjs', path, '--final']).status, 1);
    writeFileSync(path, JSON.stringify({ media: [{ ...item, file: join(dir, 'top.png') }] }));
    assert.equal(spawnSync(process.execPath, ['scripts/release/check-media.mjs', path]).status, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
