import {
  test, expect, holdWeek, openPage, openReservation, slot, next, formField, fillContact, toReview, reservation, minutesAgo,
  day, iso, dm, dmy, dow, ST, CT, PA, SO,
} from './support/fixtures.ts';
import type { Page } from '@playwright/test';

const summary = (page: Page) => page.locator('.skp-summary');
const selected = (page: Page) => page.locator('.sk-cal-slot.sel');
const reserve = (page: Page) => page.getByRole('button', { name: 'Rezervovat', exact: true });

test.describe('A03 Výběr termínu', () => {
  test('A03 sousední hodiny se spojí a souhrn ukáže datum, čas, délku a cenu', async ({ page }) => {
    await openReservation(page);
    for (const h of [14, 15, 16]) await slot(page, CT, h).click();
    await expect(summary(page)).toContainText(`${dow(day(CT))} ${dm(day(CT))}`);
    await expect(summary(page)).toContainText('14:00 – 17:00');
    await expect(summary(page)).toContainText('3 hodiny');
    await expect(summary(page)).toContainText('300 Kč');
  });

  test('A03 krajní hodina se odebere, prostřední zůstane, klik jinam začne nový výběr', async ({ page }) => {
    await openReservation(page);
    for (const h of [14, 15, 16]) await slot(page, CT, h).click();
    await slot(page, CT, 15).click();
    await expect(selected(page)).toHaveCount(3);
    await slot(page, CT, 16).click();
    await expect(summary(page)).toContainText('14:00 – 16:00');
    await slot(page, CT, 18).click();
    await expect(selected(page)).toHaveCount(1);
    await expect(summary(page)).toContainText('18:00 – 19:00');
    await slot(page, PA, 9).click();
    await expect(selected(page)).toHaveCount(1);
    await expect(summary(page)).toContainText(dm(day(PA)));
  });

  test('A03 bez výběru je Pokračovat neaktivní', async ({ page }) => {
    await openReservation(page);
    await expect(next(page)).toBeDisabled();
    await slot(page, CT, 14).click();
    await expect(next(page)).toBeEnabled();
    await slot(page, CT, 14).click();
    await expect(next(page)).toBeDisabled();
  });

  test('A03 kalendář nabízí tento týden a tři další', async ({ page }) => {
    await openReservation(page);
    const range = page.locator('.skp-weeknav .range');
    const [prev, , forward] = await page.locator('.skp-weeknav button').all();
    await expect(range).toHaveText(`${dm(day(0))} – ${dmy(day(6))}`);
    await expect(prev).toBeDisabled();
    for (let i = 1; i <= 3; i++) {
      await forward.click();
      await expect(range).toHaveText(`${dm(day(7 * i))} – ${dmy(day(7 * i + 6))}`);
    }
    await expect(forward).toBeDisabled();
    await page.getByRole('button', { name: 'Dnes' }).click();
    await expect(range).toHaveText(`${dm(day(0))} – ${dmy(day(6))}`);
  });

  test('A03 rezervaci lze založit i v dalším týdnu', async ({ page, db }) => {
    await openReservation(page);
    await page.locator('.skp-weeknav button').last().click();
    await slot(page, 0, 9).click();
    await next(page).click();
    await fillContact(page);
    await next(page).click();
    await reserve(page).click();
    await expect(page.getByRole('heading', { name: 'Rezervace přijata' })).toBeVisible();
    expect(await db.reservations()).toMatchObject([{ date: iso(day(7)), hours: [9] }]);
  });

  test('A03 na obsazenou, minulou a blokovanou hodinu nejde kliknout', async ({ page, db }) => {
    await db.addReservation({ hours: [14] });
    await db.addBlock({ date: iso(day(PA)), hours: [10], note: 'Oprava kurtu', note_public: 1 });
    await db.addBlock({ type: 'recurring', date: null, dow: 6, note: 'Tajný důvod' });
    await openReservation(page);
    const cells = [
      { cell: slot(page, CT, 14), state: /busy/, title: /Obsazeno/ },
      { cell: slot(page, ST, 9), state: /past/, title: /Již proběhlo/ },
      { cell: slot(page, 0, 20), state: /past/, title: /Již proběhlo/ },
      { cell: slot(page, PA, 10), state: /blocked/, title: /Oprava kurtu/ },
      { cell: slot(page, SO, 12), state: /blocked/, title: /Nedostupné/ },
    ];
    for (const { cell, state, title } of cells) {
      await expect(cell).toHaveClass(state);
      await expect(cell).toHaveAttribute('title', title);
      await cell.click();
      await expect(selected(page)).toHaveCount(0);
    }
    await expect(page.locator('body')).not.toContainText('Tajný důvod');
    await expect(next(page)).toBeDisabled();
  });

  test('A03 opožděná odpověď předchozího týdne neuvolní obsazený termín', async ({ page, db }) => {
    await db.addReservation({ date: iso(day(7 + CT)), hours: [14] });
    await openReservation(page);
    const release = await holdWeek(page, iso(day(14)));
    const [back, , forward] = await page.locator('.skp-weeknav button').all();
    await forward.click();
    await expect(slot(page, CT, 14)).toHaveClass(/busy/);
    await forward.click();
    // Druhé načtení zobrazeného týdne musí skončit dřív než to pozdržené, jinak by závadu zakrylo.
    const reloaded = page.waitForResponse((r) => r.url().includes(`from=${iso(day(7))}`));
    await back.click();
    await (await reloaded).finished();
    await expect(slot(page, CT, 14)).toHaveClass(/busy/);
    await release();
    await expect(slot(page, CT, 14)).toHaveClass(/busy/, { timeout: 1500 });
  });

  test('A03 posilovna: počet míst 1–15 násobí cenu', async ({ page }) => {
    await openReservation(page, 'gym');
    const minus = page.getByRole('button', { name: '−', exact: true });
    const plus = page.getByRole('button', { name: '+', exact: true });
    await expect(minus).toBeDisabled();
    await slot(page, CT, 14).click();
    await slot(page, CT, 15).click();
    await plus.click();
    await plus.click();
    await expect(summary(page)).toContainText('600 Kč');
    for (let i = 3; i < 15; i++) await plus.click();
    await expect(page.locator('.skp-spots-val')).toHaveText('15');
    await expect(plus).toBeDisabled();
    await expect(summary(page)).toContainText('3000 Kč');
  });

  test('A03 posilovna: kalendář ukáže volná místa a plnou hodinu nenabídne', async ({ page, db }) => {
    await db.addReservation({ activity: 'gym', hours: [14], spots: 12 });
    await db.addReservation({ activity: 'gym', hours: [15], spots: 15 });
    await openReservation(page, 'gym');
    await expect(slot(page, CT, 13)).toHaveText('15');
    await expect(slot(page, CT, 14)).toHaveText('3');
    await expect(slot(page, CT, 15)).toHaveClass(/full/);
    await slot(page, CT, 15).click();
    await expect(selected(page)).toHaveCount(0);

    // Čtvrté místo se do 14 h už nevejde: výběr se zruší a hodina je plná.
    await slot(page, CT, 14).click();
    const plus = page.getByRole('button', { name: '+', exact: true });
    await plus.click();
    await plus.click();
    await expect(selected(page)).toHaveCount(1);
    await plus.click();
    await expect(selected(page)).toHaveCount(0);
    await expect(slot(page, CT, 14)).toHaveClass(/full/);
  });
});

