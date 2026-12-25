import {
  test, expect, knownDefect, openPage, openReservation, openManagement, openAdmin, openForms, toReview, fillContact, clickLogo,
  slot, adminSlot, next, zone, day, iso, CT, PA, type Db,
} from './support/fixtures.ts';
import { layoutProblems } from './support/layout.ts';
import type { APIRequestContext, Page } from '@playwright/test';

type Ctx = { page: Page; db: Db; admin: APIRequestContext; baseURL: string };
type Screen = {
  name: string;
  open: (ctx: Ctx) => Promise<unknown>;
  /** Jen otevřené okno — stránku pod ním zakrývá záměrně. */
  root?: string;
  /** Zkontroluje i stránku uvnitř živé editace. */
  canvas?: boolean;
  widths?: number[];
};

const tab = (page: Page, name: string) => page.locator('.sk-subnav').getByText(name, { exact: true }).click();
const toForm = async (page: Page, activity: 'tenis' | 'gym' = 'tenis') => {
  await openReservation(page, activity);
  await slot(page, CT, 14).click();
  await next(page).click();
};

async function problemsOf(page: Page, screen: Screen): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready);
  const problems = await layoutProblems(page, screen.root);
  if (screen.canvas) {
    await expect(page.frameLocator('.cms-live-frame').locator('.sk-ed-text').first()).toBeVisible();
    const frame = page.frames().find((f) => f.url().includes('/admin/canvas'))!;
    problems.push(...(await layoutProblems(frame)).map((p) => `plátno ${p}`));
  }
  return problems;
}

async function managed({ page, db }: Ctx, activity: 'tenis' | 'gym' = 'tenis') {
  await db.addReservation({ activity, hours: [14, 15], name: 'Marie-Magdaléna Dlouhopříjmenná Novotná', email: 'marie.magdalena.dlouhoprijmenna@test.invalid' });
  await db.addReservation({ activity, hours: activity === 'gym' ? [14] : [9], name: 'Karel Potvrzený', confirmed_at: new Date().toISOString() });
  await db.addBlock({ activity, date: iso(day(PA)), hours: [10, 11], note: 'Oprava povrchu a výměna sítě' });
  await openManagement(page, activity);
}
async function withHistory({ db, admin }: Ctx) {
  const [hero] = await db.zone('home.hero');
  await admin.patch(`/api/admin/content/${hero.id}`, { data: { data: { ...hero.data, title: 'Jiný nadpis', subtitle: 'Jiný podtitulek' } } });
}

