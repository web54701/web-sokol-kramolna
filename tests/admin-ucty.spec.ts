import { test, expect, knownDefect, ADMIN, openAdmin, type Db } from './support/fixtures.ts';
import type { APIRequestContext, Page } from '@playwright/test';

const login = (api: APIRequestContext, email: string, password: string) =>
  api.post('/api/auth/login', { data: { email, password } });

/** Druhý účet založený přes API; vrátí jeho číslo. */
async function addUser(admin: APIRequestContext, email = 'druhy@test.invalid', password = 'druhe-heslo'): Promise<number> {
  const res = await admin.post('/api/admin/users', { data: { email, password, name: 'Druhý' } });
  expect(res.status()).toBe(201);
  return (await res.json() as { id: number }).id;
}
const emails = async (db: Db) => (await db.sql<{ email: string }>('SELECT email FROM users ORDER BY email')).map((u) => u.email);
const account = (page: Page, text: string) => page.locator('.cms-zone-item').filter({ hasText: text });

test.describe('A20 Přihlášení', () => {
  test('A20 správné údaje otevřou správu webu i po obnovení stránky', async ({ page, db, context }) => {
    await page.goto('/admin');
    await page.getByLabel('E-mail').fill(ADMIN.email);
    await page.getByLabel('Heslo').fill(ADMIN.password);
    await page.getByRole('button', { name: 'Přihlásit se' }).click();
    await expect(page.locator('.cms-topbar-email')).toHaveText(ADMIN.name);
    const cookie = (await context.cookies()).find((c) => c.name === 'sk_session');
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
    const [s] = await db.sql<{ created_at: string; expires_at: string }>('SELECT * FROM sessions');
    expect(Date.parse(s.expires_at) - Date.parse(s.created_at)).toBeCloseTo(30 * 86400000, -4);
    expect(await db.sql('SELECT id FROM users WHERE last_login_at IS NOT NULL')).toEqual([{ id: 1 }]);
    await page.reload();
    await expect(page.locator('.cms-topbar')).toBeVisible();
  });

  test('A20 špatné heslo i neznámý e-mail dají stejnou hlášku', async ({ page, db }) => {
    await page.goto('/admin');
    for (const [email, password] of [[ADMIN.email, 'spatne-heslo'], ['nikdo@test.invalid', ADMIN.password]]) {
      await page.getByLabel('E-mail').fill(email);
      await page.getByLabel('Heslo').fill(password);
      const answered = page.waitForResponse('**/api/auth/login');
      await page.getByRole('button', { name: 'Přihlásit se' }).click();
      expect((await answered).status()).toBe(401);
      await expect(page.getByText('Nesprávný e-mail nebo heslo.')).toBeVisible();
    }
    expect(await db.sql('SELECT * FROM sessions')).toEqual([]);
  });

  test('A20 prázdná pole zastaví formulář, server vrátí 400', async ({ page, api }) => {
    let sent = false;
    page.on('request', (r) => { if (r.url().includes('/login')) sent = true; });
    await page.goto('/admin');
    await page.getByRole('button', { name: 'Přihlásit se' }).click();
    await expect(page.locator('#cms-email:invalid')).toBeFocused();
    expect(sent).toBe(false);
    expect((await login(api, '', '')).status()).toBe(400);
    expect((await login(api, ADMIN.email, '')).status()).toBe(400);
  });

  test('A20 relace se při používání prodlouží, čerstvá se nepřepisuje', async ({ api, db }) => {
    const remaining = async (token: string) => {
      const res = await api.get('/api/auth/me', { headers: { Cookie: `sk_session=${token}` } });
      expect(await res.json()).toEqual({ id: ADMIN.id, email: ADMIN.email, name: ADMIN.name });
      const [s] = await db.sql<{ expires_at: string }>('SELECT expires_at FROM sessions WHERE token = ?', token);
      return Math.round((Date.parse(s.expires_at) - Date.now()) / 86400000);
    };
    expect(await remaining(await db.addSession(1, 5))).toBe(30);
    expect(await remaining(await db.addSession(1, 20))).toBe(20);
  });
});

