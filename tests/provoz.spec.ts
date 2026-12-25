// Sezóna, otevírací doba a pravidla, kterými se řídí kalendář i server.
import { readFileSync } from 'node:fs';
import { test, expect, reservation, day, iso, CT, SO } from './support/fixtures.ts';
import {
  DEFAULT_OPENING, inSeason, isDate, isEmail, isOpen, isOpeningRules, isPast, pragueNow, type OpeningRules,
} from '../src/shared/reservation-rules.ts';

const post = '/api/reservations';

test.describe('Pravidla provozu', () => {
  const tenis = DEFAULT_OPENING.tenis;

  test('Provoz: sezóna platí včetně krajních dnů, i když jde přes Nový rok', () => {
    const open = (d: string, r: OpeningRules) => inSeason(d, r);
    expect(['2027-03-31', '2027-04-01', '2027-10-31', '2027-11-01'].map((d) => open(d, tenis))).toEqual([false, true, true, false]);
    const winter = { ...tenis, season_from: '11-15', season_to: '02-28' };
    expect(['2026-11-14', '2026-11-15', '2027-01-01', '2027-02-28', '2027-03-01'].map((d) => open(d, winter)))
      .toEqual([false, true, true, true, false]);
    expect(open('2027-01-01', DEFAULT_OPENING.gym)).toBe(true);
  });

  test('Provoz: všední den a víkend mají vlastní hodiny, hodina zavření už není v provozu', () => {
    // 7. 5. 2027 je pátek, 8. 5. sobota, 9. 5. neděle, 10. 5. pondělí.
    const hours = (d: string, r: OpeningRules) => Array.from({ length: 24 }, (_, h) => h).filter((h) => isOpen(d, h, r));
    const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);
    expect(hours('2027-05-07', tenis)).toEqual(range(8, 21));
    expect(hours('2027-05-08', tenis)).toEqual(range(9, 20));
    expect(hours('2027-05-09', tenis)).toEqual(range(9, 20));
    expect(hours('2027-05-10', DEFAULT_OPENING.gym)).toEqual(range(6, 22));
    expect(hours('2027-12-01', tenis)).toEqual([]);
  });

  test('Provoz: „dnes“ a běžící hodina se počítají v českém čase, v zimě i v létě', () => {
    expect(pragueNow(new Date('2027-01-10T23:30:00Z'))).toEqual({ date: '2027-01-11', hour: 0 });
    expect(pragueNow(new Date('2027-07-10T21:59:00Z'))).toEqual({ date: '2027-07-10', hour: 23 });
    const now = new Date('2027-07-10T12:30:00Z'); // 14:30 v Česku
    expect([13, 14, 15].map((h) => isPast('2027-07-10', h, now))).toEqual([true, false, false]);
    expect(isPast('2027-07-09', 20, now)).toBe(true);
    expect(isPast('2027-07-11', 0, now)).toBe(false);
  });

  test('Provoz: neplatná data, e-maily a provozní doby se poznají', () => {
    expect(['2027-02-28', '2027-02-30', '2027-2-3', 'zítra', 5].map(isDate)).toEqual([true, false, false, false, false]);
    expect(['a@b.cz', 'jana@test', 'a b@c.cz', 'a@b.cz,x@y.cz', 'a@b.cz\r\nBcc: x@y.cz', '<a@b.cz>', ''].map(isEmail))
      .toEqual([true, false, false, false, false, false, false]);
    const rules = [tenis, { ...tenis, season_to: null }, { ...tenis, season_from: '02-30' }, { ...tenis, weekday_to: 8 },
      { ...tenis, weekend_to: 25 }, { ...tenis, weekday_from: 8.5 }, null];
    expect(rules.map(isOpeningRules)).toEqual([true, false, false, false, false, false, false]);
  });

  test('Provoz: migrace nastaví sezónu a otevírací dobu podle textů na webu', async ({ db }) => {
    const rows = await db.sql<{ activity: string }>('SELECT * FROM migrated_settings ORDER BY activity');
    expect(rows).toEqual([
      { activity: 'gym', email_verification: 1, ...DEFAULT_OPENING.gym },
      { activity: 'tenis', email_verification: 1, ...DEFAULT_OPENING.tenis },
    ]);
  });
});

