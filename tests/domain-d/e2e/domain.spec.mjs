import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

test('domain D: inspiration, matching, replacing, saving, refresh and web download', async ({ page }, info) => {
  const errors=[];page.on('pageerror', e=>errors.push(e.message));
  const dir=info.outputPath('media');mkdirSync(dir,{recursive:true});const media=[];
  async function capture(screenId, name, captionEn) {
    const file=name+'.png';await page.screenshot({path:join(dir,file),fullPage:true});
    media.push({domain:'D',screenId,file,mode:'fixture',contractVersion:'v1.1',captionEn,provenance:'Original geometric assets; automated browser capture of the isolated demo.',approved:false});
  }
  await page.goto('/inspiration');
  await expect(page.getByRole('heading',{name:'Un look que te gusta. Un armario que ya tienes.'})).toBeVisible();
  await expect(page.getByText('Demo · prendas e inspiración de ejemplo')).toBeVisible();
  await expect(page.getByText('Imagen no disponible')).toHaveCount(0);
  await expect(page.locator('img').first()).toHaveJSProperty('naturalWidth', 640);
  await capture(13,'inspiration','Bring a reference outfit or explore an explicitly labelled fixture.');
  await page.getByRole('button',{name:'Explorar el ejemplo',exact:true}).click();
  await expect(page.getByText('3 de 4 encontradas',{exact:true})).toBeVisible();
  await expect(page.getByText('Aún no está en tu armario',{exact:true})).toBeVisible();
  await expect(page.getByText('Bolso pequeño de tono arena')).toBeVisible();
  await expect(page.getByText('95 % similar',{exact:true}).first()).toBeVisible();
  await page.getByRole('button',{name:/Cambiar camiseta/}).click();
  await expect(page.getByText('Camiseta verde',{exact:true})).toBeVisible();
  await expect(page.getByText('60 % similar',{exact:true})).toBeVisible();
  await capture(14,'your-version','Match owned clothing, replace a piece and identify missing categories without shopping.');
  await page.getByRole('button',{name:'Guardar mi versión',exact:true}).click();
  await page.getByRole('textbox',{name:'Nombre del look'}).fill('Un sábado sin planes');
  await page.getByRole('button',{name:'Guardar en mi lookbook'}).click();
  await expect(page.getByRole('heading',{name:'Un sábado sin planes'})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:'Un sábado sin planes'})).toBeVisible();
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Descargar imagen',exact:true}).click();
  await expect(page.getByText('Imagen descargada.',{exact:true})).toBeVisible();
  const file=await download;expect(file.suggestedFilename()).toMatch(/dressipe-look\.(png|jpg)/);
  // Browsers without file sharing must still export an actual image.
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false }));
  const fallback = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Compartir imagen', exact: true }).click();
  expect((await fallback).suggestedFilename()).toMatch(/dressipe-look\.(png|jpg)/);
  // Cancelling the browser share sheet must not silently download the image.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { throw new DOMException('Cancelled', 'AbortError'); } });
  });
  const unexpectedDownloads = [];
  page.on('download', (value) => unexpectedDownloads.push(value));
  await page.getByRole('button', { name: 'Compartir imagen', exact: true }).click();
  await expect(page.getByText('Has cancelado el envío.', { exact: true })).toBeVisible();
  expect(unexpectedDownloads).toHaveLength(0);
  await page.goto('/lookbook');
  await expect(page.getByRole('button',{name:'Ver Un sábado sin planes'})).toBeVisible();
  await capture(15,'lookbook','Named looks persist after refresh; selected images can be downloaded.');
  writeFileSync(join(dir,'manifest.json'),JSON.stringify({media},null,2));
  expect(errors).toEqual([]);
});
test('empty lookbook, malformed deep link and unavailable analysis have useful states', async ({ page }) => {
  await page.goto('/lookbook');
  await expect(page.getByText('Tu próximo favorito empieza aquí')).toBeVisible();
  await page.goto('/lookbook/save?request=invalid');
  await expect(page.getByRole('alert')).toContainText('Abre Guardar');
  await page.goto('/inspiration');
  await page.getByRole('textbox',{name:'Enlace de inspiración'}).fill('https://example.com/pin');
  await page.getByRole('button',{name:'Crear mi versión'}).click();
  await expect(page.getByRole('alert')).toContainText('La demo usa una inspiración de ejemplo');
});

