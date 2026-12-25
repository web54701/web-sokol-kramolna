import { test, expect, knownDefect, openPage, clickLogo, ADMIN, reservation, day, iso, CT, type Db } from './support/fixtures.ts';
import type { APIRequestContext } from '@playwright/test';

type Endpoint = [method: string, url: string, data?: unknown];

const range = `activity=tenis&from=${iso(day(0))}&to=${iso(day(6))}`;

/** Akce správce rezervací (A11–A19). {r} a {b} = číslo rezervace a blokace. */
const MANAGER: Endpoint[] = [
  ['GET', `/api/reservations/admin?${range}`],
  ['POST', '/api/reservations/admin', reservation({ hours: [9] })],
  ['POST', '/api/reservations/{r}'],
  ['PATCH', '/api/reservations/{r}', { name: 'Útočník' }],
  ['DELETE', '/api/reservations/{r}'],
  ['POST', '/api/blocked', { activity: 'tenis', type: 'recurring', dow: 1 }],
  ['PATCH', '/api/blocked/{b}', { type: 'recurring', dow: 1 }],
  ['DELETE', '/api/blocked/{b}'],
  ['PATCH', '/api/settings?activity=tenis', { email_verification: false }],
];

/** Akce administrátora webu (A22–A34). {c} = číslo prvku obsahu. */
const ADMIN_ONLY: Endpoint[] = [
  ['GET', '/api/auth/me'],
  ['POST', '/api/admin/content', { zone: 'home.cards', type: 'action_card', data: { title: 'Útok' } }],
  ['PATCH', '/api/admin/content/{c}', { data: { title: 'Útok' }, hidden: true, visibility: 'mobile' }],
  ['DELETE', '/api/admin/content/{c}'],
  ['PUT', '/api/admin/content/reorder', { zone: 'home.cards', ids: [2, 1] }],
  ['GET', '/api/admin/content/revisions'],
  ['GET', '/api/admin/media'],
  ['POST', '/api/admin/media'],
  ['DELETE', '/api/admin/media/1'],
  ['GET', '/api/admin/users'],
  ['POST', '/api/admin/users', { email: 'utok@test.invalid', password: 'dlouheheslo' }],
  ['PATCH', '/api/admin/users/1', { password: 'dlouheheslo', name: 'Útok' }],
  ['DELETE', '/api/admin/users/1'],
];

async function prepare(db: Db) {
  const { id: r } = await db.addReservation();
  const b = await db.addBlock({ note: 'Soukromá poznámka' });
  await db.sql(`INSERT INTO media (id, key, filename, content_type, size, created_at) VALUES (1, 'a.png', 'a.png', 'image/png', 1, '')`);
  const c = (await db.zone('home.cards'))[0].id;
  return (url: string) => url.replace('{r}', String(r)).replace('{b}', String(b)).replace('{c}', String(c));
}

const snapshot = (db: Db) => Promise.all(
  ['reservations', 'blocked_slots', 'settings', 'content_objects', 'content_revisions', 'media', 'users']
    .map((t) => db.sql(`SELECT * FROM ${t} ORDER BY 1`)));

const call = (ctx: APIRequestContext, [method, url, data]: Endpoint, headers: Record<string, string> = {}) =>
  ctx.fetch(url, { method, data, headers });

const SECRET = /Jana|jana@|777 123|Soukromá|spravce@|a\.png/;