test.describe('A03 Kalendář podle sezóny a otevírací doby', () => {
  test('A03 kalendář nabízí jen otevírací dobu, zavřenou hodinu nejde vybrat', async ({ page }) => {
    await openReservation(page);
    await expect(slot(page, CT, 7)).toHaveCount(0);
    await expect(slot(page, CT, 21)).toHaveCount(0);
    for (const [d, h, state] of [[CT, 8, /free/], [CT, 20, /free/], [SO, 8, /closed/], [SO, 9, /free/], [SO, 19, /free/], [SO, 20, /closed/]] as const) {
      await expect(slot(page, d, h)).toHaveClass(state);
    }
    await expect(slot(page, SO, 8)).toHaveAttribute('title', /Zavřeno/);
    await slot(page, SO, 8).click();
    await expect(selected(page)).toHaveCount(0);
    await openReservation(page, 'gym');
    await expect(slot(page, CT, 6)).toHaveClass(/free/);
    await expect(slot(page, CT, 21)).toHaveClass(/free/);
    await expect(slot(page, SO, 7)).toHaveClass(/closed/);
  });

  test('A03 mimo sezónu je kalendář zavřený a řekne proč', async ({ page, db }) => {
    const notice = page.locator('.skp-cal-season');
    await openReservation(page);
    await expect(notice).toHaveCount(0);
    const last = iso(day(CT)).slice(5);
    await db.setSeason('tenis', last, last);
    await openReservation(page);
    await expect(notice).toHaveText(`Sezóna: ${dm(day(CT))} – ${dm(day(CT))} Mimo ni rezervovat nejde.`);
    await expect(slot(page, CT, 14)).toHaveClass(/free/);
    await expect(slot(page, PA, 14)).toHaveClass(/closed/);
    await expect(slot(page, PA, 14)).toHaveAttribute('title', /Mimo sezónu/);
    await slot(page, PA, 14).click();
    await expect(selected(page)).toHaveCount(0);
  });

  test('A03 nepotvrzená rezervace drží termín 60 minut, potvrzená trvale', async ({ page, api, db }) => {
    await db.addReservation({ hours: [14], created_at: minutesAgo(58) });
    await db.addReservation({ hours: [16], created_at: minutesAgo(61) });
    await db.addReservation({ hours: [18], created_at: minutesAgo(61), confirmed_at: minutesAgo(30) });
    await openReservation(page);
    await expect(slot(page, CT, 14)).toHaveClass(/busy/);
    await expect(slot(page, CT, 16)).toHaveClass(/free/);
    await expect(slot(page, CT, 18)).toHaveClass(/busy/);
    const status = async (h: number) => (await api.post('/api/reservations', { data: reservation({ hours: [h] }) })).status();
    expect([await status(14), await status(16), await status(18)]).toEqual([409, 201, 409]);
  });
});