test('Provoz: migrace textů doplní starý obsah, úpravy správce nepřepíše a jde spustit znovu', async ({ db }) => {
  const migrate = async () => {
    const file = readFileSync(new URL('../migrations/0011_reservation_texts.sql', import.meta.url), 'utf8');
    for (const statement of file.split(/;\r?\n/).filter((s) => s.trim())) await db.sql(statement);
  };
  const snapshot = async () => ({
    mails: (await db.zone('email.templates')).map((o) => o.data), texts: (await db.zone('resv.texts')).map((o) => o.data),
    gym: (await db.zone('gym.meta'))[0].data.hoursNote,
  });
  const current = await snapshot();
  const oldNote = 'Rezervovat online lze v provozních hodinách správce (8:00–20:00).';

  // Obsah, jaký je na webu dnes: bez nových textů a se starým zněním.
  await db.sql("DELETE FROM content_objects WHERE json_extract(data, '$.key') IN ('cancelled', 'hold_notice', 'email_confirm_ask', 'email_confirm_expired', 'email_cancel_ask')");
  await db.sql("UPDATE content_objects SET data = replace(data, ' (do 60 minut, potom se termín uvolní)', '') WHERE zone = 'email.templates'");
  await db.sql("UPDATE content_objects SET data = json_set(data, '$.hoursNote', ?) WHERE zone = 'gym.meta'", oldNote);
  expect(await snapshot()).not.toEqual(current);
  await migrate();
  const migrated = await snapshot();
  expect(migrated.mails).toEqual(current.mails);
  expect(migrated.gym).toBe(current.gym);
  const byKey = (list: Record<string, unknown>[]) => [...list].sort((a, b) => String(a.key).localeCompare(String(b.key)));
  expect(byKey(migrated.texts)).toEqual(byKey(current.texts));
  await migrate();
  expect(await snapshot()).toEqual(migrated);

  await db.sql("UPDATE content_objects SET data = json_set(data, '$.hoursNote', 'Vlastní text') WHERE zone = 'gym.meta'");
  await db.sql("UPDATE content_objects SET data = json_set(data, '$.text', 'Vlastní dotaz') WHERE json_extract(data, '$.key') = 'email_cancel_ask'");
  const edited = await snapshot();
  await migrate();
  expect(await snapshot()).toEqual(edited);
});

test.describe('A04 Provoz na serveru', () => {
  test('A04 server odmítne hodinu mimo otevírací dobu, krajní hodiny přijme', async ({ api, db }) => {
    const send = async (dayIndex: number, hours: number[], activity = 'tenis') =>
      (await api.post(post, { data: reservation({ activity, date: iso(day(dayIndex)), hours }) })).status();
    expect([await send(CT, [7]), await send(CT, [8]), await send(CT, [20]), await send(CT, [21]), await send(CT, [19, 20, 21])])
      .toEqual([400, 201, 201, 400, 400]);
    expect([await send(SO, [8]), await send(SO, [9]), await send(SO, [19]), await send(SO, [20])]).toEqual([400, 201, 201, 400]);
    expect([await send(CT, [5], 'gym'), await send(CT, [6], 'gym'), await send(CT, [21], 'gym'), await send(SO, [7], 'gym')])
      .toEqual([400, 201, 201, 400]);
    expect(await db.reservations()).toHaveLength(6);
  });

  test('A04 server odmítne termín mimo sezónu, změna sezóny platí hned', async ({ api, manager, db }) => {
    const md = iso(day(CT)).slice(5);
    const before = iso(day(CT - 1)).slice(5);
    await db.setSeason('tenis', before, before);
    const refused = await api.post(post, { data: reservation() });
    expect(refused.status()).toBe(400);
    expect(await refused.json()).toEqual({ error: 'Vybraný termín je mimo sezónu.' });
    expect((await manager.post(`${post}/admin`, { data: reservation() })).status()).toBe(400);
    expect((await api.post(post, { data: reservation({ activity: 'gym' }) })).status()).toBe(201);
    await db.setSeason('tenis', md, md);
    expect((await api.post(post, { data: reservation() })).status()).toBe(201);
  });
});