const SCREENS: Screen[] = [
  // Veřejný web
  { name: 'Úvod', open: ({ page }) => openPage(page, 'home') },
  { name: 'O nás', open: ({ page }) => openPage(page, 'onas') },
  { name: 'Kontakt', open: ({ page }) => openPage(page, 'kontakt') },
  { name: 'Tenis: Přehled', open: ({ page }) => openPage(page, 'tenis') },
  { name: 'Posilovna: Přehled', open: ({ page }) => openPage(page, 'gym') },
  { name: 'Tenis: Ceník', open: async ({ page }) => { await openPage(page, 'tenis'); await tab(page, 'Ceník'); } },
  { name: 'Posilovna: Ceník', open: async ({ page }) => { await openPage(page, 'gym'); await tab(page, 'Ceník'); } },
  { name: 'Mobilní menu', widths: [390], open: async ({ page }) => { await openPage(page, 'onas'); await page.getByLabel('Otevřít menu').click(); }, root: '.sk-mob-nav' },
  { name: 'Hlavička správce', open: async ({ page }) => { await openPage(page, 'home'); await clickLogo(page, 5); await expect(page.locator('.sk-admin-chip')).toBeVisible(); } },

  // Rezervace
  { name: 'Rezervace tenis, krok 1', open: async ({ page }) => { await openReservation(page); await slot(page, CT, 14).click(); } },
  { name: 'Rezervace posilovna, krok 1', open: async ({ page }) => { await openReservation(page, 'gym'); await slot(page, CT, 14).click(); } },
  { name: 'Rezervace, krok 2', open: async ({ page }) => { await toForm(page); await fillContact(page); } },
  { name: 'Rezervace, krok 2 s chybami', open: async ({ page }) => { await toForm(page, 'gym'); await fillContact(page, { name: '', email: '', phone: '1' }); await next(page).click(); } },
  { name: 'Provozní řád (okno)', root: '.skp-modal', open: async ({ page }) => { await toForm(page); await page.getByText('provozním řádem').click(); } },
  { name: 'Rezervace, krok 3', open: ({ page }) => toReview(page) },
  {
    name: 'Rezervace, závěr',
    open: async ({ page }) => {
      await toReview(page, 'gym');
      await page.getByRole('button', { name: 'Rezervovat', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Rezervace přijata' })).toBeVisible();
    },
  },
  { name: 'Rezervace mimo sezónu', open: async ({ page, db }) => { await db.setSeason('tenis', '07-01', '07-02'); await openReservation(page); await expect(page.locator('.skp-cal-season')).toBeVisible(); } },
  ...(['confirm', 'cancel'] as const).flatMap((action): Screen[] => {
    const name = `Stránka z e-mailu: ${action === 'confirm' ? 'potvrzení' : 'zrušení'}`;
    return [
      { name, open: async ({ page, db }) => {
        const { cancel_token } = await db.addReservation({ name: 'Marie-Magdaléna Dlouhopříjmenná Novotná' });
        await page.goto(`/api/reservations/${action}?token=${cancel_token}`);
        await expect(page.getByRole('button')).toBeVisible();
      } },
      { name: `${name}, neznámý odkaz`, open: ({ page }) => page.goto(`/api/reservations/${action}?token=neznamy`) },
    ];
  }),

  // Správa rezervací
  { name: 'Správa rezervací: tenis', open: (ctx) => managed(ctx) },
  { name: 'Správa rezervací: posilovna', open: (ctx) => managed(ctx, 'gym') },
  { name: 'Správa: detail rezervace', root: '.sk-admin-popup', open: async (ctx) => { await managed(ctx); await ctx.page.locator('.sk-admin-table').getByText('Marie-Magdaléna').first().click(); } },
  { name: 'Správa: úprava údajů', root: '.sk-admin-popup', open: async (ctx) => {
    await managed(ctx);
    await ctx.page.locator('.sk-admin-table').getByText('Marie-Magdaléna').first().click();
    for (const t of ['Upravit jméno', 'Upravit e-mail', 'Upravit telefon']) await ctx.page.getByTitle(t).click();
  } },
  { name: 'Správa: víc rezervací v hodině', root: '.sk-admin-popup', open: async (ctx) => { await managed(ctx, 'gym'); await adminSlot(ctx.page, CT, 14).getByLabel('Zobrazit rezervace').click(); } },
  { name: 'Správa: přidání rezervace', root: '.sk-admin-popup', open: async (ctx) => {
    await managed(ctx);
    await adminSlot(ctx.page, CT, 18).click();
    await ctx.page.locator('.sk-admin-actions').getByRole('button', { name: 'Přidat rezervaci' }).click();
  } },
  { name: 'Správa: blokování', root: '.sk-admin-popup', open: async (ctx) => { await managed(ctx); await ctx.page.locator('.sk-admin-block-item').click(); } },
  { name: 'Správa: nastavení', root: '.sk-admin-popup', open: async (ctx) => { await managed(ctx); await ctx.page.getByTitle('Nastavení').click(); } },

  // Administrace webu
  { name: 'Administrace: přihlášení', open: async ({ page }) => { await page.goto('/admin'); await expect(page.getByRole('button', { name: 'Přihlásit se' })).toBeVisible(); } },
  { name: 'Administrace: živá editace', canvas: true, open: ({ page, db, baseURL }) => openAdmin(page, db, baseURL) },
  { name: 'Administrace: živá editace rezervace', canvas: true, open: ({ page, db, baseURL }) => openAdmin(page, db, baseURL, 'Rezervace — texty') },
  ...['Domů', 'O nás', 'Tenis', 'Posilovna', 'Kontakt', 'Logo a menu', 'Kontaktní údaje', 'Patička', 'E-maily', 'Rezervace — texty']
    .map((menu): Screen => ({ name: `Administrace: formulář ${menu}`, open: ({ page, db, baseURL }) => openForms(page, db, baseURL, menu) })),
  { name: 'Administrace: okno úpravy s obrázkem', root: '.cms-modal', open: async ({ page, db, baseURL }) => {
    await openForms(page, db, baseURL, 'Domů');
    await zone(page, 'Hero').getByRole('button', { name: 'Upravit' }).click();
  } },
  { name: 'Administrace: okno kontaktních údajů', root: '.cms-modal', open: async ({ page, db, baseURL }) => {
    await openForms(page, db, baseURL, 'Kontaktní údaje');
    await page.getByRole('button', { name: 'Upravit' }).click();
  } },
  { name: 'Administrace: Knihovna médií', open: async ({ page, db, admin, baseURL }) => {
    for (const name of ['foto.png', 'velmi-dlouhy-nazev-souboru-z-letniho-turnaje-2026.png']) {
      await admin.post('/api/admin/media', { multipart: { file: { name, mimeType: 'image/png', buffer: Buffer.from('x') } } });
    }
    await openAdmin(page, db, baseURL, 'Knihovna médií');
    await expect(page.locator('.cms-media-item')).toHaveCount(2);
  } },
  { name: 'Administrace: Historie změn', open: async (ctx) => {
    await withHistory(ctx);
    await openAdmin(ctx.page, ctx.db, ctx.baseURL, 'Historie změn');
    await expect(ctx.page.locator('.cms-zone-item')).toHaveCount(2);
  } },
  { name: 'Administrace: okno obnovení', root: '.cms-modal', open: async (ctx) => {
    await withHistory(ctx);
    await openAdmin(ctx.page, ctx.db, ctx.baseURL, 'Historie změn');
    await ctx.page.getByRole('button', { name: 'Obnovit', exact: true }).click();
  } },
  { name: 'Administrace: Uživatelé', open: async ({ page, db, admin, baseURL }) => {
    await admin.post('/api/admin/users', { data: { email: 'druhy@test.invalid', password: 'druhe-heslo', name: 'Druhý' } });
    await openAdmin(page, db, baseURL, 'Uživatelé');
    await expect(page.locator('.cms-zone-item')).toHaveCount(2);
  } },
  { name: 'Administrace: Náhled', root: '.cms-preview-overlay', open: async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL);
    await page.getByRole('button', { name: 'Náhled' }).click();
    await expect(page.frameLocator('.cms-preview-frame').locator('.sk-header')).toBeVisible();
  } },
];

