import {
  test, expect, knownDefect, NOW, openPage, openManagement, openReservation, clickLogo, holdWeek, slot, adminSlot, reservation, minutesAgo,
  day, iso, dm, dmy, dow, CT, PA, SO,
} from './support/fixtures.ts';
import type { Page } from '@playwright/test';

const popup = (page: Page) => page.locator('.sk-admin-popup');
const rows = (page: Page) => page.locator('.sk-admin-table tbody tr');
const blocks = (page: Page) => page.locator('.sk-admin-block-item');
const manageTab = (page: Page) => page.locator('.sk-subnav').getByText('Správa', { exact: true });
const field = (page: Page, label: string) => popup(page).locator('.sk-admin-add-field').filter({ hasText: label });
const confirmed = new Date().toISOString();

/** Zachytí hlášky alert() a zavře je. */
function alerts(page: Page): string[] {
  const list: string[] = [];
  page.on('dialog', (d) => { list.push(d.message()); void d.accept(); });
  return list;
}

/** Dozvěděl se uživatel o chybě — ať už hláškou, nebo textem na stránce? */
const errorShown = async (page: Page, dialogs: string[]) =>
  dialogs.length > 0 || await page.getByText(/nepodařilo|chyba|nezdařil|selhal/i).count() > 0;

test.describe('A10 Vstup do správy rezervací', () => {
  test('A10 pět kliknutí na logo ukáže štítek a záložku Správa', async ({ page, context }) => {
    await openPage(page, 'tenis');
    await expect(manageTab(page)).toHaveCount(0);
    await clickLogo(page, 5);
    await expect(page.locator('.sk-admin-chip')).toHaveText('Správce');
    await manageTab(page).click();
    await expect(page.getByRole('heading', { name: 'Seznam rezervací' })).toBeVisible();
    // Cookie platí jen do zavření prohlížeče a skript ji nepřečte.
    const cookie = (await context.cookies(`${new URL(page.url()).origin}/api/`)).find((c) => c.name === 'sk_resv_admin');
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', expires: -1 });
  });

  test('A10 čtyři nebo pomalá kliknutí nic neudělají', async ({ page, context }) => {
    let requests = 0;
    page.on('request', (r) => { if (r.url().includes('admin-session')) requests++; });
    await openPage(page, 'tenis');
    await clickLogo(page, 4);
    await context.clock.setFixedTime(new Date(NOW.getTime() + 5_000));
    for (let i = 0; i < 6; i++) {
      await clickLogo(page, 1);
      await context.clock.setFixedTime(new Date(NOW.getTime() + 5_000 + (i + 1) * 600));
    }
    await expect(page.locator('.sk-admin-chip')).toHaveCount(0);
    expect(requests).toBe(0);
  });

  test('A10 při nedostupném serveru zůstane správa skrytá', async ({ page }) => {
    await openPage(page, 'tenis');
    await page.route('**/admin-session', (r) => r.abort());
    const failed = page.waitForEvent('requestfailed', (r) => r.url().includes('admin-session'));
    await clickLogo(page, 5);
    await failed;
    await expect(page.locator('.sk-admin-chip')).toHaveCount(0);
    await expect(manageTab(page)).toHaveCount(0);
  });

  test('A10 po obnovení stránky obsah Správy odpovídá záložkám', async ({ page }) => {
    await openManagement(page);
    await page.reload();
    await expect(page.locator('.sk-subnav')).toBeVisible();
    const content = await page.locator('.sk-admin-wrap').count();
    const tab = await manageTab(page).count();
    knownDefect('Po obnovení stránky záložka i štítek zmizí, ale obsah Správy zůstane otevřený.');
    expect(content).toBe(tab);
  });
});