test('capture fallback accepts an original image without pretending that demo analysis is live', async ({ page }) => {
  await page.goto('/inspiration');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Subir una captura', exact: true }).click();
  await (await chooser).setFiles('assets/domain-d/inspiration.png');
  // Drag the bottom right corner to the middle: the preview must keep the proportions of the crop.
  await expect(page.getByText('Recorta la captura')).toBeVisible();
  // The crop screen slides up: hover waits until the corner stops moving, so its position is final.
  await page.getByTestId('crop-bottomRight').hover();
  const corner = await page.getByTestId('crop-bottomRight').boundingBox();
  const frame = await page.getByTestId('crop-frame').boundingBox();
  const start = { x: corner.x + corner.width / 2, y: corner.y + corner.height / 2 };
  await page.mouse.move(start.x, start.y); await page.mouse.down();
  await page.mouse.move(start.x - 20, start.y, { steps: 4 });
  await page.mouse.move(start.x - frame.width / 2, start.y, { steps: 8 }); await page.mouse.up();
  await page.getByRole('button', { name: 'Usar imagen', exact: true }).click();
  await expect(page.getByText('Captura lista para analizar.', { exact: true })).toBeVisible();
  const preview = page.getByLabel('Vista previa de la captura seleccionada').locator('img');
  const ratio = await preview.evaluate(async (img) => { await img.decode(); return img.naturalWidth / img.naturalHeight; }, undefined, { timeout: 5000 });
  expect(ratio).toBeGreaterThan(0.45 * frame.width / frame.height); expect(ratio).toBeLessThan(0.55 * frame.width / frame.height);
  await page.getByRole('button', { name: 'Crear mi versión', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('El análisis de tus imágenes no está disponible en esta demo');
  await expect(page).toHaveURL(/\/inspiration$/);
});

test('Try first persists the OutfitDraft and navigates with its returned outfit id', async ({ page }) => {
  await page.goto('/inspiration');
  await page.getByRole('button', { name: 'Explorar el ejemplo', exact: true }).click();
  await page.getByRole('button', { name: 'Probar el outfit', exact: true }).click();
  await expect(page).toHaveURL(/\/tryon\/[a-f0-9-]{36}$/);
  const id = new URL(page.url()).pathname.split('/').pop();
  const saved = await page.evaluate((outfitId) => {
    const key = Object.keys(localStorage).find((key) => key.endsWith('dressipe:domain-d:demo-outfit:' + outfitId));
    return key ? JSON.parse(localStorage.getItem(key)) : null;
  }, id);
  expect(saved).toMatchObject({ id });
  expect(saved.garmentIds).toHaveLength(3);
  expect(new Set(saved.garmentIds).size).toBe(3);
});

test('inspiration → demo try-on → saved photo survives reload and downloads as JPEG', async ({ page }) => {
  await page.goto('/inspiration');
  await page.getByRole('button', { name: 'Explorar el ejemplo', exact: true }).click();
  await page.getByRole('button', { name: 'Probar el outfit', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar en el lookbook', exact: true }).click({ timeout: 20000 });
  await page.getByRole('textbox', { name: 'Nombre del look' }).fill('Prueba del domingo');
  await page.getByRole('button', { name: 'Guardar en mi lookbook', exact: true }).click();
  const heading = page.getByRole('heading', { name: 'Prueba del domingo', exact: true });
  await expect(heading).toBeVisible();
  await page.reload();
  await expect(heading).toBeVisible();
  await expect.poll(() => page.locator('img').first().evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar imagen', exact: true }).click();
  expect((await download).suggestedFilename()).toBe('dressipe-look.jpg');
  await expect(page.getByText('Imagen no disponible')).toHaveCount(0);
});

test('outfit detail hands both garment images to the Lookbook', async ({ page }) => {
  await page.goto('/outfits/demo-outfit-001');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nombre del look' }).fill('Conjunto del armario');
  await page.getByRole('button', { name: 'Guardar en mi lookbook', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Conjunto del armario' })).toBeVisible();
  for (const index of [1, 2]) {
    await page.getByRole('button', { name: 'Imagen ' + index, exact: true }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Descargar imagen', exact: true }).click();
    expect((await download).suggestedFilename()).toBe('dressipe-look.png');
    await expect(page.getByText('Imagen no disponible')).toHaveCount(0);
  }
});
