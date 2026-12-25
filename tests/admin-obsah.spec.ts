import {
  test, expect, openAdmin, openForms, openPage, openReservation, zone, canvas, slot, next, reservation, CT,
} from './support/fixtures.ts';
import type { Page } from '@playwright/test';

const modal = (page: Page) => page.locator('.cms-modal');
const items = (page: Page, title: string) => zone(page, title).locator('.cms-zone-item');
const titles = (page: Page, title: string) => zone(page, title).locator('.cms-zone-item-title');
const save = async (page: Page) => {
  await modal(page).getByRole('button', { name: 'Uložit' }).click();
  await expect(modal(page)).toHaveCount(0);
};
const saved = (page: Page, method = 'PATCH') =>
  page.waitForResponse((r) => r.request().method() === method && r.url().includes('/api/admin/content') && r.ok());
const h1 = (page: Page) => page.getByRole('heading', { level: 1 });

/** Vytvoří v historii změny nadpisu úvodu; vrátí číslo prvku a původní data. */
async function changeHero(db: import('./support/fixtures.ts').Db, admin: import('@playwright/test').APIRequestContext, ...patches: object[]) {
  const [hero] = await db.zone('home.hero');
  let data = hero.data;
  for (const p of patches) {
    data = { ...data, ...p };
    expect((await admin.patch(`/api/admin/content/${hero.id}`, { data: { data } })).status()).toBe(200);
  }
  return hero;
}

