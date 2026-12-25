import { test, expect, openPage } from './support/fixtures.ts';

const PAGES = [
  { menu: 'O nás', heading: 'O nás' },
  { menu: 'Tenis', heading: 'Tenis' },
  { menu: 'Posilovna', heading: 'Posilovna' },
  { menu: 'Kontakt', heading: 'Kontakt' },
];

test.describe('A01 Zobrazení webu a přechod mezi stránkami', () => {
  test('A01 bez parametru se otevře úvod', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Sokol Kramolna' })).toBeVisible();
    await expect(page.locator('.sk-action-card')).toHaveCount(2);
    await expect(page.locator('.sk-info-col')).toHaveCount(4);
  });

  for (const { menu, heading } of PAGES) {
    test(`A01 menu otevře a zvýrazní stránku ${menu}`, async ({ page }) => {
      await page.goto('/');
      await page.locator('.sk-nav').getByText(menu, { exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await expect(page.locator('.sk-nav .is-active')).toHaveText([menu]);
    });
  }

  for (const name of ['Tenis', 'Posilovna']) {
    test(`A01 karta ${name} na úvodu otevře stránku`, async ({ page }) => {
      await page.goto('/');
      await page.locator('.sk-action-card').filter({ hasText: name }).click();
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    });
  }

  test('A01 logo vrátí na úvod', async ({ page }) => {
    await openPage(page, 'kontakt');
    await page.locator('.sk-logo-text').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Sokol Kramolna' })).toBeVisible();
  });

  test('A01 web si pamatuje naposledy otevřenou stránku a záložku', async ({ page }) => {
    await page.goto('/');
    await page.locator('.sk-nav').getByText('Tenis').click();
    await page.locator('.sk-subnav').getByText('Ceník').click();
    await page.reload();
    await expect(page.locator('.sk-subnav .is-active')).toHaveText('Ceník');
    await expect(page.locator('.sk-pricelist')).toContainText('Hodinový pronájem kurtu');
  });

  test('A01 záložky Přehled, Ceník a Rezervace ukazují svůj obsah', async ({ page }) => {
    await openPage(page, 'gym');
    await expect(page.locator('.sk-subnav a')).toHaveText(['Přehled', 'Ceník', 'Rezervace vstupu']);
    await expect(page.getByRole('heading', { name: 'Pravidla rezervace' })).toBeVisible();
    await page.locator('.sk-subnav').getByText('Ceník').click();
    await expect(page.locator('.sk-pricelist')).toContainText('Jednorázový vstup');
    await page.getByRole('button', { name: 'Rezervovat vstup' }).click();
    await expect(page.locator('.sk-cal-grid')).toBeVisible();
  });

  test('A01 Kontakt ukazuje kontakty, zvýrazněný dnešní řádek a mapu', async ({ page }) => {
    await openPage(page, 'kontakt');
    await expect(page.locator('.skp-contact-cards')).toContainText('776 026 304');
    await expect(page.locator('.skp-contact-cards')).toContainText('kramolna@sokol.eu');
    await expect(page.locator('.sk-opening .today')).toHaveText(['Pondělí – Pátek (Středa)8:00 – 21:00', 'Pondělí – Pátek (Středa)6:00 – 22:00']);
    await expect(page.locator('.skp-map iframe')).toHaveAttribute('src', /^https:\/\/mapy\.com\//);
  });

  test('A01 neznámá adresa otevře web s odpovědí 200', async ({ page }) => {
    const res = await page.goto('/tenis');
    expect(res!.status()).toBe(200);
    await expect(page.locator('.sk-header')).toBeVisible();
  });

  test('A01 při chybě serveru se použije výchozí obsah', async ({ page, db }) => {
    await db.sql("UPDATE content_objects SET data = json_set(data, '$.title', 'Z databáze') WHERE zone = 'home.hero'");
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Z databáze' })).toBeVisible();
    await page.route('**/api/content', (r) => r.fulfill({ status: 500, body: '' }));
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Sokol Kramolna' })).toBeVisible();
  });

  test('A01 když server neodpovídá, po 3 sekundách se použije výchozí obsah', async ({ page }) => {
    await page.route('**/api/content', () => { /* odpověď nikdy nepřijde */ });
    await page.goto('/', { waitUntil: 'commit' });
    await page.waitForTimeout(1500);
    await expect(page.locator('.sk-header')).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: 'Sokol Kramolna' })).toBeVisible();
  });
});

test.describe('A02 Mobilní menu', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('A02 výběr stránky menu zavře a stránku změní', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.sk-nav')).toBeHidden();
    await page.getByLabel('Otevřít menu').click();
    await expect(page.locator('.sk-mob-nav a')).toHaveText(['O nás', 'Tenis', 'Posilovna', 'Kontakt']);
    await page.locator('.sk-mob-nav').getByText('Kontakt').click();
    await expect(page.locator('.sk-mob-nav')).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: 'Kontakt' })).toBeVisible();
  });

  test('A02 menu zavře křížek i kliknutí mimo, stránka se nezmění', async ({ page }) => {
    await openPage(page, 'onas');
    await page.getByLabel('Otevřít menu').click();
    await page.getByLabel('Zavřít menu').click();
    await expect(page.locator('.sk-mob-nav')).toBeHidden();
    await page.getByLabel('Otevřít menu').click();
    await page.locator('.sk-mob-overlay').click({ position: { x: 195, y: 700 } });
    await expect(page.locator('.sk-mob-nav')).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: 'O nás' })).toBeVisible();
  });
});

test.describe('A09 Odkazy v patičce', () => {
  test('A09 patička ukazuje oba odkazy a letošní rok', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.sk-footer a')).toHaveText(['Ochrana osobních údajů', 'Provozní řád areálu']);
    await expect(page.locator('.sk-footer')).toContainText(/Sokol Kramolna © 20\d\d/);
  });

  test('A09 odkaz s cílem doplněným v administraci na něj vede', async ({ page, db, admin }) => {
    const [link] = await db.zone('global.footer');
    await admin.patch(`/api/admin/content/${link.id}`, { data: { data: { ...link.data, href: '/?page=kontakt' } } });
    await page.goto('/');
    await page.locator('.sk-footer').getByText('Ochrana osobních údajů').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Kontakt' })).toBeVisible();
  });
});