test.describe('A11 Prohlížení rezervací', () => {
  test('A11 kalendář, seznam a detail ukážou rezervaci s kontakty a stavem', async ({ page, db }) => {
    await db.addReservation({ hours: [14, 15], confirmed_at: confirmed });
    await db.addReservation({ hours: [9], name: 'Karel Čekající', email: '', phone: '' });
    await openManagement(page);
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).nth(0)).toContainText('Karel Čekající');
    await expect(rows(page).nth(0)).toContainText('Čeká');
    await expect(rows(page).nth(1)).toContainText(`${dow(day(CT))} ${dm(day(CT))}`);
    await expect(rows(page).nth(1)).toContainText('14:00 – 16:00');
    await expect(rows(page).nth(1)).toContainText('Potvrzeno');
    await expect(adminSlot(page, CT, 9)).toHaveClass(/booked unconfirmed/);
    await expect(adminSlot(page, CT, 15)).toContainText('Jana Testová');

    await rows(page).nth(1).getByText('Jana Testová').click();
    for (const text of ['Jana Testová', dmy(day(CT)), '14:00 – 16:00', 'jana@test.invalid', '+420 777 123 456', 'Potvrzeno']) {
      await expect(popup(page)).toContainText(text);
    }
    await popup(page).getByLabel('Zavřít').click();
    await adminSlot(page, CT, 9).getByLabel('Zobrazit rezervace').click();
    await expect(popup(page)).toContainText('Karel Čekající');
    await expect(popup(page)).toContainText('Čeká na potvrzení e-mailem');
    await expect(popup(page)).toContainText('E-mail nevyplněn');
  });

  test('A11 lze listovat tímto a osmi dalšími týdny', async ({ page, db }) => {
    await db.addReservation({ date: iso(day(56 + 2)), name: 'Za osm týdnů' });
    await openManagement(page);
    await expect(page.getByText('Žádné rezervace v tomto týdnu.')).toBeVisible();
    const [prev, today, forward] = await page.locator('.sk-admin-weeknav-row button').all();
    await expect(prev).toBeDisabled();
    for (let i = 1; i <= 8; i++) {
      const loaded = page.waitForResponse((r) => r.url().includes(`from=${iso(day(7 * i))}`));
      await forward.click();
      await loaded;
    }
    await expect(forward).toBeDisabled();
    await expect(rows(page)).toContainText(['Za osm týdnů']);
    await today.click();
    await expect(page.locator('.sk-admin-title')).toContainText(`${dm(day(0))} – ${dmy(day(6))}`);
  });

  test('A11 opožděná odpověď předchozího týdne nepřepíše zobrazený týden', async ({ page, db }) => {
    await db.addReservation({ date: iso(day(7 + CT)), name: 'Příští týden' });
    await openManagement(page);
    const release = await holdWeek(page, iso(day(14)));
    const [back, , forward] = await page.locator('.sk-admin-weeknav-row button').all();
    await forward.click();
    await expect(rows(page)).toContainText(['Příští týden']);
    await forward.click();
    // Druhé načtení zobrazeného týdne musí skončit dřív než to pozdržené, jinak by závadu zakrylo.
    const reloaded = page.waitForResponse((r) => r.url().includes(`from=${iso(day(7))}`));
    await back.click();
    await (await reloaded).finished();
    await expect(rows(page)).toContainText(['Příští týden']);
    await release();
    await expect(rows(page)).toContainText(['Příští týden'], { timeout: 1500 });
  });

  test('A11 posilovna: víc rezervací v hodině otevře nejdřív seznam', async ({ page, db }) => {
    await db.addReservation({ activity: 'gym', hours: [14], spots: 3, name: 'První' });
    await db.addReservation({ activity: 'gym', hours: [14], spots: 2, name: 'Druhý' });
    await openManagement(page, 'gym');
    await adminSlot(page, CT, 14).getByLabel('Zobrazit rezervace').click();
    await expect(popup(page)).toContainText('2 rezervace · 5 / 15 míst');
    await popup(page).getByRole('button', { name: /Druhý/ }).click();
    await expect(popup(page).locator('.sk-admin-popup-name')).toHaveText('Druhý');
  });

  test('A11 nepovedené načtení se odliší od prázdného týdne', async ({ page, db }) => {
    await db.addReservation();
    const dialogs = alerts(page);
    await page.route('**/api/reservations/admin?*', (r) => r.fulfill({ status: 500, json: {} }));
    await openManagement(page);
    await expect(rows(page)).toHaveCount(0);
    await expect.poll(() => errorShown(page, dialogs), { timeout: 1500 }).toBe(true);
    // Po obnovení spojení stačí načtení zopakovat.
    await expect(page.getByText('Žádné rezervace v tomto týdnu.')).toHaveCount(0);
    await page.unroute('**/api/reservations/admin?*');
    await page.getByRole('button', { name: 'Zkusit znovu' }).click();
    await expect(rows(page)).toHaveCount(1);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test.describe('A12 Ruční přidání rezervace', () => {
  test('A12 přidaná rezervace je rovnou potvrzená a nic se neodešle', async ({ page, db, mail }) => {
    await openManagement(page);
    const add = page.locator('.sk-admin-actions').getByRole('button', { name: 'Přidat rezervaci' });
    await expect(add).toBeDisabled();
    await adminSlot(page, CT, 14).click();
    await adminSlot(page, CT, 15).click();
    await add.click();
    await expect(field(page, 'Datum').locator('input')).toHaveValue(iso(day(CT)));
    const submit = popup(page).getByRole('button', { name: 'Přidat rezervaci' });
    await expect(submit).toBeDisabled();
    await field(page, 'Jméno').locator('input').fill('Telefonická');
    await field(page, 'E-mail').locator('input').fill('tel@test.invalid');
    await field(page, 'Telefon').locator('input').fill('777 000 111');
    await field(page, 'Poznámka').locator('textarea').fill('Domluveno ústně');
    await popup(page).getByRole('radio', { name: 'Převodem' }).check();
    await submit.click();
    await expect(popup(page)).toHaveCount(0);
    await expect(rows(page)).toContainText(['Telefonická']);
    await expect(rows(page)).toContainText(['Potvrzeno']);
    const [row] = await db.reservations();
    expect(row).toMatchObject({
      activity: 'tenis', date: iso(day(CT)), hours: [14, 15], name: 'Telefonická', email: 'tel@test.invalid',
      phone: '777 000 111', note: 'Domluveno ústně', payment: 'prevod', price: 200, cancel_token: null,
    });
    expect(row.confirmed_at).not.toBeNull();
    expect(await mail.requests()).toEqual([]);
  });

  test('A12 obsazený termín se odmítne s hláškou', async ({ page, db }) => {
    const dialogs = alerts(page);
    await openManagement(page);
    await adminSlot(page, CT, 14).click();
    await db.addReservation({ hours: [14] });
    await page.locator('.sk-admin-actions').getByRole('button', { name: 'Přidat rezervaci' }).click();
    await field(page, 'Jméno').locator('input').fill('Pozdě');
    await popup(page).getByRole('button', { name: 'Přidat rezervaci' }).click();
    await expect.poll(() => dialogs).toEqual(['Vybraný termín je obsazen.']);
    expect(await db.reservations()).toHaveLength(1);
  });

  test('A12 server hlídá povinná pole a kapacitu posilovny', async ({ manager, db }) => {
    const url = '/api/reservations/admin';
    expect((await manager.post(url, { data: reservation({ name: '' }) })).status()).toBe(400);
    expect((await manager.post(url, { data: reservation({ hours: [] }) })).status()).toBe(400);
    expect((await manager.post(url, { data: reservation({ email: 'nesmysl' }) })).status()).toBe(400);
    expect((await manager.post(url, { data: reservation({ hours: [3] }) })).status()).toBe(400);
    await db.addReservation({ activity: 'gym', hours: [14], spots: 14 });
    expect((await manager.post(url, { data: reservation({ activity: 'gym', hours: [14] }) })).status()).toBe(201);
    expect((await manager.post(url, { data: reservation({ activity: 'gym', hours: [14] }) })).status()).toBe(409);
  });
});

test.describe('A13 Potvrzení rezervace správcem', () => {
  test('A13 potvrzení změní stav, druhé už nic nezmění', async ({ page, db, manager, mail }) => {
    const { id } = await db.addReservation();
    await openManagement(page);
    await rows(page).getByText('Jana Testová').click();
    await popup(page).getByRole('button', { name: 'Potvrdit' }).click();
    await expect(popup(page).locator('.sk-admin-status-badge')).toHaveText('Potvrzeno');
    await expect(popup(page).getByRole('button', { name: 'Potvrdit' })).toHaveCount(0);
    await expect(rows(page)).toContainText(['Potvrzeno']);
    const [{ confirmed_at }] = await db.reservations();
    expect(confirmed_at).not.toBeNull();
    expect((await manager.post(`/api/reservations/${id}`)).status()).toBe(200);
    expect((await db.reservations())[0].confirmed_at).toBe(confirmed_at);
    expect(await mail.requests()).toEqual([]);
  });

  test('A13 chyba serveru se správci ukáže', async ({ page, db }) => {
    const { id } = await db.addReservation();
    const dialogs = alerts(page);
    await openManagement(page);
    await page.route(`**/api/reservations/${id}`, (r) => r.fulfill({ status: 500, json: {} }));
    await rows(page).getByText('Jana Testová').click();
    const answered = page.waitForResponse(`**/api/reservations/${id}`);
    await popup(page).getByRole('button', { name: 'Potvrdit' }).click();
    await answered;
    await expect(popup(page)).toContainText('Čeká na potvrzení e-mailem');
    await expect.poll(() => errorShown(page, dialogs), { timeout: 1500 }).toBe(true);
  });
});

test.describe('A13 Propadlá rezervace', () => {
  test('A13 po lhůtě ve správě není; potvrdit ji jde, jen když je termín pořád volný', async ({ page, db, manager }) => {
    const expired = await db.addReservation({ created_at: minutesAgo(61) });
    await openManagement(page);
    await expect(page.getByText('Žádné rezervace v tomto týdnu.')).toBeVisible();
    const taken = await db.addReservation({ hours: [15], name: 'Nový zájemce' });
    const refused = await manager.post(`/api/reservations/${expired.id}`);
    expect(refused.status()).toBe(409);
    expect(await refused.json()).toEqual({ error: 'Lhůta na potvrzení vypršela a termín mezitím obsadil někdo jiný.' });
    await manager.delete(`/api/reservations/${taken.id}`);
    expect((await manager.post(`/api/reservations/${expired.id}`)).status()).toBe(200);
    expect((await db.reservations())[0].confirmed_at).not.toBeNull();
  });
});

test.describe('A14 Úprava rezervace', () => {
  test('A14 jméno, e-mail a telefon se změní v detailu, seznamu i databázi', async ({ page, db, mail }) => {
    await db.addReservation();
    await openManagement(page);
    await rows(page).getByText('Jana Testová').click();
    await popup(page).getByTitle('Upravit jméno').click();
    const save = popup(page).getByRole('button', { name: 'Uložit', exact: true });
    await popup(page).locator('input').fill('  ');
    await expect(save).toBeDisabled();
    await popup(page).locator('input').fill('Jana Nová');
    await save.click();
    await expect(popup(page).locator('.sk-admin-popup-name')).toHaveText('Jana Nová');
    await popup(page).getByTitle('Upravit e-mail').click();
    await popup(page).locator('input').fill('nova@test.invalid');
    await save.click();
    await expect(popup(page).getByRole('link', { name: 'nova@test.invalid' })).toBeVisible();
    await popup(page).getByTitle('Upravit telefon').click();
    await popup(page).locator('input').fill('777 999 888');
    await save.click();
    await expect(popup(page).getByRole('link', { name: '777 999 888' })).toBeVisible();
    await expect(rows(page)).toContainText(['Jana Nová']);
    expect(await db.reservations()).toMatchObject([{ name: 'Jana Nová', email: 'nova@test.invalid', phone: '777 999 888' }]);
    expect(await mail.requests()).toEqual([]);
  });

  test('A14 zrušená úprava nic nezmění', async ({ page, db }) => {
    await db.addReservation();
    await openManagement(page);
    await rows(page).getByText('Jana Testová').click();
    await popup(page).getByTitle('Upravit jméno').click();
    await popup(page).locator('input').fill('Omyl');
    await popup(page).getByRole('button', { name: 'Zrušit' }).click();
    await expect(popup(page).locator('.sk-admin-popup-name')).toHaveText('Jana Testová');
    expect(await db.reservations()).toMatchObject([{ name: 'Jana Testová' }]);
  });

  test('A14 hodiny lze prodloužit i zkrátit', async ({ page, db }) => {
    await db.addReservation({ hours: [14, 15] });
    await openManagement(page);
    await rows(page).getByText('Jana Testová').click();
    const save = popup(page).getByRole('button', { name: 'Uložit změnu hodin' });
    await expect(save).toBeDisabled();
    await popup(page).getByTitle('Dřívější začátek').click();
    await popup(page).getByTitle('Pozdější konec').click();
    await save.click();
    await expect(rows(page)).toContainText(['13:00 – 17:00']);
    expect((await db.reservations())[0].hours).toEqual([13, 14, 15, 16]);
    await popup(page).getByTitle('Pozdější začátek').click();
    await popup(page).getByTitle('Dřívější konec').click();
    await save.click();
    await expect(rows(page)).toContainText(['14:00 – 16:00']);
    expect((await db.reservations())[0].hours).toEqual([14, 15]);
  });

  test('A14 kolize hodin se odmítne s hláškou', async ({ page, db }) => {
    await db.addReservation({ hours: [14] });
    await db.addReservation({ hours: [15], name: 'Soused' });
    const dialogs = alerts(page);
    await openManagement(page);
    await rows(page).getByText('Jana Testová').click();
    await popup(page).getByTitle('Pozdější konec').click();
    await popup(page).getByRole('button', { name: 'Uložit změnu hodin' }).click();
    await expect.poll(() => dialogs).toEqual(['Vybraný termín koliduje s jinou rezervací.']);
    expect((await db.reservations())[0].hours).toEqual([14]);
  });

  test('A14 server odmítne prázdné jméno, prázdné hodiny, prázdnou změnu i neznámou rezervaci', async ({ manager, db }) => {
    const { id } = await db.addReservation();
    const patch = (data: object, target: number | string = id) => manager.patch(`/api/reservations/${target}`, { data });
    const empty = await patch({ name: ' ' });
    expect(empty.status()).toBe(400);
    expect(await empty.json()).toEqual({ error: 'Jméno nesmí být prázdné.' });
    expect((await patch({ hours: [] })).status()).toBe(400);
    expect((await patch({})).status()).toBe(400);
    expect((await patch({ name: 'X' }, 'abc')).status()).toBe(400);
    expect((await patch({ name: 'X' }, id + 1000)).status()).toBe(404);
    expect(await db.reservations()).toMatchObject([{ name: 'Jana Testová', hours: [14, 15] }]);
  });

  test('A14 neplatný e-mail se neuloží', async ({ manager, db }) => {
    const { id } = await db.addReservation();
    expect((await manager.patch(`/api/reservations/${id}`, { data: { email: 'nesmysl', name: 'Změna' } })).status()).toBe(400);
    expect(await db.reservations()).toMatchObject([{ email: 'jana@test.invalid', name: 'Jana Testová' }]);
    // Prázdný e-mail je povolený: ručně přidaná rezervace ho mít nemusí.
    expect((await manager.patch(`/api/reservations/${id}`, { data: { email: '' } })).status()).toBe(200);
  });

  test('A14 hodiny nejdou rozšířit mimo otevírací dobu ani do blokace, zkrátit ano', async ({ manager, db }) => {
    const { id } = await db.addReservation({ hours: [20] });
    const patch = async (hours: number[]) => (await manager.patch(`/api/reservations/${id}`, { data: { hours } })).status();
    expect(await patch([20, 21])).toBe(400);
    await db.addBlock({ hours: [18, 20] });
    expect(await patch([18, 19, 20])).toBe(409);
    expect(await patch([19, 20])).toBe(200);
    expect(await patch([20])).toBe(200);
  });

  test('A14 posilovna: hodiny jdou rozšířit, dokud je volná kapacita', async ({ manager, db }) => {
    const { id } = await db.addReservation({ activity: 'gym', hours: [14], spots: 2 });
    await db.addReservation({ activity: 'gym', hours: [15], spots: 3, name: 'Jiný' });
    const res = await manager.patch(`/api/reservations/${id}`, { data: { hours: [14, 15] } });
    expect(res.status()).toBe(200);
  });

  test('A14 posilovna: rozšíření nad kapacitu se odmítne', async ({ manager, db }) => {
    const { id } = await db.addReservation({ activity: 'gym', hours: [14], spots: 2 });
    await db.addReservation({ activity: 'gym', hours: [15], spots: 14, name: 'Jiný' });
    expect((await manager.patch(`/api/reservations/${id}`, { data: { hours: [14, 15] } })).status()).toBe(409);
    expect((await db.reservations())[0].hours).toEqual([14]);
  });
});

test.describe('A15 Smazání rezervace správcem', () => {
  const remove = async (page: Page, name = 'Jana Testová') => {
    await rows(page).getByText(name).click();
    await popup(page).getByRole('button', { name: 'Smazat' }).click();
  };

  test('A15 po potvrzení dotazu rezervace zmizí, termín se uvolní a zákazník dostane e-mail o zrušení', async ({ page, db, mail }) => {
    await db.addReservation({ hours: [14] });
    await db.addReservation({ hours: [18], name: 'Zůstane' });
    const dialogs = alerts(page);
    await openManagement(page);
    await remove(page);
    await expect(popup(page)).toHaveCount(0);
    expect(dialogs).toHaveLength(1);
    for (const text of ['Opravdu smazat rezervaci?', 'Jana Testová', dmy(day(CT)), '14:00 – 15:00', 'e-mail o zrušení na jana@test.invalid']) {
      expect(dialogs[0]).toContain(text);
    }
    await expect(rows(page)).toHaveCount(1);
    await expect(adminSlot(page, CT, 14)).not.toHaveClass(/booked/);
    expect((await db.reservations()).map((r) => r.name)).toEqual(['Zůstane']);
    const mails = await mail.customer();
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: 'jana@test.invalid', subject: 'Rezervace zrušena – TJ Sokol Kramolna' });
    for (const text of ['Dobrý den, Jana Testová,', 'Tenis · Kurt 1 · antuka', dmy(day(CT)), '14:00–15:00']) expect(mails[0].text).toContain(text);
    expect(mails[0].text).not.toMatch(/\{\w+\}|http/);
  });

  test('A15 zamítnutý dotaz nic nesmaže ani neodešle', async ({ page, db, mail }) => {
    await db.addReservation();
    await openManagement(page);
    page.once('dialog', (d) => void d.dismiss());
    await remove(page);
    await expect(popup(page)).toBeVisible();
    expect(await db.reservations()).toHaveLength(1);
    expect(await mail.requests()).toEqual([]);
  });

  test('A15 bez e-mailu a u proběhlého termínu se nic neposílá a dotaz to řekne', async ({ page, db, manager, mail }) => {
    await db.addReservation({ email: '' });
    const { id } = await db.addReservation({ date: '2020-01-02', confirmed_at: confirmed });
    const dialogs = alerts(page);
    await openManagement(page);
    await remove(page);
    await expect(rows(page)).toHaveCount(0);
    expect(dialogs).toEqual([expect.stringContaining('Zákazník nemá e-mail')]);
    expect(await (await manager.delete(`/api/reservations/${id}`)).json()).toEqual({ ok: true, emailSent: null });
    expect(await db.reservations()).toEqual([]);
    expect(await mail.requests()).toEqual([]);
  });

  test('A15 když e-mail o zrušení neodejde, správce se to dozví na místě i upozorněním', async ({ page, db, mail }) => {
    await mail.reset(['gmail']);
    await db.addReservation();
    const dialogs = alerts(page);
    await openManagement(page);
    await remove(page);
    await expect.poll(() => dialogs.length).toBe(2);
    expect(dialogs[1]).toContain('e-mail zákazníkovi se nepodařilo odeslat');
    expect(await db.reservations()).toEqual([]);
    await expect.poll(async () => (await mail.alerts()).length).toBe(1);
    expect((await mail.alerts())[0].text).toContain('Správce rezervaci zrušil');
  });

  test('A15 chyba serveru se ukáže a rezervace zůstane', async ({ page, db }) => {
    const { id } = await db.addReservation();
    const dialogs = alerts(page);
    await openManagement(page);
    await page.route(`**/api/reservations/${id}`, (r) => r.fulfill({ status: 500, json: {} }));
    await remove(page);
    await expect.poll(() => dialogs[1]).toBe('Rezervaci se nepodařilo smazat.');
    await expect(rows(page)).toHaveCount(1);
  });

  test('A15 neznámé nebo neplatné číslo nesmaže nic jiného', async ({ manager, db }) => {
    const { id } = await db.addReservation();
    expect((await manager.delete('/api/reservations/abc')).status()).toBe(400);
    expect((await manager.delete(`/api/reservations/${id + 1000}`)).status()).toBeLessThan(500);
    expect(await db.reservations()).toHaveLength(1);
  });
});