test.describe('A22 Úprava obsahu', () => {
  test('A22 živě: Enter i klik jinam uloží, Esc zahodí', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!);
    const title = canvas(page).locator('.skp-home-hero h1');
    const input = canvas(page).locator('.sk-ed-input');

    await title.click();
    await input.fill('Zahozeno');
    await input.press('Escape');
    await expect(title).toContainText('Sokol Kramolna');

    await title.click();
    await input.fill('Nový nadpis');
    let done = saved(page);
    await input.press('Enter');
    await done;
    await expect(title).toContainText('Nový nadpis');

    await canvas(page).locator('.skp-home-hero p').click();
    await input.fill('Nový podtitulek');
    done = saved(page);
    await canvas(page).locator('.sk-footer').click({ position: { x: 5, y: 5 } });
    await done;

    await openPage(page, 'home');
    await expect(h1(page)).toHaveText('Nový nadpis');
    await expect(page.locator('.skp-home-hero p')).toHaveText('Nový podtitulek');
  });

  test('A22 formulářem: telefon v kontaktech se změní na úvodu i na Kontaktu', async ({ page, db, baseURL }) => {
    await openForms(page, db, baseURL!, 'Kontaktní údaje');
    await page.getByRole('button', { name: 'Upravit' }).click();
    await modal(page).getByLabel('Telefon').fill('777 123 000');
    // Hodiny mají jediné místo ve Správě rezervací; tady by vznikly druhé, odlišné.
    await expect(modal(page).locator('label', { hasText: /^Provozní doba|^Otevírací doba/ })).toHaveCount(0);
    await modal(page).getByLabel('Poznámka pod otevírací dobou').fill('O svátcích zavřeno');
    await save(page);
    await openPage(page, 'home');
    await expect(page.locator('.sk-info-row')).toContainText('777 123 000');
    await openPage(page, 'kontakt');
    await expect(page.locator('.skp-contact-cards')).toContainText('777 123 000');
    await expect(page.locator('.sk-hours')).toContainText('O svátcích zavřeno');
  });

  // Všechny sekce formulářů: první textové pole prvního prvku každé zóny.
  for (const menu of ['Domů', 'O nás', 'Tenis', 'Posilovna', 'Kontakt', 'Logo a menu', 'Kontaktní údaje', 'Patička', 'E-maily', 'Rezervace — texty']) {
    test(`A22 formulář ${menu}: každou sekci lze upravit a uložit`, async ({ page, db, baseURL }) => {
      await openForms(page, db, baseURL!, menu);
      const zones = page.locator('.cms-zone');
      await expect(zones.first()).toBeVisible();
      const count = await zones.count();
      for (let i = 0; i < count; i++) {
        await zones.nth(i).locator('button[title="Upravit"], .cms-zone-head button:text-is("Upravit")').first().click();
        // Systémový klíč se podle nápovědy nesmí měnit, adresa obrázku není text.
        const field = modal(page).locator('.cms-field').filter({ hasNotText: /Systémový klíč|Obrázek/ })
          .locator('input[type=text], textarea').first();
        const value = `${await field.inputValue()} upraveno ${i}`;
        await field.fill(value);
        const done = saved(page);
        await save(page);
        await done;
        const rows = await db.sql<{ data: string }>('SELECT data FROM content_objects');
        expect(rows.filter((r) => r.data.includes(`upraveno ${i}`)), `sekce ${i}`).toHaveLength(1);
      }
      expect(await db.sql("SELECT id FROM content_revisions WHERE action = 'update'")).toHaveLength(count);
    });
  }

  test('A22 upravený provozní řád a text průvodce uvidí zákazník', async ({ page, db, baseURL }) => {
    await openForms(page, db, baseURL!, 'Rezervace — texty');
    await zone(page, 'Provozní řád (modál při rezervaci)').getByRole('button', { name: 'Upravit' }).click();
    await modal(page).getByRole('button', { name: '+ Přidat sekci' }).click();
    await modal(page).getByPlaceholder('Nadpis sekce').last().fill('4. Děti');
    await modal(page).locator('.cms-doc-section textarea').last().fill('Děti jen v doprovodu.\n**Bez výjimky.**');
    await save(page);
    await items(page, 'Texty rezervačního průvodce').filter({ hasText: 'provozním řádem' }).getByTitle('Upravit').click();
    await modal(page).getByLabel('Text', { exact: true }).fill('řádem kurtu');
    await save(page);

    await openReservation(page);
    await slot(page, CT, 14).click();
    await next(page).click();
    await page.getByText('řádem kurtu').click();
    await expect(page.locator('.skp-modal')).toContainText('4. Děti');
    await expect(page.locator('.skp-modal li').last()).toHaveText('Bez výjimky.');
  });

  test('A22 upravená e-mailová šablona se použije v další zprávě', async ({ page, api, db, mail, baseURL }) => {
    await openForms(page, db, baseURL!, 'E-maily');
    await items(page, 'Šablony rezervačních e-mailů').first().getByTitle('Upravit').click();
    await modal(page).getByLabel('Předmět').fill('Kurt pro {name}');
    await modal(page).getByLabel('Text e-mailu').fill('Přijďte {date}. {confirmUrl}');
    await save(page);
    await api.post('/api/reservations', { data: reservation() });
    const [message] = await mail.customer();
    expect(message.subject).toBe('Kurt pro Jana Testová');
    expect(message.text).toMatch(/^Přijďte \d+\. \d+\. \d{4}\. http\S+\/confirm\?token=\S+$/);
  });

  test('A22 data nad 64 kB server odmítne a formulář to ukáže', async ({ page, db, baseURL }) => {
    await openForms(page, db, baseURL!, 'Domů');
    await zone(page, 'Hero').getByRole('button', { name: 'Upravit' }).click();
    await modal(page).getByLabel('Nadpis').fill('x'.repeat(65 * 1024));
    await modal(page).getByRole('button', { name: 'Uložit' }).click();
    await expect(modal(page).getByText('Neplatná data.')).toBeVisible();
    expect((await db.zone('home.hero'))[0].data.title).toBe('Sokol Kramolna');
  });

  test('A22 text se značkami se nespustí jako kód', async ({ page, db, admin }) => {
    await changeHero(db, admin, { title: '<img src=x onerror="window.utok=1">**Tučně**' });
    await openPage(page, 'home');
    await expect(h1(page)).toContainText('<img src=x');
    await expect(h1(page).locator('strong')).toHaveText('Tučně');
    expect(await page.evaluate(() => 'utok' in window)).toBe(false);
  });

  test('A22 živá editace bez platného přihlášení neukáže změnu jako uloženou', async ({ page, db, context, baseURL }) => {
    await openAdmin(page, db, baseURL!);
    const title = canvas(page).locator('.skp-home-hero h1');
    await expect(title).toBeVisible();
    await context.clearCookies();
    await title.click();
    await canvas(page).locator('.sk-ed-input').fill('Odmítnutý text');
    const answered = page.waitForResponse((r) => r.request().method() === 'PATCH');
    await canvas(page).locator('.sk-ed-input').press('Enter');
    expect((await answered).status()).toBe(401);
    const warning = /přihlas|přihláš|nepodařil|nezdařil|neulož|unauthorized|chyba/i;
    await expect.poll(async () => !(await title.innerText()).includes('Odmítnutý text')
      || await page.getByText(warning).count() > 0
      || await canvas(page).locator('body').getByText(warning).count() > 0, { timeout: 1500 }).toBe(true);
  });

  test('A22 živá editace po odmítnutí ukáže původní stav i důvod a další pokus se uloží', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!);
    const title = canvas(page).locator('.skp-home-hero h1');
    const write = async (text: string) => {
      await title.click();
      await canvas(page).locator('.sk-ed-input').fill(text);
      await canvas(page).locator('.sk-ed-input').press('Enter');
    };
    await page.route('**/api/admin/content/*', (r) => r.fulfill({ status: 500, json: { error: 'Zkušební chyba' } }));
    await write('Odmítnutý text');
    const alert = canvas(page).getByRole('alert');
    await expect(alert).toContainText('Změna se neuložila. Zkušební chyba');
    await expect(title).toContainText('Sokol Kramolna');
    await expect(title).not.toContainText('Odmítnutý');

    const card = canvas(page).locator('.sk-action-card').first();
    await card.hover();
    await card.getByTitle('Skrýt kartu').click();
    await expect(card).not.toHaveClass(/sk-ed-hidden/);

    await page.unroute('**/api/admin/content/*');
    await write('Přijatý text');
    await expect(alert).toHaveCount(0);
    await expect.poll(async () => (await db.zone('home.hero'))[0].data.title).toBe('Přijatý text');
  });

  test('A22 plátno rezervace: přepínač kroků projde všechny obrazovky a nic neodešle', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!, 'Rezervace — texty');
    const nav = canvas(page).locator('.sk-ed-resv-nav');
    await nav.getByRole('button', { name: '2. Vaše údaje' }).click();
    await expect(canvas(page).getByRole('heading', { name: 'Vaše údaje' })).toBeVisible();
    await nav.getByRole('button', { name: '3. Potvrzení' }).click();
    await canvas(page).getByRole('button', { name: 'Rezervovat', exact: true }).click();
    await expect(canvas(page).getByRole('heading', { name: 'Zkontrolujte rezervaci' })).toBeVisible();
    for (const [button, title] of [['potvrdit e-mailem', 'Zkontrolujte e-mail a potvrďte rezervaci'], ['potvrzeno automaticky', 'Rezervace je potvrzena automaticky'],
      ['shrnutí odesláno', 'Potvrzení bylo odesláno na e-mail'], ['bez e-mailu', 'Rezervace je potvrzena']]) {
      await nav.getByRole('button', { name: button }).click();
      await expect(canvas(page).locator('.skp-email-confirm-title')).toHaveText(title);
    }
    await nav.locator('select').selectOption('Zrušení — úspěch');
    await expect(canvas(page).getByText('Rezervace byla úspěšně zrušena.')).toBeVisible();
    expect(await db.reservations()).toEqual([]);
  });

  test('A22 plátno rezervace: při otevřeném řádu jde přepnout krok', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!, 'Rezervace — texty');
    const nav = canvas(page).locator('.sk-ed-resv-nav');
    await nav.getByRole('button', { name: 'Provozní řád' }).click();
    await expect(canvas(page).locator('.skp-modal')).toBeVisible();
    await nav.getByRole('button', { name: '1. Termín' }).click({ timeout: 1500 });
    await expect(canvas(page).locator('.skp-modal')).toHaveCount(0);
    await expect(canvas(page).locator('.sk-cal-grid')).toBeVisible();
  });

  test('A22 menu na plátně přepne upravovanou stránku', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!);
    await canvas(page).locator('.sk-nav').getByText('Kontakt').click();
    await expect(page.locator('.cms-sidebar .active')).toHaveText('Kontakt');
    await expect(canvas(page).getByRole('heading', { level: 1, name: 'Kontakt' })).toBeVisible();
  });

  test('A22 náhled ukáže upravovanou stránku a jde zavřít', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!, 'Tenis');
    await page.getByRole('button', { name: 'Náhled' }).click();
    const preview = page.frameLocator('.cms-preview-frame');
    await expect(preview.getByRole('heading', { level: 1, name: 'Tenis' })).toBeVisible();
    await expect(preview.locator('.sk-nav')).toBeVisible();
    await page.locator('.cms-preview-bar').getByRole('button', { name: 'Mobil' }).click();
    await expect(preview.locator('.sk-mob-btn')).toBeVisible();
    await page.getByRole('button', { name: 'Zavřít náhled' }).click();
    await expect(page.locator('.cms-preview-overlay')).toHaveCount(0);
  });
});