test.describe('A21 Odhlášení', () => {
  test('A21 objeví se přihlášení a stará relace už neplatí', async ({ page, api, db, baseURL, context }) => {
    await openAdmin(page, db, baseURL!);
    const token = (await context.cookies()).find((c) => c.name === 'sk_session')!.value;
    await page.getByRole('button', { name: 'Odhlásit' }).click();
    await expect(page.getByRole('button', { name: 'Přihlásit se' })).toBeVisible();
    expect((await api.get('/api/auth/me', { headers: { Cookie: `sk_session=${token}` } })).status()).toBe(401);
    expect(await db.sql('SELECT * FROM sessions')).toEqual([]);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Přihlásit se' })).toBeVisible();
  });

  test('A21 při chybě serveru se přesto ukáže přihlášení', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!);
    await page.route('**/api/auth/logout', (r) => r.fulfill({ status: 500, json: {} }));
    await page.getByRole('button', { name: 'Odhlásit' }).click();
    await expect(page.getByRole('button', { name: 'Přihlásit se' })).toBeVisible();
  });
});

test.describe('A32 Přidání uživatele', () => {
  test('A32 účet přibude v seznamu a lze se jím přihlásit', async ({ page, api, db, mail, baseURL }) => {
    await openAdmin(page, db, baseURL!, 'Uživatelé');
    await page.getByPlaceholder('E-mail').fill('nova@test.invalid');
    await page.getByPlaceholder('Jméno').fill('Nová Správkyně');
    await page.getByPlaceholder('Heslo (min. 8 znaků)').fill('nove-heslo-1');
    await page.getByRole('button', { name: 'Přidat', exact: true }).click();
    await expect(account(page, 'nova@test.invalid')).toContainText('Nová Správkyně');
    await expect(page.getByPlaceholder('E-mail')).toHaveValue('');
    expect((await login(api, 'nova@test.invalid', 'nove-heslo-1')).status()).toBe(200);
    const [{ password_hash }] = await db.sql<{ password_hash: string }>("SELECT password_hash FROM users WHERE email LIKE 'nova%'");
    expect(password_hash).not.toContain('nove-heslo-1');
    expect(await mail.requests()).toEqual([]);
  });

  test('A32 existující e-mail se odmítne s hláškou', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!, 'Uživatelé');
    await page.getByPlaceholder('E-mail').fill(ADMIN.email.toUpperCase());
    await page.getByPlaceholder('Heslo (min. 8 znaků)').fill('nove-heslo-1');
    await page.getByRole('button', { name: 'Přidat', exact: true }).click();
    await expect(page.getByText('Uživatel s tímto e-mailem už existuje.')).toBeVisible();
    expect(await emails(db)).toEqual([ADMIN.email]);
  });

  test('A32 server odmítne krátké heslo a neplatný e-mail', async ({ admin, db }) => {
    const cases = [
      [{ email: 'x@test.invalid', password: '1234567' }, 400, 'Heslo musí mít alespoň 8 znaků.'],
      [{ email: 'x@test.invalid' }, 400, 'Heslo musí mít alespoň 8 znaků.'],
      [{ email: 'bez-zavinace', password: '12345678' }, 400, 'Zadejte platný e-mail.'],
      [{ email: ADMIN.email, password: '12345678' }, 409, 'Uživatel s tímto e-mailem už existuje.'],
    ] as const;
    for (const [data, status, error] of cases) {
      const res = await admin.post('/api/admin/users', { data });
      expect(res.status()).toBe(status);
      expect(await res.json()).toEqual({ error });
    }
    expect(await emails(db)).toEqual([ADMIN.email]);
  });

  test('A32 seznam uživatelů nevydá hash hesla', async ({ admin }) => {
    const users = await (await admin.get('/api/admin/users')).json() as object[];
    expect(Object.keys(users[0]).sort()).toEqual(['created_at', 'email', 'id', 'last_login_at', 'name']);
  });
});