test.describe('A16 Přidání blokace', () => {
  const openForm = async (page: Page) => {
    await page.locator('.sk-admin-actions').getByRole('button', { name: 'Přidat blokování' }).click();
  };
  const submit = (page: Page) => popup(page).getByRole('button', { name: 'Přidat blokování' });

  test('A16 blokace každý týden celý den: seznam i šedý termín pro veřejnost', async ({ page, db }) => {
    await openManagement(page);
    await openForm(page);
    await field(page, 'Den v týdnu').locator('select').selectOption('Sobota');
    await submit(page).click();
    await expect(blocks(page)).toContainText(['Každé sobota – celý den']);
    await expect(adminSlot(page, SO, 8)).toHaveClass(/blocked/);
    expect(await db.sql('SELECT type, dow, date, hours FROM blocked_slots')).toEqual([{ type: 'recurring', dow: 6, date: null, hours: null }]);

    await openReservation(page);
    await expect(slot(page, SO, 9)).toHaveClass(/blocked/);
    await expect(slot(page, SO, 19)).toHaveClass(/blocked/);
    await expect(slot(page, PA, 8)).toHaveClass(/free/);
    await page.locator('.skp-weeknav button').last().click();
    await expect(slot(page, SO, 12)).toHaveClass(/blocked/);
  });

  test('A16 blokace na datum a hodiny s veřejnou poznámkou', async ({ page }) => {
    await openManagement(page);
    await openForm(page);
    await popup(page).getByRole('radio', { name: 'Konkrétní datum' }).check();
    const date = popup(page).locator('input[type=date]');
    await date.fill('');
    await expect(submit(page)).toBeDisabled();
    await date.fill(iso(day(PA)));
    await popup(page).getByRole('checkbox', { name: 'Celý den' }).uncheck();
    await field(page, 'Hodiny').locator('select').first().selectOption('10:00');
    await field(page, 'Hodiny').locator('select').last().selectOption('12:00');
    await popup(page).locator('textarea').fill('Turnaj');
    await popup(page).getByRole('checkbox', { name: 'Veřejně viditelná poznámka' }).check();
    await submit(page).click();
    await expect(blocks(page)).toContainText([`${dow(day(PA))} ${dmy(day(PA))} – 10:00 – 12:00`]);
    await expect(blocks(page)).toContainText(['Veřejná']);

    await openReservation(page);
    await expect(slot(page, PA, 10)).toHaveAttribute('title', /Turnaj/);
    await expect(slot(page, PA, 11)).toHaveClass(/blocked/);
    await expect(slot(page, PA, 9)).toHaveClass(/free/);
    await expect(slot(page, PA, 12)).toHaveClass(/free/);
  });

  test('A16 výběr v kalendáři předvyplní datum a hodiny', async ({ page }) => {
    await openManagement(page);
    await adminSlot(page, PA, 16).click();
    await adminSlot(page, PA, 17).click();
    await openForm(page);
    await submit(page).click();
    await expect(blocks(page)).toContainText([`${dmy(day(PA))} – 16:00 – 18:00`]);
  });

  test('A16 neveřejnou poznámku vidí jen správce', async ({ api, manager, db }) => {
    await db.addBlock({ note: 'Soukromý důvod', note_public: 0 });
    await db.addBlock({ note: 'Oprava', note_public: 1 });
    const notes = async (ctx: typeof api) =>
      (await (await ctx.get('/api/blocked?activity=tenis')).json() as { note: string }[]).map((b) => b.note).sort();
    expect(await notes(api)).toEqual(['', 'Oprava']);
    expect(await notes(manager)).toEqual(['Oprava', 'Soukromý důvod']);
  });

  test('A16 server odmítne blokaci bez typu, dne nebo data', async ({ manager, db }) => {
    for (const data of [{ activity: 'tenis' }, { type: 'specific', date: iso(day(PA)) },
      { activity: 'tenis', type: 'recurring' }, { activity: 'tenis', type: 'specific' }]) {
      expect((await manager.post('/api/blocked', { data })).status(), JSON.stringify(data)).toBe(400);
    }
    expect(await db.sql('SELECT * FROM blocked_slots')).toEqual([]);
  });

  test('A16 blokace nesmaže dřívější rezervaci a platí jen pro svou aktivitu', async ({ page, manager, db }) => {
    await db.addReservation({ hours: [14] });
    await manager.post('/api/blocked', { data: { activity: 'tenis', type: 'specific', date: iso(day(CT)), hours: null } });
    expect(await db.reservations()).toHaveLength(1);
    await openReservation(page, 'gym');
    await expect(slot(page, CT, 14)).toHaveClass(/free/);
  });
});