test.describe('A23 Přidání prvku', () => {
  test('A23 formulářem: nová hodnota se zařadí na konec', async ({ page, db, baseURL }) => {
    await openForms(page, db, baseURL!, 'O nás');
    await zone(page, 'Hodnoty').getByRole('button', { name: '+ Přidat' }).click();
    await modal(page).getByLabel('Titulek').fill('Parta');
    await modal(page).getByLabel('Popis').fill('Spolu nás to baví.');
    await modal(page).getByTitle('phone').click();
    await save(page);
    await expect(titles(page, 'Hodnoty')).toHaveText(['Zdravý pohyb', 'Péče o obec', 'Tradice i dnešek', 'Parta']);
    await openPage(page, 'onas');
    await expect(page.locator('.skp-value').last()).toContainText('Spolu nás to baví.');
    expect(await db.sql('SELECT action FROM content_revisions')).toEqual([{ action: 'create' }]);
  });

  test('A23 živě: odstavec a karta', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!, 'O nás');
    let done = saved(page, 'POST');
    await canvas(page).getByRole('button', { name: 'Přidat odstavec' }).click();
    await done;
    await expect(canvas(page).locator('.skp-onas-body > .sk-ed-row').last()).toContainText('Nový odstavec');

    await page.locator('.cms-sidebar').getByRole('button', { name: 'Domů' }).click();
    await canvas(page).getByTitle('Přidat akční kartu').click();
    await canvas(page).getByLabel('Cílová stránka').selectOption('Kontakt');
    await canvas(page).getByTitle('Zlatá').click();
    done = saved(page, 'POST');
    await canvas(page).locator('.cms-modal').getByRole('button', { name: 'Uložit' }).click();
    await done;
    await openPage(page, 'home');
    const card = page.locator('.sk-action-card').last();
    await expect(card).toHaveClass(/is-gold/);
    await card.click();
    await expect(h1(page)).toHaveText('Kontakt');
  });

  test('A23 server bez zóny, typu nebo dat vrátí 400', async ({ admin, db }) => {
    const before = await db.sql('SELECT COUNT(*) AS n FROM content_objects');
    for (const data of [{ type: 'text', data: {} }, { zone: 'home.cards', data: {} }, { zone: 'home.cards', type: 'text' },
      { zone: 'home.cards', type: 'text', data: [] }, { zone: 'home.cards', type: 'text', data: 'text' }]) {
      expect((await admin.post('/api/admin/content', { data })).status(), JSON.stringify(data)).toBe(400);
    }
    expect(await db.sql('SELECT COUNT(*) AS n FROM content_objects')).toEqual(before);
  });
});