test.describe('A04 Odeslání rezervace', () => {
  test('A04 vyplněná rezervace se uloží se všemi údaji', async ({ page, db }) => {
    await openReservation(page);
    await slot(page, CT, 14).click();
    await slot(page, CT, 15).click();
    await next(page).click();
    await fillContact(page);
    await page.getByRole('radio', { name: 'Převodem' }).check();
    await next(page).click();
    const review = page.locator('.skp-review-card');
    for (const text of [`${dow(day(CT))} ${dmy(day(CT))}`, '14:00 – 16:00 · 2 h', 'Jana Testová', 'jana@test.invalid',
      '+420 777 123 456', 'Přijdeme čtyři', 'Převodem na účet Sokola', '200 Kč']) {
      await expect(review).toContainText(text);
    }
    await reserve(page).click();
    await expect(page.getByRole('heading', { name: 'Rezervace přijata' })).toBeVisible();
    const detail = page.locator('.skp-success-detail');
    await expect(detail).toContainText(dmy(day(CT)));
    await expect(detail).toContainText('14:00 – 16:00');
    await expect(detail).toContainText('200 Kč');
    const rows = await db.reservations();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ...reservation({ payment: 'prevod' }), confirmed_at: null });
    expect(rows[0].cancel_token).toBeTruthy();
  });

  test('A04 posilovna: uloží se počet míst a cena za všechna místa', async ({ page, db }) => {
    await openReservation(page, 'gym');
    await page.getByRole('button', { name: '+', exact: true }).click();
    await slot(page, CT, 14).click();
    await next(page).click();
    await fillContact(page);
    await next(page).click();
    await reserve(page).click();
    await expect(page.locator('.skp-success-detail')).toContainText('200 Kč');
    expect(await db.reservations()).toMatchObject([{ activity: 'gym', hours: [14], spots: 2, price: 200 }]);
  });

  const VARIANTS = [
    { verification: true, sent: true, title: 'Zkontrolujte e-mail a potvrďte rezervaci', confirmed: false },
    { verification: true, sent: false, title: 'Rezervace je potvrzena automaticky', confirmed: true },
    { verification: false, sent: true, title: 'Potvrzení bylo odesláno na e-mail', note: 'zrušit odkazem v e-mailu', confirmed: true },
    { verification: false, sent: false, title: 'Rezervace je potvrzena', confirmed: true },
  ];
  for (const v of VARIANTS) {
    test(`A04 ověřování ${v.verification ? 'zapnuto' : 'vypnuto'}, e-mail ${v.sent ? 'odešel' : 'selhal'}: správný text i stav`, async ({ page, db, mail }) => {
      await db.setVerification('tenis', v.verification);
      await mail.reset(v.sent ? [] : ['gmail']);
      await toReview(page);
      await reserve(page).click();
      await expect(page.locator('.skp-email-confirm-title')).toHaveText(v.title);
      await expect(page.locator('.skp-email-confirm-addr')).toHaveText('jana@test.invalid');
      await expect(page.locator('.skp-hold')).toHaveCount(v.verification && v.sent ? 1 : 0);
      if (v.note) await expect(page.locator('.skp-email-confirm-note')).toContainText(v.note);
      await expect.poll(async () => (await db.reservations()).map((r) => r.confirmed_at !== null)).toEqual([v.confirmed]);
    });
  }

  test('A04 lhůtu 60 minut uvádí souhrn před odesláním, závěr i e-mail', async ({ page, mail }) => {
    const notice = 'Rezervaci potvrďte odkazem v e-mailu do 60 minut, potom se termín uvolní.';
    await toReview(page);
    await expect(page.locator('.skp-hold')).toHaveText(notice);
    await reserve(page).click();
    const final = page.locator('.skp-email-confirm .skp-hold');
    await expect(final).toHaveText(notice);
    // Karta má tmavé pozadí: lhůta musí mít stejnou (světlou) barvu jako text pod ní.
    const color = (selector: string) => page.locator(selector).evaluate((el) => getComputedStyle(el).color);
    expect(await color('.skp-email-confirm .skp-hold')).toBe(await color('.skp-email-confirm-note'));
    expect((await mail.customer())[0].text).toContain('(do 60 minut, potom se termín uvolní)');
  });

  test('A04 důvod odmítnutí serverem se zákazníkovi ukáže', async ({ page, db }) => {
    await toReview(page);
    await db.addBlock({ hours: [15] });
    await reserve(page).click();
    await expect(page.getByText('Vybraný termín je blokovaný. Vyberte prosím jiný čas.')).toBeVisible();
    const other = iso(day(PA)).slice(5);
    await db.setSeason('tenis', other, other);
    await reserve(page).click();
    await expect(page.getByText('Vybraný termín je mimo sezónu.')).toBeVisible();
    expect(await db.reservations()).toEqual([]);
  });

  const INVALID = [
    { name: 'prázdné jméno', fields: { name: '' }, message: 'Zadejte jméno (alespoň 2 znaky).' },
    { name: 'jednopísmenné jméno', fields: { name: 'J' }, message: 'Zadejte jméno (alespoň 2 znaky).' },
    { name: 'prázdný e-mail', fields: { email: '' }, message: 'Zadejte platný e-mail.' },
    { name: 'neplatný e-mail', fields: { email: 'jana@test' }, message: 'Zadejte platný e-mail.' },
    { name: 'krátký telefon', fields: { phone: '123' }, message: 'Zadejte platné tel. číslo (min. 9 číslic).' },
  ];
  for (const { name, fields, message } of INVALID) {
    test(`A04 formulář nepustí dál: ${name}`, async ({ page }) => {
      await openReservation(page);
      await slot(page, CT, 14).click();
      await next(page).click();
      await fillContact(page, fields);
      await next(page).click();
      await expect(page.getByText(message)).toBeVisible();
      await expect(page.getByText('Vyplňte prosím všechna povinná pole.')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Vaše údaje' })).toBeVisible();
      await fillContact(page);
      await next(page).click();
      await expect(page.getByRole('heading', { name: 'Zkontrolujte rezervaci' })).toBeVisible();
    });
  }

  test('A04 telefon a poznámka jsou nepovinné', async ({ page, db }) => {
    await openReservation(page);
    await slot(page, CT, 14).click();
    await next(page).click();
    await fillContact(page, { phone: '', note: '' });
    await next(page).click();
    await reserve(page).click();
    await expect(page.getByRole('heading', { name: 'Rezervace přijata' })).toBeVisible();
    expect(await db.reservations()).toMatchObject([{ phone: '', note: '' }]);
  });

  test('A04 termín mezitím obsadil někdo jiný', async ({ page, db }) => {
    await toReview(page);
    await db.addReservation({ hours: [15], name: 'Rychlejší' });
    await reserve(page).click();
    await expect(page.getByText('Vybraný termín byl mezitím obsazen. Vyberte prosím jiný čas.')).toBeVisible();
    expect((await db.reservations()).map((r) => r.name)).toEqual(['Rychlejší']);
  });

  test('A04 při výpadku spojení se ukáže chyba a odeslání jde zopakovat', async ({ page, db }) => {
    await toReview(page);
    await page.route('**/api/reservations', (r) => r.abort());
    await reserve(page).click();
    await expect(page.getByText('Nepodařilo se odeslat rezervaci. Zkuste to prosím znovu.')).toBeVisible();
    await page.unroute('**/api/reservations');
    await reserve(page).click();
    await expect(page.getByRole('heading', { name: 'Rezervace přijata' })).toBeVisible();
    expect(await db.reservations()).toHaveLength(1);
  });

  test('A04 kontakt se předvyplní při příští návštěvě, poznámka ne', async ({ page }) => {
    await toReview(page);
    await reserve(page).click();
    await expect(page.getByRole('heading', { name: 'Rezervace přijata' })).toBeVisible();
    await openReservation(page);
    await slot(page, PA, 9).click();
    await next(page).click();
    await expect(formField(page, 'Jméno a příjmení')).toHaveValue('Jana Testová');
    await expect(formField(page, 'E-mail')).toHaveValue('jana@test.invalid');
    await expect(formField(page, 'Telefon')).toHaveValue('+420 777 123 456');
    await expect(formField(page, 'Poznámka')).toHaveValue('');
  });

  test('A04 ze souhrnu se lze vrátit a údaje změnit', async ({ page }) => {
    await toReview(page);
    await page.getByRole('button', { name: 'Změnit' }).nth(1).click();
    await formField(page, 'Jméno a příjmení').fill('Petr Nový');
    await next(page).click();
    await expect(page.locator('.skp-review-card')).toContainText('Petr Nový');
    await page.getByRole('button', { name: 'Změnit' }).first().click();
    await expect(selected(page)).toHaveCount(2);
  });
});