test.describe('Oprávnění: nepřihlášený nic nepřečte ani nezmění', () => {
  for (const [who, cookie] of [['bez cookie', ''], ['s neplatnou cookie', 'sk_resv_admin=0'], ['s cookie podobného názvu', 'xsk_resv_admin=1']]) {
    test(`A11–A19 správa rezervací ${who} vrátí 401`, async ({ api, db }) => {
      const url = await prepare(db);
      const before = await snapshot(db);
      for (const [method, path, data] of MANAGER) {
        const res = await call(api, [method, url(path), data], cookie ? { Cookie: cookie } : {});
        expect(res.status(), `${method} ${path}`).toBe(401);
        expect(await res.text()).not.toMatch(SECRET);
      }
      expect(await snapshot(db)).toEqual(before);
    });
  }

  test('A10 bez přihlášení nelze přístup do správy rezervací získat žádnou cestou', async ({ page, api, playwright, baseURL, db }) => {
    const url = await prepare(db);
    const open: string[] = [];

    // Cookie, kterou si návštěvník vyžádá od serveru nebo ji jen napíše do požadavku.
    const issued = (await api.post('/api/reservations/admin-session')).headers()['set-cookie']?.split(';')[0] ?? '';
    for (const [way, cookie] of [['vydaná serverem', issued], ['vymyšlená', 'sk_resv_admin=1']]) {
      const visitor = await playwright.request.newContext({ baseURL });
      for (const [method, path, data] of MANAGER) {
        const res = await call(visitor, [method, url(path), data], { Cookie: cookie });
        if (res.status() !== 401) open.push(`cookie ${way}: ${method} ${path}`);
      }
      await visitor.dispose();
    }

    await openPage(page, 'tenis');
    const asked = page.waitForResponse('**/admin-session', { timeout: 1500 }).catch(() => null);
    await clickLogo(page, 5);
    await asked;
    await page.waitForTimeout(300);
    if (await page.locator('.sk-subnav').getByText('Správa', { exact: true }).count() > 0) open.push('pět kliknutí na logo');

    knownDefect('Dočasný vstup do správy rezervací nevyžaduje přihlášení; vyřeší krok 05. Do té doby web nesmí do ostrého provozu.');
    expect(open).toEqual([]);
  });

  for (const who of ['bez cookie', 's vymyšlenou relací', 's prošlou relací', 'jen jako správce rezervací']) {
    test(`A20–A34 administrace ${who} vrátí 401`, async ({ api, db }) => {
      const url = await prepare(db);
      const cookie = who === 's vymyšlenou relací' ? 'sk_session=vymyslena'
        : who === 's prošlou relací' ? `sk_session=${await db.addSession(ADMIN.id, -1)}`
        : who === 'jen jako správce rezervací' ? 'sk_resv_admin=1' : '';
      const before = await snapshot(db);
      for (const [method, path, data] of ADMIN_ONLY) {
        const res = await call(api, [method, url(path), data], cookie ? { Cookie: cookie } : {});
        expect(res.status(), `${method} ${path}`).toBe(401);
        expect(await res.text()).not.toMatch(SECRET);
      }
      expect(await snapshot(db)).toEqual(before);
    });
  }

  test('A22–A34 změny z cizího webu se odmítnou i s platným přihlášením', async ({ admin, db }) => {
    const url = await prepare(db);
    const before = await snapshot(db);
    for (const [method, path, data] of ADMIN_ONLY.filter(([m]) => m !== 'GET')) {
      const res = await call(admin, [method, url(path), data], { Origin: 'https://cizi.example' });
      expect(res.status(), `${method} ${path}`).toBe(403);
    }
    expect(await snapshot(db)).toEqual(before);
  });

  test('A03 veřejné adresy nevydají osobní údaje ani neveřejné poznámky', async ({ api, db }) => {
    await prepare(db);
    for (const url of [`/api/reservations?${range}`, '/api/blocked?activity=tenis', '/api/settings?activity=tenis', '/api/content']) {
      const res = await api.get(url);
      expect(res.status(), url).toBe(200);
      expect(await res.text(), url).not.toMatch(SECRET);
    }
  });

  test('A20 /admin bez přihlášení ukáže jen přihlašovací formulář', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.getByRole('button', { name: 'Přihlásit se' })).toBeVisible();
    await expect(page.locator('.cms-topbar')).toHaveCount(0);
  });

  test('A22 plátno bez přihlášení nic neuloží', async ({ page, db }) => {
    const before = await snapshot(db);
    await page.goto('/admin/canvas?page=home');
    await page.locator('.skp-home-hero h1').click();
    await page.locator('.sk-ed-input').fill('Bez přihlášení');
    const answered = page.waitForResponse((r) => r.request().method() === 'PATCH');
    await page.locator('.sk-ed-input').press('Enter');
    expect((await answered).status()).toBe(401);
    expect(await snapshot(db)).toEqual(before);
  });
});

test('Nesprávná metoda vrátí 405', async ({ api, manager }) => {
  const cases: [APIRequestContext, string, string][] = [
    [api, 'PUT', '/api/reservations'], [api, 'DELETE', '/api/content'], [api, 'POST', '/api/admin/content/reorder'],
    [api, 'POST', '/api/admin/content/revisions'], [api, 'GET', '/api/admin/content'], [api, 'GET', '/api/admin/content/1'],
    [api, 'PUT', '/api/admin/media'], [api, 'GET', '/api/admin/media/1'], [api, 'PUT', '/api/admin/users'], [api, 'GET', '/api/admin/users/1'],
    [api, 'GET', '/api/auth/login'], [api, 'GET', '/api/auth/logout'], [api, 'POST', '/api/auth/me'], [api, 'POST', '/media/x.png'],
    [api, 'PUT', '/api/settings'], [api, 'PUT', '/api/blocked'], [api, 'GET', '/api/reservations/admin-session'],
    [api, 'PUT', '/api/reservations/confirm'], [api, 'DELETE', '/api/reservations/cancel'],
    [manager, 'PUT', '/api/reservations/admin'], [manager, 'GET', `/api/reservations/1?${iso(day(CT))}`], [manager, 'GET', '/api/blocked/1'],
  ];
  for (const [ctx, method, url] of cases) {
    expect((await ctx.fetch(url, { method })).status(), `${method} ${url}`).toBe(405);
  }
});