test.describe('A24 Skrytí a zobrazení prvku', () => {
  test('A24 skrytá karta je v administraci označená a na webu není, pak se vrátí', async ({ page, db, baseURL, context }) => {
    await openForms(page, db, baseURL!, 'Domů');
    const web = await context.newPage();
    await openPage(web, 'home');
    await expect(web.locator('.sk-action-card')).toHaveCount(2);
    const tenis = items(page, 'Akční karty').first();
    await tenis.getByTitle('Skrýt').click();
    await expect(tenis.getByText('skryto')).toBeVisible();
    await web.reload();
    await expect(web.locator('.sk-action-card')).toHaveText([/Posilovna/]);
    await tenis.getByTitle('Zobrazit').click();
    await expect(tenis.getByText('skryto')).toHaveCount(0);
    await web.reload();
    await expect(web.locator('.sk-action-card')).toHaveCount(2);
    expect(await db.sql('SELECT action FROM content_revisions ORDER BY id')).toEqual([{ action: 'hide' }, { action: 'show' }]);
  });

  test('A24 živě: skrytá položka menu na webu není', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!, 'Logo a menu');
    const item = canvas(page).locator('.sk-nav .sk-ed-row').filter({ hasText: 'Kontakt' });
    await item.hover();
    const done = saved(page);
    await item.getByTitle('Skrýt').click();
    await done;
    await expect(item).toHaveClass(/sk-ed-hidden/);
    await openPage(page, 'home');
    await expect(page.locator('.sk-nav a')).toHaveText(['O nás', 'Tenis', 'Posilovna']);
  });

  test('A24 živě: tlačítka položky menu nezakrývá sousední položka', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!, 'Logo a menu');
    const rows = canvas(page).locator('.sk-nav .sk-ed-row');
    await expect(rows).toHaveCount(4);
    const covered: string[] = [];
    for (const row of await rows.all()) {
      const label = await row.locator('.sk-ed-text').innerText();
      for (const title of ['Upravit', 'Skrýt', 'Smazat']) {
        await row.locator('.sk-ed-text').hover();
        const button = row.getByTitle(title);
        // Skutečná cesta myší: lišta nesmí cestou od textu k tlačítku zmizet.
        await button.hover();
        const hit = await button.evaluate((el) => {
          const b = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
        });
        if (!hit) covered.push(`${label}: ${title}`);
      }
    }
    expect(covered).toEqual([]);
  });

  test('A24 neexistující prvek vrátí 404, neplatné číslo 400', async ({ admin }) => {
    expect((await admin.patch('/api/admin/content/999999', { data: { hidden: true } })).status()).toBe(404);
    expect((await admin.patch('/api/admin/content/abc', { data: { hidden: true } })).status()).toBe(400);
  });
});

