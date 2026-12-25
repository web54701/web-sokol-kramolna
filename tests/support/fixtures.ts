import { test as base, expect, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { HOST, webPort, mailPort } from './ports.mjs';

export { expect };

// ---------- Čas ----------

/**
 * „Dnes“ je v prohlížeči vždy středa příštího týdne 10:30. Den v týdnu je tak při každém
 * běhu stejný a rezervované termíny jsou i pro server (skutečný čas) v budoucnosti.
 */
export const NOW = (() => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 7 + 2);
  d.setHours(10, 30, 0, 0);
  return d;
})();

const DOW = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'];

/** Den týdne „dneška“: 0 = pondělí … 6 = neděle; 7 = příští pondělí atd. */
export function day(index: number): Date {
  return new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - 2 + index);
}
export const iso = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dm = (d: Date): string => `${d.getDate()}. ${d.getMonth() + 1}.`;
export const dmy = (d: Date): string => `${dm(d)} ${d.getFullYear()}`;
export const dow = (d: Date): string => DOW[d.getDay()];

export const ST = 2, CT = 3, PA = 4, SO = 5, NE = 6;

// ---------- Databáze ----------

type Row = Record<string, unknown>;

export class Db {
  private url: string;
  constructor(url: string) { this.url = url; }

  private async post(body: unknown, method = 'POST'): Promise<Row[]> {
    const res = await fetch(`${this.url}/__test`, { method, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`Databáze: ${await res.text()}`);
    return await res.json() as Row[];
  }
  reset() { return this.post({}); }
  /** Napodobí síťovou odezvu databáze na Cloudflare; reset ji zruší. */
  setLatency(latency: number) { return this.post({ latency }, 'PATCH'); }
  sql<T = Row>(sql: string, ...params: unknown[]): Promise<T[]> { return this.post({ sql, params }) as Promise<T[]>; }

  async addReservation(over: Partial<ReservationRow> = {}): Promise<ReservationRow> {
    const r = { ...reservation(), confirmed_at: null as string | null, cancel_token: crypto.randomUUID() as string | null, created_at: new Date().toISOString(), ...over };
    const [row] = await this.sql<{ id: number }>(
      `INSERT INTO reservations (activity, date, hours, spots, name, email, phone, note, payment, price, created_at, cancel_token, confirmed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      r.activity, r.date, JSON.stringify(r.hours), r.spots, r.name, r.email, r.phone, r.note, r.payment, r.price,
      r.created_at, r.cancel_token, r.confirmed_at);
    return { ...r, id: row.id };
  }
  async reservations(): Promise<ReservationRow[]> {
    const rows = await this.sql<ReservationRow & { hours: unknown }>('SELECT * FROM reservations ORDER BY id');
    return rows.map((r) => ({ ...r, hours: JSON.parse(r.hours as unknown as string) as number[] }));
  }
  async addBlock(over: Partial<BlockInput> = {}): Promise<number> {
    const b = { activity: 'tenis', type: 'specific', dow: null, date: iso(day(CT)), hours: null, note: '', note_public: 0, ...over };
    const [row] = await this.sql<{ id: number }>(
      'INSERT INTO blocked_slots (activity, type, dow, date, hours, note, note_public) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id',
      b.activity, b.type, b.dow, b.date, b.hours ? JSON.stringify(b.hours) : null, b.note, b.note_public);
    return row.id;
  }
  setVerification(activity: string, on: boolean) {
    return this.sql('UPDATE settings SET email_verification = ? WHERE activity = ?', on ? 1 : 0, activity);
  }
  /** Sezóna „MM-DD“ včetně obou dnů; null = celoročně. */
  setSeason(activity: string, from: string | null, to: string | null) {
    return this.sql('UPDATE settings SET season_from = ?, season_to = ? WHERE activity = ?', from, to, activity);
  }
  /** Obsah zóny seřazený jako na webu. */
  async zone(zone: string): Promise<{ id: number; sort: number; hidden: number; visibility: string; data: Record<string, unknown> }[]> {
    const rows = await this.sql<{ id: number; sort: number; hidden: number; visibility: string; data: string }>(
      'SELECT id, sort, hidden, visibility, data FROM content_objects WHERE zone = ? ORDER BY sort, id', zone);
    return rows.map((r) => ({ ...r, data: JSON.parse(r.data) as Record<string, unknown> }));
  }
  /** Přihlásí uživatele bez formuláře; vrátí hodnotu cookie sk_session. */
  async addSession(userId = 1, expiresInDays = 30): Promise<string> {
    const token = crypto.randomUUID();
    await this.sql('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
      token, userId, new Date().toISOString(), new Date(Date.now() + expiresInDays * 86400000).toISOString());
    return token;
  }
}

export type BlockInput = {
  activity: string; type: string; dow: number | null; date: string | null;
  hours: number[] | null; note: string; note_public: number;
};
export type ReservationInput = {
  activity: string; date: string; hours: number[]; spots: number; name: string; email: string;
  phone: string; note: string; payment: string; price: number;
};
export type ReservationRow = ReservationInput & { id: number; cancel_token: string | null; created_at: string; confirmed_at: string | null };

/** Čas vytvoření rezervace před daným počtem minut. */
export const minutesAgo = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();

/** Správně vyplněná rezervace: čtvrtek 14–16 h, tenis. */
export function reservation(over: Partial<ReservationInput> = {}): ReservationInput {
  return {
    activity: 'tenis', date: iso(day(CT)), hours: [14, 15], spots: 1, name: 'Jana Testová',
    email: 'jana@test.invalid', phone: '+420 777 123 456', note: 'Přijdeme čtyři', payment: 'hotove', price: 200, ...over,
  };
}

export const ADMIN = { id: 1, email: 'spravce@test.invalid', password: 'testovaci-heslo', name: 'Testovací správce' };

// ---------- Náhradní pošta ----------

type Service = 'oauth' | 'gmail' | 'resend';
type MailRequest = { service: Service; failed: boolean; authorization: string | null; body: string };
export type Mail = { from: string; to: string; subject: string; text: string };

const decode = (b64: string) => Buffer.from(b64, 'base64').toString('utf8');

export class MailBox {
  private url: string;
  constructor(url: string) { this.url = url; }

  /** Vyprázdní schránku; vyjmenované služby budou vracet chybu. */
  async reset(failing: Service[] = []) {
    await fetch(`${this.url}/__reset`, { method: 'POST', body: JSON.stringify({ failing }) });
  }
  async requests(): Promise<MailRequest[]> { return await (await fetch(`${this.url}/__requests`)).json() as MailRequest[]; }

  /** E-maily zákazníkům, které „odešly“ přes Gmail. */
  async customer(): Promise<Mail[]> {
    return (await this.requests()).filter((r) => r.service === 'gmail' && !r.failed).map((r) => {
      const mime = Buffer.from((JSON.parse(r.body) as { raw: string }).raw, 'base64url').toString('latin1');
      const [head, body] = mime.split('\r\n\r\n');
      const header = (name: string) => head.split('\r\n').find((l) => l.startsWith(`${name}: `))?.slice(name.length + 2) ?? '';
      return {
        from: header('From'), to: header('To'), text: decode(body),
        subject: header('Subject').replace(/=\?UTF-8\?B\?(.*?)\?=/g, (_, b: string) => decode(b)),
      };
    });
  }
  /** Upozornění správci přes Resend. */
  async alerts(): Promise<Mail[]> {
    return (await this.requests()).filter((r) => r.service === 'resend' && !r.failed).map((r) => {
      const d = JSON.parse(r.body) as { from: string; to: string[]; subject: string; text: string };
      return { ...d, to: d.to.join() };
    });
  }
}

// ---------- Vnější služby v prohlížeči ----------

const require = createRequire(import.meta.url);
const FONTS: [family: string, file: string][] = [
  ['Source Sans 3', '@fontsource-variable/source-sans-3/files/source-sans-3-SUB-wght-normal.woff2'],
  ['Source Serif 4', '@fontsource-variable/source-serif-4/files/source-serif-4-SUB-opsz-normal.woff2'],
  ['JetBrains Mono', '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-SUB-wght-normal.woff2'],
  ['Barlow Condensed', '@fontsource/barlow-condensed/files/barlow-condensed-SUB-600-normal.woff2'],
];
const SUBSETS: Record<string, string> = {
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215',
  'latin-ext': 'U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB',
};
const fontDir = (file: string) => {
  const pkg = file.split('/').slice(0, 2).join('/');
  return join(dirname(require.resolve(`${pkg}/package.json`)), file.slice(pkg.length + 1));
};
const FONT_CSS = FONTS.flatMap(([family], i) => Object.entries(SUBSETS).map(([sub, range]) =>
  `@font-face{font-family:"${family}";font-weight:200 900;src:url(https://fonts.gstatic.com/${i}/${sub}) format("woff2");unicode-range:${range}}`,
)).join('\n');

/** Písma dodá z balíčků, mapu nahradí prázdnou stránkou, vše ostatní mimo místní web zastaví. */
async function isolate(context: BrowserContext, blocked: string[]) {
  await context.route((url) => url.hostname !== HOST && url.protocol.startsWith('http'), (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: FONT_CSS });
    if (url.hostname === 'fonts.gstatic.com') {
      const [, i, sub] = url.pathname.split('/');
      return route.fulfill({
        contentType: 'font/woff2', headers: { 'Access-Control-Allow-Origin': '*' },
        body: readFileSync(fontDir(FONTS[Number(i)][1].replace('SUB', sub))),
      });
    }
    if (/(^|\.)mapy\.(com|cz)$/.test(url.hostname)) return route.fulfill({ contentType: 'text/html', body: '<p>Mapa</p>' });
    blocked.push(url.href);
    return route.abort();
  });
}

// ---------- Fixtures ----------

type Fixtures = {
  db: Db;
  mail: MailBox;
  /** API bez přihlášení. */
  api: APIRequestContext;
  /** API s cookie správce rezervací. */
  manager: APIRequestContext;
  /** API přihlášeného administrátora webu. */
  admin: APIRequestContext;
};

export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern
  baseURL: async ({}, provide, info) => { await provide(`http://${HOST}:${webPort(info.parallelIndex)}`); },
  // eslint-disable-next-line no-empty-pattern
  mail: [async ({}, provide, info) => {
    const mail = new MailBox(`http://${HOST}:${mailPort(info.parallelIndex)}`);
    await mail.reset();
    await provide(mail);
  }, { auto: true }],
  db: [async ({ baseURL }, provide) => {
    const db = new Db(baseURL!);
    await db.reset();
    await provide(db);
  }, { auto: true }],
  context: async ({ context }, provide) => {
    const blocked: string[] = [];
    await isolate(context, blocked);
    await context.clock.setFixedTime(NOW);
    await provide(context);
    expect(blocked, 'web volá neznámou vnější službu').toEqual([]);
  },
  api: async ({ playwright, baseURL }, provide) => {
    const ctx = await playwright.request.newContext({ baseURL });
    await provide(ctx);
    await ctx.dispose();
  },
  manager: async ({ playwright, baseURL }, provide) => {
    const ctx = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Cookie: 'sk_resv_admin=1' } });
    await provide(ctx);
    await ctx.dispose();
  },
  admin: async ({ playwright, baseURL, db }, provide) => {
    const ctx = await playwright.request.newContext({
      baseURL, extraHTTPHeaders: { Cookie: `sk_session=${await db.addSession()}` },
    });
    await provide(ctx);
    await ctx.dispose();
  },
});