test.describe('A05 Provozní řád', () => {
  test('A05 okno zavře tlačítko, křížek i kliknutí mimo', async ({ page }) => {
    await openReservation(page);
    await slot(page, CT, 14).click();
    await next(page).click();
    const modal = page.locator('.skp-modal');
    const close = [
      () => modal.getByRole('button', { name: 'Zavřít' }).last().click(),
      () => modal.locator('.skp-modal-close').click(),
      () => page.locator('.skp-modal-overlay').click({ position: { x: 5, y: 5 } }),
    ];
    for (const action of close) {
      await page.getByText('provozním řádem').click();
      await expect(modal.getByRole('heading', { name: 'Provozní řád tenisového kurtu' })).toBeVisible();
      await expect(modal).toContainText('Klíče a bezpečnost');
      await action();
      await expect(modal).toBeHidden();
    }
  });
});

test.describe('A06 Po dokončení rezervace', () => {
  test.beforeEach(async ({ page }) => {
    await toReview(page);
    await reserve(page).click();
    await expect(page.getByRole('heading', { name: 'Rezervace přijata' })).toBeVisible();
  });

  test('A06 Hotovo vrátí na Přehled', async ({ page }) => {
    await page.getByRole('button', { name: 'Hotovo' }).click();
    await expect(page.locator('.sk-subnav .is-active')).toHaveText('Přehled');
  });

  test('A06 Nová rezervace začne od začátku a ponechá jen kontakt', async ({ page }) => {
    await page.getByRole('button', { name: 'Nová rezervace' }).click();
    await expect(selected(page)).toHaveCount(0);
    await expect(slot(page, CT, 14)).toHaveClass(/busy/);
    await slot(page, PA, 9).click();
    await next(page).click();
    await expect(formField(page, 'Jméno a příjmení')).toHaveValue('Jana Testová');
    await expect(formField(page, 'Poznámka')).toHaveValue('');
  });
});

test('A03 otevření rezervace tlačítkem na Přehledu', async ({ page }) => {
  await openPage(page, 'tenis');
  await page.getByRole('button', { name: 'Rezervovat kurt' }).click();
  await expect(page.locator('.sk-cal-grid')).toBeVisible();
});