/**
 * Známé závady zobrazení. Hlavní test vynechá jen přesně popsané problémy, takže nová chyba na téže obrazovce neprojde.
 * Dvě šířky = Windows|Linux (GitHub Actions): pole formulářů mají systémové písmo, a tím i jinou šířku.
 * Každá závada má navíc vlastní test: až se opraví, ohlásí se a řádek odsud zmizí.
 */
type Defect = { widths: number[]; screens: RegExp; problems: RegExp; text: string };
const SUMMARY = 'Souhrn rezervace|Kurt 1 · antuka|Posilovna · vstup|Datum|Čt|31\\. 12\\.|Čas|14:00 – 15:00|Délka|1|hodina|Míst|Sazba|100 Kč / h|Jednorázový vstup|Celkem|100|Kč|Pokračovat|Zatím nemáte vybraný termín\\.|Klikněte na volné hodiny v kalendáři\\.';
const DEFECTS: Defect[] = [
  { widths: [768], screens: /^(Hlavička správce|Správa rezervací: .*)$/, problems: /^překryv: O nás × Správce$/, text: 'Štítek „Správce“ zakrývá „O nás“.' },
  { widths: [768], screens: /^Rezervace ((tenis|posilovna), krok 1|mimo sezónu)$/, problems: new RegExp(`^(přetéká: stránka má 1100 .*|mimo: Pokračovat|oříznuto: (${SUMMARY}))$`), text: 'Stránka je široká 1100 bodů, souhrn a „Pokračovat“ jsou mimo obrazovku.' },
  { widths: [768], screens: /^Rezervace, krok 2/, problems: new RegExp(`^(přetéká: stránka má (876|892) .*|mimo: Pokračovat|oříznuto: (${SUMMARY}|Vyplňte prosím všechna povinná pole\\.))$`), text: 'Stránka je široká 876 bodů, souhrn a „Pokračovat“ jsou uříznuté.' },
  { widths: [768], screens: /^Provozní řád \(okno\)$/, problems: /^přetéká: stránka má (876|892) /, text: 'Pod oknem provozního řádu přetéká stránka kroku 2.' },
  { widths: [390], screens: /^Správa: detail rezervace$/, problems: /^mimo: Upravit e-mail$/, text: 'Dlouhý e-mail odsune tlačítko „Upravit e-mail“ mimo okno.' },
  { widths: [768, 1440], screens: /^Správa: detail rezervace$/, problems: /^vyčnívá: Upravit e-mail$/, text: 'Dlouhý e-mail vysune tlačítko „Upravit e-mail“ z rámečku.' },
  { widths: [390, 768], screens: /^Administrace: živá editace/, problems: /^popisek: .*(Desktop|Mobil|Tenis|Posilovna|Formulářové zobrazení)$/, text: 'Popisky tlačítek lišty vytékají z rámečků.' },
  { widths: [1440], screens: /^Administrace: živá editace rezervace$/, problems: /^popisek: .*(Desktop|Mobil|Tenis|Posilovna|Formulářové zobrazení)$/, text: 'Popisky tlačítek lišty vytékají z rámečků.' },
  { widths: [390], screens: /^Administrace: živá editace rezervace$/, problems: /^(přetéká: stránka má (548|549) .*|mimo: .*Formulářové zobrazení|oříznuto: (Panelem dole.*|.*Formulářové zobrazení))$/, text: 'Stránka je široká 548 bodů, „Formulářové zobrazení“ je mimo obrazovku.' },
  { widths: [390], screens: /^Administrace: živá editace rezervace$/, problems: /^plátno /, text: 'Plátno je vysoké jen 150 bodů, panel kroků se do něj nevejde a obsah zakrývá.' },
  { widths: [768], screens: /^Administrace: živá editace rezervace$/, problems: /^plátno zakryto: Pokračovat$/, text: 'Panel kroků zakrývá „Pokračovat“ i na konci stránky.' },
  { widths: [768], screens: /^Administrace: živá editace rezervace$/, problems: /^vyčnívá: .*Formulářové zobrazení$/, text: '„Formulářové zobrazení“ vyčnívá z lišty.' },
  { widths: [390], screens: /^Administrace: (?!přihlášení|okno|Náhled)/, problems: /^oříznuto: Správa webu · Sokol Kramolna$/, text: 'Nadpis v horní liště je uříznutý.' },
  { widths: [390], screens: /^Administrace: okno úpravy s obrázkem$/, problems: /^vyčnívá: Vybrat…$/, text: 'Tlačítko „Vybrat…“ vyčnívá za ostatní pole.' },
  { widths: [390, 768, 1440], screens: /^Administrace: okno kontaktních údajů$/, problems: /^vyčnívá: (Po – Pá|So – Ne|8:00 – 21:00|9:00 – 20:00|Řádek platí pro víkend.*|🗑)$/, text: 'Řádky provozní doby přesahují okno, „Víkend“ a mazání nejsou vidět.' },
  { widths: [768], screens: /^Administrace: Uživatelé$/, problems: /^(přetéká: stránka má (979|1003) .*|mimo: (Heslo \(min\. 8 znaků\)|Přidat)|oříznuto: Přidat)$/, text: 'Stránka je široká 979 bodů, heslo a „Přidat“ jsou mimo kartu.' },
  { widths: [390], screens: /^Administrace: Náhled$/, problems: /^popisek: .*(Desktop|Mobil|Obnovit|Zavřít náhled)$/, text: 'Popisky tlačítek náhledu vytékají z rámečků.' },
];