test.describe('A33 Změna hesla', () => {
  test('A33 nové heslo platí, staré ne a uživatel je všude odhlášen', async ({ page, api, admin, db, baseURL }) => {
    const id = await addUser(admin);
    const token = await db.addSession(id);
    await openAdmin(page, db, baseURL!, 'Uživatelé');
    await account(page, 'druhy@test.invalid').getByRole('button', { name: 'Změnit heslo' }).click();
    const save = account(page, 'druhy@test.invalid').getByRole('button', { name: 'Uložit' });
    await page.getByPlaceholder('Nové heslo').fill('1234567');
    await expect(save).toBeDisabled();
    await page.getByPlaceholder('Nové heslo').fill('zmenene-heslo');
    await save.click();
    await expect(page.getByPlaceholder('Nové heslo')).toHaveCount(0);
    expect((await api.get('/api/auth/me', { headers: { Cookie: `sk_session=${token}` } })).status()).toBe(401);
    expect((await login(api, 'druhy@test.invalid', 'druhe-heslo')).status()).toBe(401);
    expect((await login(api, 'druhy@test.invalid', 'zmenene-heslo')).status()).toBe(200);
  });

  test('A33 server odmítne krátké heslo a neplatné číslo, staré heslo platí dál', async ({ api, admin }) => {
    expect((await admin.patch('/api/admin/users/1', { data: { password: 'kratke' } })).status()).toBe(400);
    expect((await admin.patch('/api/admin/users/abc', { data: { password: 'dost-dlouhe' } })).status()).toBe(400);
    expect((await login(api, ADMIN.email, ADMIN.password)).status()).toBe(200);
  });

  test('A33 změna jména heslo ani přihlášení nezmění', async ({ admin, db }) => {
    expect((await admin.patch('/api/admin/users/1', { data: { name: ' Přejmenovaný ' } })).status()).toBe(200);
    expect(await db.sql('SELECT name FROM users')).toEqual([{ name: 'Přejmenovaný' }]);
    expect((await admin.get('/api/auth/me')).status()).toBe(200);
  });

  test('A33 po změně vlastního hesla se ukáže přihlášení', async ({ page, api, db, baseURL }) => {
    await openAdmin(page, db, baseURL!, 'Uživatelé');
    await account(page, ADMIN.email).getByRole('button', { name: 'Změnit heslo' }).click();
    await page.getByPlaceholder('Nové heslo').fill('vlastni-nove-heslo');
    const changed = page.waitForResponse((r) => r.request().method() === 'PATCH');
    await account(page, ADMIN.email).getByRole('button', { name: 'Uložit' }).click();
    expect((await changed).status()).toBe(200);
    expect((await login(api, ADMIN.email, 'vlastni-nove-heslo')).status()).toBe(200);
    knownDefect('Po změně vlastního hesla zůstane administrace otevřená a hlásí jen „Unauthorized“.');
    await expect(page.getByRole('button', { name: 'Přihlásit se' })).toBeVisible({ timeout: 2000 });
  });
});

test.describe('A34 Smazání uživatele', () => {
  test('A34 po potvrzení účet zmizí a už se nepřihlásí', async ({ page, api, admin, db, baseURL }) => {
    const id = await addUser(admin);
    const token = await db.addSession(id);
    await openAdmin(page, db, baseURL!, 'Uživatelé');
    page.once('dialog', (d) => void d.dismiss());
    await account(page, 'druhy@test.invalid').getByTitle('Smazat').click();
    await expect(account(page, 'druhy@test.invalid')).toBeVisible();
    expect(await emails(db)).toHaveLength(2);
    let question = '';
    page.once('dialog', (d) => { question = d.message(); void d.accept(); });
    await account(page, 'druhy@test.invalid').getByTitle('Smazat').click();
    await expect(account(page, 'druhy@test.invalid')).toHaveCount(0);
    expect(question).toBe('Opravdu smazat uživatele druhy@test.invalid?');
    expect(await emails(db)).toEqual([ADMIN.email]);
    expect((await login(api, 'druhy@test.invalid', 'druhe-heslo')).status()).toBe(401);
    expect((await api.get('/api/auth/me', { headers: { Cookie: `sk_session=${token}` } })).status()).toBe(401);
  });

  test('A34 vlastní (a tedy ani poslední) účet smazat nejde', async ({ page, admin, db, baseURL }) => {
    await openAdmin(page, db, baseURL!, 'Uživatelé');
    await expect(account(page, ADMIN.email).getByTitle('Smazat')).toHaveCount(0);
    const res = await admin.delete('/api/admin/users/1');
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: 'Nemůžete smazat svůj vlastní účet.' });
    expect((await admin.delete('/api/admin/users/abc')).status()).toBe(400);
    expect(await emails(db)).toEqual([ADMIN.email]);
  });
});
