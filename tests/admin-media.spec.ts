import { readFileSync } from 'node:fs';
import { test, expect, openAdmin, openForms, openPage, zone, canvas } from './support/fixtures.ts';
import type { APIRequestContext, FrameLocator, Page } from '@playwright/test';

const RACKET = readFileSync('public/raketa.webp');
const image = (name = 'raketa.webp', mimeType = 'image/webp', buffer: Buffer = RACKET) => ({ name, mimeType, buffer });
const items = (page: Page) => page.locator('.cms-media-item');

async function upload(admin: APIRequestContext, name?: string) {
  const res = await admin.post('/api/admin/media', { multipart: { file: image(name) } });
  expect(res.status()).toBe(201);
  return await res.json() as { id: number; url: string };
}
const media = (page: Page, method: string) =>
  page.waitForResponse((r) => r.request().method() === method && r.url().includes('/api/admin/media'));
/** Skutečná velikost obrázku na veřejném webu. */
const naturalSize = (page: Page, selector: string) => page.locator(selector).first().evaluate(async (el) => {
  const img = el as HTMLImageElement;
  await img.decode();
  return [img.naturalWidth, img.naturalHeight];
});

test.describe('A29 Nahrání obrázku', () => {
  test('A29 obrázek přibude v knihovně a je veřejně dostupný', async ({ page, api, db, baseURL, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openAdmin(page, db, baseURL!, 'Knihovna médií');
    await expect(page.getByText('Zatím žádné nahrané obrázky.')).toBeVisible();
    await page.locator('input[type=file]').setInputFiles(image());
    await expect(items(page)).toContainText(['raketa.webp']);
    await items(page).getByTitle('Zkopírovat URL').click();
    const url = await page.evaluate(() => navigator.clipboard.readText());
    expect(url).toMatch(/^\/media\/[0-9a-f-]{36}\.webp$/);
    const res = await api.get(url);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toBe('image/webp');
    expect((await res.body()).equals(RACKET)).toBe(true);
    expect(await db.sql('SELECT filename, content_type, size, uploaded_by FROM media')).toEqual(
      [{ filename: 'raketa.webp', content_type: 'image/webp', size: RACKET.length, uploaded_by: 'spravce@test.invalid' }]);
  });

  for (const [name, file, message] of [
    ['jiný formát', image('animace.gif', 'image/gif'), 'Nepodporovaný formát. Povolené: WebP, PNG, JPEG, SVG.'],
    ['soubor nad 5 MB', image('velky.png', 'image/png', Buffer.alloc(5 * 1024 * 1024 + 1)), 'Soubor je větší než 5 MB.'],
  ] as const) {
    test(`A29 ${name} se odmítne s hláškou`, async ({ page, db, baseURL }) => {
      await openAdmin(page, db, baseURL!, 'Knihovna médií');
      await page.locator('input[type=file]').setInputFiles(file);
      await expect(page.getByText(message)).toBeVisible();
      expect(await db.sql('SELECT * FROM media')).toEqual([]);
    });
  }

  test('A29 server bez souboru vrátí 400, neznámý obrázek 404', async ({ admin, api }) => {
    expect((await admin.post('/api/admin/media', { multipart: { jine: 'x' } })).status()).toBe(400);
    expect((await admin.post('/api/admin/media', { data: { a: 1 } })).status()).toBe(400);
    expect((await api.get('/media/neexistuje.png')).status()).toBe(404);
    expect((await api.get('/media/')).status()).toBe(404);
  });
});

test.describe('A30 Výběr a zmenšení obrázku', () => {
  const modal = (frame: FrameLocator, title: string) =>
    frame.locator('.cms-modal').filter({ has: frame.getByRole('heading', { name: title }) });

  test('A30 karta: návrh šířky 100 bodů, převod na WebP a použití na webu', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!);
    const frame = canvas(page);
    const card = frame.locator('.sk-action-card').first();
    await card.hover();
    await card.getByTitle('Upravit kartu').click();
    await frame.getByRole('button', { name: 'Vybrat obrázek' }).click();
    await modal(frame, 'Vybrat obrázek').getByTitle('raketa.webp').click();
    // Zdroj má 109 × 140 bodů, poměr stran se zachová.
    const resize = modal(frame, 'Upravit velikost');
    await expect(resize.getByLabel('Šířka (px)')).toHaveValue('100');
    await expect(resize.getByLabel('Výška (px)')).toHaveValue('128');
    const uploaded = media(page, 'POST');
    await resize.getByRole('button', { name: 'Použít' }).click();
    const { url } = await (await uploaded).json() as { url: string };
    expect(url).toMatch(/\.webp$/);
    await modal(frame, 'Upravit akční kartu').getByRole('button', { name: 'Uložit' }).click();
    await expect.poll(async () => (await db.zone('home.cards'))[0].data.img).toBe(url);
    await openPage(page, 'home');
    await expect(page.locator('.sk-action-icon img').first()).toHaveAttribute('src', url);
    expect(await naturalSize(page, '.sk-action-icon img')).toEqual([100, 128]);
  });

  test('A30 poměr stran je uzamčený', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!);
    const frame = canvas(page);
    await frame.locator('.skp-home-hero').getByTitle('Změnit obrázek').click();
    await modal(frame, 'Vybrat obrázek').getByTitle('hero.webp').click();
    const width = frame.getByLabel('Šířka (px)');
    const height = frame.getByLabel('Výška (px)');
    await expect(width).toHaveValue(/\d{3,4}/);
    const ratio = Number(await width.inputValue()) / Number(await height.inputValue());
    await width.fill('600');
    expect(Number(await height.inputValue())).toBe(Math.round(600 / ratio));
    await height.fill('100');
    expect(Math.abs(Number(await width.inputValue()) - 100 * ratio)).toBeLessThan(2);
  });

  for (const [name, menu, area, zoneName, web, max] of [
    ['hlavní obrázek', 'Domů', '.skp-home-hero', 'home.hero', '.skp-home-hero img', 1200],
    ['logo', 'Logo a menu', '.sk-logo', 'global.logo', '.sk-logo-img', 96],
  ] as const) {
    test(`A30 ${name}: velký obrázek se zmenší na ${max} bodů`, async ({ page, db, baseURL }) => {
      // Zdroj 2400 × 1200 bodů; SVG, aby nebylo nutné přikládat velký soubor.
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1200"><rect width="2400" height="1200" fill="green"/></svg>';
      await openAdmin(page, db, baseURL!, menu);
      const frame = canvas(page);
      await frame.locator(area).hover();
      await frame.locator(area).getByTitle('Změnit obrázek').click();
      await frame.locator('input[type=file]').setInputFiles(image('velky.svg', 'image/svg+xml', Buffer.from(svg)));
      await expect(frame.getByLabel('Šířka (px)')).toHaveValue(String(max));
      const uploaded = media(page, 'POST');
      await frame.getByRole('button', { name: 'Použít' }).click();
      const { url } = await (await uploaded).json() as { url: string };
      await expect.poll(async () => (await db.zone(zoneName))[0].data.img).toBe(url);
      await openPage(page, 'home');
      expect(await naturalSize(page, web)).toEqual([max, max / 2]);
    });
  }

  test('A30 poškozený soubor ukáže chybu a nic nenahraje', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!);
    const frame = canvas(page);
    await frame.locator('.skp-home-hero').getByTitle('Změnit obrázek').click();
    await frame.locator('input[type=file]').setInputFiles(image('rozbity.png', 'image/png', Buffer.from('tohle není obrázek')));
    await expect(frame.getByText('Obrázek se nepodařilo načíst.')).toBeVisible();
    await expect(frame.getByRole('button', { name: 'Použít' })).toBeDisabled();
    expect(await db.sql('SELECT * FROM media')).toEqual([]);
  });

  test('A30 formulář nabídne obrázek z knihovny', async ({ page, db, admin, baseURL }) => {
    const { url } = await upload(admin, 'moje-foto.webp');
    await openForms(page, db, baseURL!, 'Domů');
    await zone(page, 'Hero').getByRole('button', { name: 'Upravit' }).click();
    await page.getByRole('button', { name: 'Vybrat…' }).click();
    await page.getByTitle('moje-foto.webp').click();
    await expect(page.getByLabel('Obrázek', { exact: true })).toHaveValue(url);
    await page.locator('.cms-modal').getByRole('button', { name: 'Uložit' }).click();
    await expect(page.locator('.cms-modal')).toHaveCount(0);
    expect((await db.zone('home.hero'))[0].data.img).toBe(url);
  });
});

test.describe('A31 Smazání obrázku', () => {
  test('A31 po varování obrázek zmizí a adresa vrací 404', async ({ page, api, admin, db, baseURL }) => {
    const { url } = await upload(admin);
    const other = await upload(admin, 'zustane.webp');
    await openAdmin(page, db, baseURL!, 'Knihovna médií');
    const target = items(page).filter({ hasText: 'raketa.webp' });
    page.once('dialog', (d) => void d.dismiss());
    await target.getByTitle('Smazat').click();
    expect((await api.get(url)).status()).toBe(200);
    let question = '';
    page.once('dialog', (d) => { question = d.message(); void d.accept(); });
    await target.getByTitle('Smazat').click();
    await expect(target).toHaveCount(0);
    expect(question).toContain('Pokud je obrázek použitý na webu, přestane se zobrazovat.');
    expect((await api.get(url)).status()).toBe(404);
    expect((await api.get(other.url)).status()).toBe(200);
  });

  test('A31 neexistující obrázek 404, neplatné číslo 400', async ({ admin }) => {
    expect((await admin.delete('/api/admin/media/999999')).status()).toBe(404);
    expect((await admin.delete('/api/admin/media/abc')).status()).toBe(400);
  });
});