test.describe('A25 Zobrazení jen na počítači nebo mobilu', () => {
  test('A25 volba platí podle šířky, hranice je 640 bodů', async ({ page, db, baseURL, context }) => {
    await openForms(page, db, baseURL!, 'Domů');
    for (const [i, option] of [[0, 'Jen mobil'], [1, 'Jen desktop']] as const) {
      const done = saved(page);
      await items(page, 'Akční karty').nth(i).locator('select').selectOption(option);
      await done;
    }
    const web = await context.newPage();
    await openPage(web, 'home');
    for (const [width, visible] of [[390, /Tenis/], [640, /Tenis/], [641, /Posilovna/], [768, /Posilovna/], [1440, /Posilovna/]] as const) {
      await web.setViewportSize({ width, height: 900 });
      await expect(web.locator('.sk-action-card:visible'), `šířka ${width}`).toHaveText([visible]);
    }
  });

  test('A25 neznámá hodnota vrátí 400 a nic nezmění', async ({ admin, db }) => {
    const [card] = await db.zone('home.cards');
    expect((await admin.patch(`/api/admin/content/${card.id}`, { data: { visibility: 'tablet' } })).status()).toBe(400);
    expect((await db.zone('home.cards'))[0].visibility).toBe('all');
  });
});

test.describe('A26 Smazání prvku', () => {
  test('A26 smaže se až po potvrzení dotazu', async ({ page, db, baseURL }) => {
    await openForms(page, db, baseURL!, 'Domů');
    page.once('dialog', (d) => void d.dismiss());
    await items(page, 'Akční karty').first().getByTitle('Smazat').click();
    await expect(items(page, 'Akční karty')).toHaveCount(2);
    let question = '';
    page.once('dialog', (d) => { question = d.message(); void d.accept(); });
    await items(page, 'Akční karty').first().getByTitle('Smazat').click();
    await expect(titles(page, 'Akční karty')).toHaveText(['Posilovna']);
    expect(question).toContain('Opravdu smazat „Tenis');
    await openPage(page, 'home');
    await expect(page.locator('.sk-action-card')).toHaveCount(1);
  });

  test('A26 živě: karta se smaže po potvrzení', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!);
    const card = canvas(page).locator('.sk-action-card').first();
    page.once('dialog', (d) => void d.accept());
    await card.hover();
    await card.getByTitle('Smazat kartu').click();
    await expect.poll(async () => (await db.zone('home.cards')).map((c) => c.data.title)).toEqual(['Posilovna']);
  });

  test('A26 neexistující prvek 404, neplatné číslo 400', async ({ admin }) => {
    expect((await admin.delete('/api/admin/content/999999')).status()).toBe(404);
    expect((await admin.delete('/api/admin/content/abc')).status()).toBe(400);
  });
});