for (const width of [390, 768, 1440]) {
  test.describe(`Zobrazení při šířce ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 1000 } });
    for (const screen of SCREENS.filter((s) => !s.widths || s.widths.includes(width))) {
      const known = DEFECTS.filter((d) => d.widths.includes(width) && d.screens.test(screen.name));

      test(`Zobrazení ${width}: ${screen.name}`, async ({ page, db, admin, baseURL }) => {
        await screen.open({ page, db, admin, baseURL: baseURL! });
        const problems = await problemsOf(page, screen);
        expect(problems.filter((p) => !known.some((d) => d.problems.test(p)))).toEqual([]);
      });

      for (const defect of known) {
        test(`Závada ${width}: ${screen.name} – ${defect.text}`, async ({ page, db, admin, baseURL }) => {
          await screen.open({ page, db, admin, baseURL: baseURL! });
          const problems = (await problemsOf(page, screen)).filter((p) => defect.problems.test(p));
          knownDefect(defect.text);
          expect(problems).toEqual([]);
        });
      }
    }
  });
}

test.describe('Dotykové zařízení široké 768 bodů', () => {
  test.use({ viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true });

  test('Závada 768 dotyk: Náhled otevřený z Uživatelů – „Zavřít náhled“ je mimo obrazovku', async ({ page, db, baseURL }) => {
    await openAdmin(page, db, baseURL!, 'Uživatelé');
    // Teprve načtený seznam stránku roztáhne.
    await expect(page.locator('.cms-zone-item')).toHaveCount(1);
    await page.getByRole('button', { name: 'Náhled' }).click();
    const box = await page.getByRole('button', { name: 'Zavřít náhled' }).boundingBox();
    const screenWidth = await page.evaluate(() => visualViewport!.width);
    knownDefect('Po otevření náhledu z Uživatelů je „Zavřít náhled“ mimo obrazovku.');
    expect(box!.x + box!.width).toBeLessThanOrEqual(screenWidth);
  });
});