test.describe('A17 Úprava blokace', () => {
  test('A17 seznam i databáze ukážou nové údaje', async ({ page, db }) => {
    await db.addBlock({ date: iso(day(PA)), note: 'Původní' });
    await openManagement(page);
    await blocks(page).click();
    await expect(popup(page).locator('textarea')).toHaveValue('Původní');
    await popup(page).getByRole('checkbox', { name: 'Celý den' }).uncheck();
    await field(page, 'Hodiny').locator('select').first().selectOption('18:00');
    await popup(page).locator('textarea').fill('Nová poznámka');
    await popup(page).getByRole('button', { name: 'Uložit změny' }).click();
    await expect(popup(page)).toHaveCount(0);
    await expect(blocks(page)).toContainText(['18:00 – 20:00']);
    await expect(blocks(page)).toContainText(['Nová poznámka']);
    expect(await db.sql('SELECT hours, note, date FROM blocked_slots')).toEqual([{ hours: '[18,19]', note: 'Nová poznámka', date: iso(day(PA)) }]);
  });

  test('A17 úprava neexistující blokace nezmění ostatní, bez typu a s neplatným číslem 400', async ({ manager, db }) => {
    const id = await db.addBlock({ note: 'Beze změny' });
    const data = { activity: 'tenis', type: 'recurring', dow: 1, note: 'X' };
    expect((await manager.patch(`/api/blocked/${id + 1000}`, { data })).status()).toBeLessThan(500);
    expect((await manager.patch(`/api/blocked/${id}`, { data: { note: 'X' } })).status()).toBe(400);
    expect((await manager.patch('/api/blocked/abc', { data })).status()).toBe(400);
    expect(await db.sql('SELECT note FROM blocked_slots')).toEqual([{ note: 'Beze změny' }]);
  });
});

