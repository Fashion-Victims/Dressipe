// Real browser + live-mode app, with intercepted Auth/Data API (no external account or credits).
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from '@playwright/test';
import { CONSENT_VERSION } from '../src/contracts/account/profile.ts';

const root = resolve(process.argv[process.argv.indexOf('--export-dir') + 1] || '');
assert.ok(process.argv.includes('--export-dir'), 'Pass the live-mode Expo export directory');
const types = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpeg': 'image/jpeg',
  '.ttf': 'font/ttf',
};
const server = createServer(async (req, res) => {
  try {
    let file = resolve(
      root,
      '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname),
    );
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403).end();
      return;
    }
    if (!(await stat(file).catch(() => null))?.isFile()) file = resolve(root, 'index.html');
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(500).end();
  }
});
await new Promise((ok, fail) => {
  server.once('error', fail);
  server.listen(0, '127.0.0.1', ok);
});
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
const calls = [],
  pageErrors = [],
  checks = [];
const userId = '00000000-0000-4000-8000-000000000123';
let look;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ locale: 'es-ES', viewport: { width: 430, height: 932 } });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.route('https://session-test.supabase.co/**', async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    const body = request.postDataJSON();
    calls.push({
      path: url.pathname,
      method: request.method(),
      authorization: request.headers().authorization,
      body,
    });
    let response;
    if (url.pathname === '/auth/v1/token')
      response = {
        access_token: 'test-access-token',
        refresh_token: 'test-refresh',
        expires_in: 3600,
        user: { id: userId, email: 'session@dressipe.test' },
      };
    else if (url.pathname === '/auth/v1/logout') response = {};
    else if (url.pathname === '/rest/v1/profiles')
      response = [
        {
          id: userId,
          user_id: userId,
          style_tags: ['casual'],
          favorite_colors: [],
          city: null,
          body_photo_path: null,
          consent: {
            version: CONSENT_VERSION,
            acceptedAt: new Date().toISOString(),
            adultConfirmed: true,
          },
        },
      ];
    else if (url.pathname === '/rest/v1/garments') response = [];
    else if (url.pathname === '/functions/v1/domain-d') {
      if (body.action === 'save') {
        assert.ok(body.input.assets.every((asset) => asset.path.startsWith(userId + '/')));
        look = {
          ...body.input,
          id: 'look-session-test',
          userId,
          createdAt: new Date().toISOString(),
        };
        response = { ok: true, data: look };
      } else if (body.action === 'look') response = { ok: true, data: look };
      else if (body.action === 'list') response = { ok: true, data: look ? [look] : [] };
      else if (body.action === 'asset')
        response = {
          ok: true,
          data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGNcAAAAASUVORK5CYII=',
        };
    }
    assert.notEqual(response, undefined, 'Unexpected API call: ' + url.pathname);
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(response) });
  });
  await page.goto(base + '/welcome');
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill('session@dressipe.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL('**/today');
  checks.push('Sign-in completes through the real root session provider');
  await Promise.all([
    page.waitForResponse((response) => response.url().includes('/rest/v1/garments')),
    page.getByRole('tab', { name: /Armario/ }).click(),
  ]);
  assert.ok(
    calls.some(
      (call) =>
        call.path === '/rest/v1/garments' && call.authorization === 'Bearer test-access-token',
    ),
  );
  checks.push('B receives A session during in-app navigation');
  const request = {
    garmentIds: ['garment-1'],
    imagePaths: [userId + '/tryon.png'],
    assets: [{ bucket: 'tryon-images', path: userId + '/tryon.png' }],
    suggestedName: 'Prueba de sesión',
  };
  await page.goto(base + '/lookbook/save?request=' + encodeURIComponent(JSON.stringify(request)));
  await page.getByRole('button', { name: 'Guardar en mi lookbook', exact: true }).click();
  await page.waitForURL('**/lookbook/look-session-test');
  assert.ok(
    calls.some(
      (call) => call.body?.action === 'save' && call.authorization === 'Bearer test-access-token',
    ),
  );
  checks.push('Restored session saves A try-on image through D');
  await page.goto(base + '/profile');
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await page.waitForURL('**/welcome');
  const before = calls.length;
  await page.goto(base + '/lookbook/save?request=' + encodeURIComponent(JSON.stringify(request)));
  await page.getByRole('button', { name: 'Guardar en mi lookbook', exact: true }).click();
  await page.getByText('Inicia sesión para abrir tu lookbook.', { exact: true }).waitFor();
  assert.equal(
    calls.slice(before).filter((call) => call.path === '/functions/v1/domain-d').length,
    0,
  );
  checks.push('Logout clears D before a protected action can be sent');
  assert.deepEqual(pageErrors, []);
  await mkdir('integration-evidence', { recursive: true });
  await writeFile(
    'integration-evidence/live-session-web.json',
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        mode: 'live app with intercepted API',
        checks,
        pageErrors,
      },
      null,
      2,
    ) + '\n',
  );
  console.log('PASS live session browser checks: ' + checks.length);
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
}