/**
 * Známá závada: volá se až těsně před ověřením, které kvůli závadě neprojde. Kdyby selhala
 * už příprava testu, test se nahlásí jako rozbitý, ne jako očekávaná závada. Po opravě webu
 * začne test hlásit „Expected to fail, but passed“ — pak se volání smaže.
 */
export function knownDefect(description: string) {
  test.fail(true, description);
}

// ---------- Kroky v prohlížeči ----------

/**
 * Pozdrží odpověď s rezervacemi týdne od `from`. Vrácená funkce ji pustí a počká, až ji stránka zpracuje.
 */
export async function holdWeek(page: Page, from: string): Promise<() => Promise<void>> {
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const url = (u: URL) => u.pathname.startsWith('/api/reservations') && u.searchParams.get('from') === from;
  await page.route(url, async (route) => {
    await gate;
    await route.continue();
  });
  return async () => {
    const answered = page.waitForResponse((r) => url(new URL(r.url())));
    release();
    await (await answered).finished();
    await page.waitForTimeout(300);
  };
}

export async function openPage(page: Page, name: 'home' | 'onas' | 'tenis' | 'gym' | 'kontakt') {
  await page.goto(`/?page=${name}`);
  await expect(page.locator('.sk-header')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Záložka rezervace s načtenou obsazeností, blokacemi a nastavením. */
export async function openReservation(page: Page, activity: 'tenis' | 'gym' = 'tenis') {
  await openPage(page, activity);
  // Web si pamatuje záložku; přes Přehled se kalendář vždy načte znovu.
  await page.locator('.sk-subnav').getByText('Přehled').click();
  const loaded = ['/api/reservations?', '/api/blocked?', '/api/settings?']
    .map((u) => page.waitForResponse((r) => r.url().includes(u)));
  await page.locator('.sk-subnav').getByText(activity === 'tenis' ? 'Rezervace kurtu' : 'Rezervace vstupu').click();
  await Promise.all(loaded);
  await expect(page.locator('.sk-cal-grid')).toHaveAttribute('aria-busy', 'false');
}

/** Políčko veřejného kalendáře; den 0 = pondělí zobrazeného týdne. */
export const slot = (page: Page, dayIndex: number, hour: number) =>
  page.locator(`.sk-cal-grid [data-day="${dayIndex}"][data-hour="${hour}"]`);

/** Políčko kalendáře ve správě rezervací. */
export const adminSlot = (page: Page, dayIndex: number, hour: number) =>
  page.locator(`.sk-admin-cal-grid [data-day="${dayIndex}"][data-hour="${hour}"]`);

export const formField = (page: Page, label: string) =>
  page.locator('.skp-field').filter({ hasText: label }).locator('input, textarea');

export async function fillContact(page: Page, over: Partial<{ name: string; email: string; phone: string; note: string }> = {}) {
  const c = { name: 'Jana Testová', email: 'jana@test.invalid', phone: '+420 777 123 456', note: 'Přijdeme čtyři', ...over };
  await formField(page, 'Jméno a příjmení').fill(c.name);
  await formField(page, 'E-mail').fill(c.email);
  await formField(page, 'Telefon').fill(c.phone);
  await formField(page, 'Poznámka').fill(c.note);
}

export const next = (page: Page) => page.getByRole('button', { name: 'Pokračovat' });

/** Projde kroky 1–3 až před odeslání (čtvrtek 14–16 h). */
export async function toReview(page: Page, activity: 'tenis' | 'gym' = 'tenis') {
  await openReservation(page, activity);
  await slot(page, CT, 14).click();
  await slot(page, CT, 15).click();
  await next(page).click();
  await fillContact(page);
  await next(page).click();
  await expect(page.getByRole('heading', { name: 'Zkontrolujte rezervaci' })).toBeVisible();
}

export async function clickLogo(page: Page, times: number) {
  for (let i = 0; i < times; i++) await page.locator('.sk-logo-img').click();
}

/** Vstup do správy rezervací přes logo a otevření záložky Správa. */
export async function openManagement(page: Page, activity: 'tenis' | 'gym' = 'tenis') {
  await openPage(page, activity);
  await clickLogo(page, 5);
  await expect(page.locator('.sk-admin-chip')).toBeVisible();
  if (page.viewportSize()!.width > 640) {
    await page.locator('.sk-nav').getByText(activity === 'tenis' ? 'Tenis' : 'Posilovna', { exact: true }).click();
  } else {
    await page.getByLabel('Otevřít menu').click();
    await page.locator('.sk-mob-nav').getByText(activity === 'tenis' ? 'Tenis' : 'Posilovna', { exact: true }).click();
  }
  const loaded = ['/api/reservations/admin?', '/api/blocked?', '/api/settings?']
    .map((u) => page.waitForResponse((r) => r.url().includes(u)));
  await page.locator('.sk-subnav').getByText('Správa', { exact: true }).click();
  await Promise.all(loaded);
  await expect(page.locator('.sk-admin-cal-grid')).toHaveAttribute('aria-busy', 'false');
}

/** Otevře /admin s platným přihlášením. */
export async function openAdmin(page: Page, db: Db, baseURL: string, menu?: string) {
  await page.context().addCookies([{ name: 'sk_session', value: await db.addSession(), url: baseURL, httpOnly: true }]);
  await page.goto('/admin');
  await expect(page.locator('.cms-topbar')).toBeVisible();
  if (menu) await page.locator('.cms-sidebar').getByRole('button', { name: menu, exact: true }).click();
}

/** Otevře formulářové zobrazení stránky nebo globální sekce. */
export async function openForms(page: Page, db: Db, baseURL: string, menu = 'Domů') {
  await openAdmin(page, db, baseURL, menu);
  // Kontaktní údaje a E-maily živou editaci nemají, otevírají se rovnou jako formulář.
  if (menu !== 'Kontaktní údaje' && menu !== 'E-maily') {
    await page.getByRole('button', { name: 'Formulářové zobrazení' }).click();
  }
  await expect(page.locator('.cms-page-title')).toBeVisible();
}

/** Sekce formuláře podle nadpisu. */
export const zone = (page: Page, title: string) =>
  page.locator('.cms-zone').filter({ has: page.getByRole('heading', { name: title, exact: true }) });

export const canvas = (page: Page) => page.frameLocator('.cms-live-frame');