test.describe('A18 Smazání blokace', () => {
  test('A18 křížek v seznamu i Odstranit v detailu blokaci smažou', async ({ page, db }) => {
    await db.addBlock({ note: 'První' });
    await db.addBlock({ note: 'Druhá', date: iso(day(PA)) });
    await openManagement(page);
    await blocks(page).filter({ hasText: 'První' }).locator('.sk-admin-block-del').click();
    await expect(blocks(page)).toHaveCount(1);
    await blocks(page).click();
    await popup(page).getByRole('button', { name: 'Odstranit' }).click();
    await expect(blocks(page)).toHaveCount(0);
    expect(await db.sql('SELECT * FROM blocked_slots')).toEqual([]);
  });

  test('A18 při chybě se ukáže hláška a blokace zůstane', async ({ page, db }) => {
    await db.addBlock({ note: 'Zůstane' });
    const dialogs = alerts(page);
    await openManagement(page);
    await page.route('**/api/blocked/*', (r) => r.fulfill({ status: 500, json: {} }));
    await blocks(page).locator('.sk-admin-block-del').click();
    await expect.poll(() => dialogs).toEqual(['Chyba při mazání.']);
    await expect(blocks(page)).toHaveCount(1);
  });

  test('A18 neplatné číslo vrátí 400 a nic nesmaže', async ({ manager, db }) => {
    await db.addBlock();
    expect((await manager.delete('/api/blocked/abc')).status()).toBe(400);
    expect(await db.sql('SELECT id FROM blocked_slots')).toHaveLength(1);
  });
});