test.describe('A27 Změna pořadí', () => {
  test('A27 formulářem: šipky přesunou hodnotu, krajní jsou neaktivní', async ({ page, db, baseURL }) => {
    await openForms(page, db, baseURL!, 'O nás');
    await expect(items(page, 'Hodnoty').first().getByTitle('Posunout výš')).toBeDisabled();
    await expect(items(page, 'Hodnoty').last().getByTitle('Posunout níž')).toBeDisabled();
    await items(page, 'Hodnoty').first().getByTitle('Posunout níž').click();
    await expect(titles(page, 'Hodnoty')).toHaveText(['Péče o obec', 'Zdravý pohyb', 'Tradice i dnešek']);
    await openPage(page, 'onas');
    await expect(page.locator('.skp-value .t')).toHaveText(['Péče o obec', 'Zdravý pohyb', 'Tradice i dnešek']);
  });

  test('A27 živě: položka menu', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!, 'Logo a menu');
    const item = canvas(page).locator('.sk-nav .sk-ed-row').last();
    await item.hover();
    const done = saved(page, 'PUT');
    await item.getByTitle('Posunout výš').click();
    await done;
    await openPage(page, 'home');
    await expect(page.locator('.sk-nav a')).toHaveText(['O nás', 'Tenis', 'Kontakt', 'Posilovna']);
  });

  test('A27 server bez zóny nebo čísel vrátí 400 a cizí zónu nepřerovná', async ({ admin, db }) => {
    const url = '/api/admin/content/reorder';
    const ids = (await db.zone('home.cards')).map((o) => o.id);
    expect((await admin.put(url, { data: { ids } })).status()).toBe(400);
    expect((await admin.put(url, { data: { zone: 'home.cards' } })).status()).toBe(400);
    expect((await admin.put(url, { data: { zone: 'home.cards', ids: ['1'] } })).status()).toBe(400);
    await admin.put(url, { data: { zone: 'home.info', ids: [...ids].reverse() } });
    expect((await db.zone('home.cards')).map((o) => o.id)).toEqual(ids);
  });
});