test.describe('A36 Sezóna a otevírací doba', () => {
  const save = (page: Page) => popup(page).getByRole('button', { name: 'Uložit otevírací dobu' });

  test('A36 změna se projeví v kalendáři správce i zákazníka, na Přehledu a na serveru', async ({ page, api }) => {
    await openManagement(page);
    await page.getByTitle('Nastavení').click();
    await popup(page).getByLabel('Po – Pá: od').selectOption('10:00');
    await popup(page).getByLabel('Po – Pá: do').selectOption('18:00');
    await popup(page).getByLabel('So – Ne: do').selectOption('19:00');
    await save(page).click();
    await expect(popup(page).getByRole('status')).toHaveText('Uloženo.');
    await popup(page).getByLabel('Zavřít').click();
    await expect(adminSlot(page, CT, 9)).toHaveClass(/closed/);
    await expect(adminSlot(page, CT, 10)).not.toHaveClass(/closed/);
    await expect(adminSlot(page, CT, 19)).toHaveCount(0);

    await openReservation(page);
    await expect(slot(page, CT, 9)).toHaveClass(/closed/);
    await expect(slot(page, CT, 17)).toHaveClass(/free/);
    await expect(slot(page, CT, 18)).toHaveClass(/closed/);
    await expect(slot(page, SO, 18)).toHaveClass(/free/);
    await page.locator('.sk-subnav').getByText('Přehled').click();
    await expect(page.locator('.sk-hours')).toContainText('10:00 – 18:00');
    await expect(page.locator('.sk-hours')).toContainText('9:00 – 19:00');
    expect((await api.post('/api/reservations', { data: reservation({ hours: [18] }) })).status()).toBe(400);
    expect((await api.post('/api/reservations', { data: reservation({ hours: [17] }) })).status()).toBe(201);
    expect((await api.post('/api/reservations', { data: reservation({ activity: 'gym', hours: [18] }) })).status()).toBe(201);
  });

  test('A36 úvod, Kontakt i Přehled ukazují stejné hodiny, tenis a posilovna mají každý svoje', async ({ page, db, manager }) => {
    // Ručně psané hodiny ze starší verze zůstaly v databázi; na webu se už neukážou.
    await db.sql("UPDATE content_objects SET data = json_set(data, '$.hoursTitle', 'Provozní doba areálu', '$.hours', json('[{\"days\":\"Staré\",\"daysShort\":\"St\",\"time\":\"1:00 – 2:00\",\"weekend\":false}]')) WHERE zone = 'global.contact'");
    const rules = { season_from: '04-15', season_to: '09-30', weekday_from: 10, weekday_to: 18, weekend_from: 11, weekend_to: 17 };
    expect((await manager.patch('/api/settings?activity=tenis', { data: rules })).status()).toBe(200);
    const hours = (mode: string) => page.locator(`.sk-opening[data-activity=${mode}] .t`);
    const tenis = ['15. 4. – 30. 9.', '10:00 – 18:00', '11:00 – 17:00'];
    const gym = ['6:00 – 22:00', '8:00 – 20:00'];
    for (const p of ['home', 'kontakt'] as const) {
      await openPage(page, p);
      await expect(hours('tenis')).toHaveText(tenis);
      await expect(hours('gym')).toHaveText(gym);
      await expect(page.locator('body')).not.toContainText('Provozní doba areálu');
    }
    // Mimo sezónu není u tenisu zvýrazněný žádný dnešní řádek.
    await expect(page.locator('.sk-opening[data-activity=tenis] .today')).toHaveCount(0);
    await expect(page.locator('.sk-opening[data-activity=gym] .today')).toHaveCount(1);
    for (const [p, want] of [['tenis', tenis], ['gym', gym]] as const) {
      await openPage(page, p);
      await expect(hours(p)).toHaveText(want);
    }
  });

  test('A36 sezónu lze zapnout, změnit i zrušit', async ({ page, db }) => {
    await openManagement(page);
    await page.getByTitle('Nastavení').click();
    await popup(page).getByLabel('Otevřeno celoročně').uncheck();
    await popup(page).getByLabel('Sezóna od: den').selectOption('30.');
    await popup(page).getByLabel('Sezóna od: měsíc').selectOption('únor');
    await save(page).click();
    await expect(popup(page).getByRole('status')).toHaveText('Uloženo.');
    const season = () => db.sql("SELECT season_from, season_to FROM settings WHERE activity = 'tenis'");
    expect(await season()).toEqual([{ season_from: '02-29', season_to: '10-31' }]);
    await popup(page).getByLabel('Otevřeno celoročně').check();
    await save(page).click();
    await expect(popup(page).getByRole('status')).toHaveText('Uloženo.');
    expect(await season()).toEqual([{ season_from: null, season_to: null }]);
  });

  test('A36 neplatné hodnoty server odmítne, chyba se ukáže a nic se nezmění', async ({ page, db, manager }) => {
    const before = await db.sql('SELECT * FROM settings ORDER BY activity');
    const valid = { season_from: null, season_to: null, weekday_from: 8, weekday_to: 21, weekend_from: 9, weekend_to: 20 };
    for (const bad of [{ weekday_to: 8 }, { weekend_to: 25 }, { season_from: '04-01' }, { season_from: '13-01', season_to: '10-31' }, { weekday_from: '8' }]) {
      expect((await manager.patch('/api/settings?activity=tenis', { data: { ...valid, ...bad } })).status(), JSON.stringify(bad)).toBe(400);
    }
    expect((await manager.patch('/api/settings?activity=golf', { data: valid })).status()).toBe(400);
    await openManagement(page);
    await page.getByTitle('Nastavení').click();
    await page.route('**/api/settings?*', (r) => r.fulfill({ status: 500, json: {} }));
    await save(page).click();
    await expect(popup(page).getByRole('status')).toHaveText('Změnu se nepodařilo uložit.');
    expect(await db.sql('SELECT * FROM settings ORDER BY activity')).toEqual(before);
  });

  test('A36 rezervace přijatá před zkrácením otevírací doby zůstane ve správě vidět', async ({ page, db }) => {
    await db.addReservation({ hours: [6], name: 'Ranní', confirmed_at: confirmed });
    await openManagement(page);
    await expect(adminSlot(page, CT, 6)).toContainText('Ranní');
    await expect(adminSlot(page, PA, 6)).toHaveClass(/closed/);
    await adminSlot(page, PA, 6).click();
    await expect(page.locator('.admin-sel')).toHaveCount(0);
  });
});