test.describe('A28 Historie a obnovení', () => {
  const row = (page: Page, text: string | RegExp) => page.locator('.cms-zone-item').filter({ hasText: text });

  test('A28 web se vrátí k původní podobě a předchozí stav zůstane v historii', async ({ page, db, admin, baseURL }) => {
    await changeHero(db, admin, { title: 'První změna' }, { title: 'Druhá změna' });
    await openAdmin(page, db, baseURL!, 'Historie změn');
    await expect(row(page, 'Druhá změna').first()).toContainText('aktuální podoba');
    await expect(row(page, 'Druhá změna').first()).toContainText('spravce@test.invalid');
    await row(page, 'Původní podoba').getByRole('button', { name: 'Obnovit' }).click();
    await modal(page).getByRole('button', { name: 'Obnovit vše' }).click();
    await expect(modal(page)).toHaveCount(0);
    expect((await db.zone('home.hero'))[0].data.title).toBe('Sokol Kramolna');
    expect(await db.sql('SELECT id FROM content_revisions')).toHaveLength(3);
    await openPage(page, 'home');
    await expect(h1(page)).toHaveText('Sokol Kramolna');
  });

  test('A28 lze obnovit jen vybraná pole, bez výběru je tlačítko neaktivní', async ({ page, db, admin, baseURL }) => {
    await changeHero(db, admin, { title: 'Jiný nadpis', imgAlt: 'Jiný popis' });
    await openAdmin(page, db, baseURL!, 'Historie změn');
    await row(page, 'Původní podoba').getByRole('button', { name: 'Obnovit' }).click();
    await modal(page).getByRole('checkbox', { name: /Nadpis/ }).uncheck();
    await modal(page).getByRole('checkbox', { name: /Popis obrázku/ }).uncheck();
    await expect(modal(page).getByRole('button', { name: /Obnovit vybraná pole/ })).toBeDisabled();
    await modal(page).getByRole('checkbox', { name: /Nadpis/ }).check();
    await modal(page).getByRole('button', { name: 'Obnovit vybraná pole (1)' }).click();
    await expect(modal(page)).toHaveCount(0);
    expect((await db.zone('home.hero'))[0].data).toMatchObject({ title: 'Sokol Kramolna', imgAlt: 'Jiný popis' });
  });

  test('A28 filtr ukáže jen vybranou stránku', async ({ page, db, admin, baseURL }) => {
    await changeHero(db, admin, { title: 'Změna úvodu' });
    const [head] = await db.zone('onas.head');
    await admin.patch(`/api/admin/content/${head.id}`, { data: { data: { ...head.data, title: 'Změna o nás' } } });
    await openAdmin(page, db, baseURL!, 'Historie změn');
    await expect(page.locator('.cms-zone-item')).toHaveCount(4);
    await page.locator('.cms-history-filter').getByRole('button', { name: /^O nás \(2\)/ }).click();
    await expect(page.locator('.cms-zone-item')).toHaveCount(2);
    await expect(row(page, 'Změna úvodu')).toHaveCount(0);
    await expect(page.locator('.cms-history-filter').getByRole('button', { name: /^Tenis/ })).toBeDisabled();
  });

  test('A28 smazaný prvek lze obnovit', async ({ page, db, admin, baseURL }) => {
    const [tenis] = await db.zone('home.cards');
    await admin.delete(`/api/admin/content/${tenis.id}`);
    await openAdmin(page, db, baseURL!, 'Historie změn');
    page.once('dialog', (d) => void d.accept());
    await row(page, 'Smazáno').getByRole('button', { name: 'Obnovit smazané' }).click();
    await expect.poll(async () => (await db.zone('home.cards')).map((c) => c.data.title)).toEqual(['Posilovna', 'Tenis']);
  });

  test('A28 skrytí lze vzít zpět a zopakovat', async ({ page, db, admin, baseURL }) => {
    const [tenis] = await db.zone('home.cards');
    const hidden = async () => (await db.zone('home.cards')).find((c) => c.id === tenis.id)!.hidden;
    await admin.patch(`/api/admin/content/${tenis.id}`, { data: { hidden: true } });
    await openAdmin(page, db, baseURL!, 'Historie změn');
    page.on('dialog', (d) => void d.accept());
    await row(page, 'Skryto').getByRole('button', { name: 'Znovu zobrazit' }).click();
    await expect.poll(hidden).toBe(0);
    await row(page, 'Zobrazeno').getByRole('button', { name: 'Znovu skrýt' }).click();
    await expect.poll(hidden).toBe(1);
  });

  test('A28 chyba při obnovení se ukáže pod seznamem', async ({ page, db, admin, baseURL }) => {
    const [tenis] = await db.zone('home.cards');
    await admin.patch(`/api/admin/content/${tenis.id}`, { data: { hidden: true } });
    await openAdmin(page, db, baseURL!, 'Historie změn');
    await page.route('**/api/admin/content/*', (r) => r.request().method() === 'PATCH'
      ? r.fulfill({ status: 500, json: { error: 'Zkušební chyba' } }) : r.fallback());
    page.once('dialog', (d) => void d.accept());
    await row(page, 'Skryto').getByRole('button', { name: 'Znovu zobrazit' }).click();
    await expect(page.getByText('Zkušební chyba')).toBeVisible();
  });

  test('A28 drží se 20 záznamů na prvek a uložení beze změny záznam nevytvoří', async ({ db, admin }) => {
    const changes = Array.from({ length: 22 }, (_, i) => ({ title: `Verze ${i}` }));
    await changeHero(db, admin, ...changes, { title: 'Verze 21' });
    const revisions = await (await admin.get('/api/admin/content/revisions')).json() as { data: { title: string } }[];
    expect(revisions).toHaveLength(20);
    expect(revisions[0].data.title).toBe('Verze 20');
  });
});