test.describe('A19 Ověřování e-mailem', () => {
  const gear = (page: Page) => page.getByTitle('Nastavení');

  test('A19 vypnutí se projeví v popisu i u další rezervace, jen pro danou aktivitu', async ({ page, api, db }) => {
    await openManagement(page);
    await gear(page).click();
    await expect(popup(page)).toContainText('Zákazník musí potvrdit rezervaci odkazem v e-mailu.');
    await popup(page).getByLabel('Vypnout ověřování e-mailem').click();
    await expect(popup(page)).toContainText('Rezervace se potvrdí automaticky ihned po odeslání.');
    const after = async (activity: string) =>
      (await (await api.post('/api/reservations', { data: reservation({ activity, price: 200 }) })).json() as { emailVerification: boolean }).emailVerification;
    expect(await after('tenis')).toBe(false);
    expect(await after('gym')).toBe(true);
    await popup(page).getByLabel('Zapnout ověřování e-mailem').click();
    await expect(popup(page)).toContainText('Zákazník musí potvrdit');
    expect(await db.sql('SELECT email_verification FROM settings WHERE activity = ?', 'tenis')).toEqual([{ email_verification: 1 }]);
  });

  test('A19 server bez hodnoty nebo aktivity vrátí 400', async ({ manager }) => {
    expect((await manager.patch('/api/settings?activity=tenis', { data: {} })).status()).toBe(400);
    expect((await manager.patch('/api/settings', { data: { email_verification: false } })).status()).toBe(400);
  });

  test('A19 když server změnu odmítne, přepínač zůstane, jak byl, a správce se to dozví', async ({ page }) => {
    const dialogs = alerts(page);
    await openManagement(page);
    await gear(page).click();
    await page.route('**/api/settings?*', (r) => r.fulfill({ status: 401, json: { error: 'Unauthorized' } }));
    const answered = page.waitForResponse('**/api/settings?*');
    await popup(page).getByLabel('Vypnout ověřování e-mailem').click();
    await answered;
    await expect(popup(page).locator('.sk-admin-toggle')).toBeEnabled();
    await expect(popup(page)).toContainText('Zákazník musí potvrdit', { timeout: 1500 });
    expect(dialogs).toEqual(['Nastavení se nepodařilo uložit.']);
  });
});
