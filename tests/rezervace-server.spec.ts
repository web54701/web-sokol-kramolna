import {
  test, expect, reservation, minutesAgo, openReservation, slot, day, iso, dmy, CT, PA, type Db,
} from './support/fixtures.ts';

const post = '/api/reservations';

test.describe('A03 Veřejný kalendář', () => {
  test('A03 server vydá jen obsazené časy bez osobních údajů', async ({ api, db }) => {
    await db.addReservation({ hours: [9, 10] });
    const res = await api.get(`${post}?activity=tenis&from=${iso(day(0))}&to=${iso(day(6))}`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual([{ date: iso(day(CT)), hours: [9, 10], spots: 1 }]);
  });

  test('A03 server hlídá období, aktivitu a povinné parametry', async ({ api, db }) => {
    await db.addReservation();
    const get = async (q: string) => await (await api.get(`${post}?${q}`)).json() as unknown[];
    expect(await get(`activity=tenis&from=${iso(day(7))}&to=${iso(day(13))}`)).toEqual([]);
    expect(await get(`activity=gym&from=${iso(day(0))}&to=${iso(day(6))}`)).toEqual([]);
    for (const url of [`${post}?activity=tenis`, '/api/blocked', '/api/settings']) {
      expect((await api.get(url)).status(), url).toBe(400);
    }
  });
});

test.describe('A04 Kontroly na serveru', () => {
  for (const field of ['activity', 'date', 'hours', 'name', 'email', 'payment'] as const) {
    test(`A04 server odmítne rezervaci bez pole ${field}`, async ({ api, db }) => {
      const data: Record<string, unknown> = { ...reservation() };
      delete data[field];
      expect((await api.post(post, { data })).status()).toBe(400);
      expect(await db.reservations()).toEqual([]);
    });
  }

  test('A04 server odmítne i částečně obsazený termín, sousední přijme', async ({ api, db }) => {
    expect((await api.post(post, { data: reservation({ hours: [14, 15] }) })).status()).toBe(201);
    expect((await api.post(post, { data: reservation({ hours: [15, 16] }) })).status()).toBe(409);
    expect((await api.post(post, { data: reservation({ hours: [16] }) })).status()).toBe(201);
    expect((await api.post(post, { data: reservation({ hours: [14], activity: 'gym' }) })).status()).toBe(201);
    expect((await api.post(post, { data: reservation({ hours: [14], date: iso(day(PA)) }) })).status()).toBe(201);
    expect(await db.reservations()).toHaveLength(4);
  });

  test('A04 posilovna: server nepustí víc než 15 míst v žádné hodině', async ({ api, db }) => {
    const gym = (spots: number, hours: number[]) =>
      api.post(post, { data: reservation({ activity: 'gym', spots, hours, price: 100 * spots * hours.length }) });
    expect((await gym(10, [14])).status()).toBe(201);
    expect((await gym(6, [13, 14])).status()).toBe(409);
    expect((await gym(5, [13, 14])).status()).toBe(201);
    expect((await gym(1, [14])).status()).toBe(409);
    expect((await gym(16, [18])).status()).toBe(409);
    expect(await db.reservations()).toHaveLength(2);
  });

  // Víc kol, aby výsledek nebyl náhodný; bez odezvy databáze by se požadavky nepotkaly.
  const ROUNDS = [8, 10, 12, 14];

  test('A04 souběžně odeslaný stejný termín získá jen jeden zákazník', async ({ api, db }) => {
    await db.setLatency(50);
    const statuses: number[] = [];
    for (const hour of ROUNDS) {
      const all = await Promise.all(Array.from({ length: 8 }, (_, i) =>
        api.post(post, { data: reservation({ hours: [hour], price: 100, name: `Zákazník ${i}` }) })));
      statuses.push(...all.map((r) => r.status()));
    }
    expect(statuses.filter((s) => s !== 201 && s !== 409)).toEqual([]);
    const rows = await db.reservations();
    expect(ROUNDS.map((h) => rows.filter((r) => r.hours.includes(h)).length)).toEqual(ROUNDS.map(() => 1));
  });

  test('A04 posilovna: souběžné rezervace nepřekročí 15 míst', async ({ api, db }) => {
    await db.setLatency(50);
    for (const hour of ROUNDS) {
      await Promise.all(Array.from({ length: 8 }, () =>
        api.post(post, { data: reservation({ activity: 'gym', hours: [hour], spots: 5, price: 500 }) })));
    }
    const rows = await db.reservations();
    const spots = ROUNDS.map((h) => rows.filter((r) => r.hours.includes(h)).reduce((n, r) => n + r.spots, 0));
    expect(Math.min(...spots)).toBeGreaterThanOrEqual(15);
    expect(spots).toEqual(ROUNDS.map(() => 15));
  });

  /** V kolika kolech (dnech) je termín obsazený víc, než dovoluje kapacita. */
  const overbooked = async (db: Db, capacity: number) => {
    const perHour = new Map<string, number>();
    for (const r of await db.reservations()) {
      for (const h of r.hours) perHour.set(`${r.date} ${h}:00`, (perHour.get(`${r.date} ${h}:00`) ?? 0) + r.spots);
    }
    return [...perHour].filter(([, spots]) => spots > capacity);
  };
  const DAYS = [CT, PA, 7, 8];

  test('A14 souběžná úprava hodin dvou rezervací neobsadí stejnou hodinu dvakrát', async ({ manager, db }) => {
    const pairs = [];
    for (const d of DAYS) {
      pairs.push([await db.addReservation({ date: iso(day(d)), hours: [14] }), await db.addReservation({ date: iso(day(d)), hours: [16] })]);
    }
    await db.setLatency(50);
    for (const [a, b] of pairs) {
      const both = await Promise.all([
        manager.patch(`/api/reservations/${a.id}`, { data: { hours: [14, 15] } }),
        manager.patch(`/api/reservations/${b.id}`, { data: { hours: [15, 16] } }),
      ]);
      expect(both.map((r) => r.status()).sort()).toEqual([200, 409]);
    }
    expect(await overbooked(db, 1)).toEqual([]);
  });

  test('A14 posilovna: souběžná úprava hodin nepřekročí 15 míst', async ({ manager, db }) => {
    const pairs = [];
    for (const d of DAYS) {
      const gym = { activity: 'gym', date: iso(day(d)), spots: 8 };
      pairs.push([await db.addReservation({ ...gym, hours: [14] }), await db.addReservation({ ...gym, hours: [16] })]);
    }
    await db.setLatency(50);
    for (const [a, b] of pairs) {
      const both = await Promise.all([
        manager.patch(`/api/reservations/${a.id}`, { data: { hours: [14, 15] } }),
        manager.patch(`/api/reservations/${b.id}`, { data: { hours: [15, 16] } }),
      ]);
      expect(both.map((r) => r.status()).sort()).toEqual([200, 409]);
    }
    expect(await overbooked(db, 15)).toEqual([]);
  });

  test('A12 souběžná rezervace zákazníka, ruční přidání a úprava hodin se nepřekryjí', async ({ api, manager, db }) => {
    const existing = [];
    for (const d of DAYS) existing.push(await db.addReservation({ date: iso(day(d)), hours: [14], name: 'Původní' }));
    await db.setLatency(50);
    for (const r of existing) {
      const data = reservation({ date: r.date, hours: [15], price: 100 });
      const all = await Promise.all([
        api.post(post, { data }), manager.post(`${post}/admin`, { data }), manager.patch(`${post}/${r.id}`, { data: { hours: [14, 15] } }),
      ]);
      expect(all.filter((x) => x.ok())).toHaveLength(1);
      expect(all.filter((x) => x.status() === 409)).toHaveLength(2);
    }
    expect(await overbooked(db, 1)).toEqual([]);
  });

  const yesterday = new Date(Date.now() - 86400000);
  const REFUSED: { name: string; data: Record<string, unknown> }[] = [
    { name: 'neplatný e-mail', data: reservation({ email: 'neni-email' }) },
    { name: 'datum v minulosti', data: reservation({ date: iso(yesterday) }) },
    { name: 'hodinu mimo kalendář (3:00)', data: reservation({ hours: [3] }) },
    { name: 'neznámou aktivitu', data: reservation({ activity: 'bazen' }) },
    { name: 'záporný počet míst', data: reservation({ activity: 'gym', spots: -5 }) },
    { name: 'nula míst', data: reservation({ activity: 'gym', spots: 0 }) },
    { name: 'necelý počet míst', data: reservation({ activity: 'gym', spots: 1.5 }) },
    { name: 'dvě místa na kurtu', data: reservation({ spots: 2 }) },
    { name: 'neexistující datum', data: reservation({ date: '2027-02-30' }) },
    { name: 'opakovanou hodinu', data: reservation({ hours: [14, 14] }) },
    { name: 'hodinu, která není číslo', data: { ...reservation(), hours: ['14'] } },
    { name: 'neznámý způsob platby', data: reservation({ payment: 'zdarma' }) },
    { name: 'e-mail s vloženou hlavičkou', data: reservation({ email: 'a@test.invalid\r\nBcc: b@test.invalid' }) },
    { name: 'jméno z mezer', data: reservation({ name: '   ' }) },
  ];
  for (const { name, data } of REFUSED) {
    test(`A04 server odmítne ${name}`, async ({ api, db, mail }) => {
      const res = await api.post(post, { data });
      expect(res.status()).toBe(400);
      expect((await res.json() as { error: string }).error).toBeTruthy();
      expect(await db.reservations()).toEqual([]);
      expect(await mail.requests()).toEqual([]);
    });
  }

  test('A04 server odmítne rezervaci na blokovaný termín', async ({ api, db }) => {
    await db.addBlock({ hours: [14] });
    await db.addBlock({ type: 'recurring', date: null, dow: 5 });
    await db.addBlock({ activity: 'gym', type: 'recurring', date: null, dow: 4, hours: [9] });
    const send = (over: Parameters<typeof reservation>[0]) => api.post(post, { data: reservation(over) });
    const refused = await send({ hours: [13, 14] });
    expect(refused.status()).toBe(409);
    expect(await refused.json()).toEqual({ error: 'Vybraný termín je blokovaný.' });
    expect((await send({ date: iso(day(PA)), hours: [10] })).status()).toBe(409);
    expect((await send({ date: iso(day(7 + PA)), hours: [18] })).status()).toBe(409);
    expect((await send({ activity: 'gym', hours: [9] })).status()).toBe(409);
    expect(await db.reservations()).toEqual([]);
    expect((await send({ hours: [9] })).status()).toBe(201);
    expect((await send({ activity: 'gym', hours: [14] })).status()).toBe(201);
  });

  test('A04 server neuloží cenu podvrženou prohlížečem', async ({ api, db }) => {
    expect((await api.post(post, { data: reservation({ price: 0 }) })).status()).toBe(201);
    expect((await api.post(post, { data: reservation({ activity: 'gym', hours: [9], spots: 3, price: -100 }) })).status()).toBe(201);
    expect((await db.reservations()).map((r) => r.price)).toEqual([200, 300]);
  });

  test('A04 nečitelná data vrátí 400', async ({ api, manager, db }) => {
    const { id } = await db.addReservation();
    for (const [ctx, method, url] of [[api, 'POST', post], [manager, 'POST', `${post}/admin`], [manager, 'PATCH', `${post}/${id}`],
      [manager, 'POST', '/api/blocked'], [manager, 'PATCH', '/api/settings?activity=tenis']] as const) {
      for (const body of ['{nesmysl', 'null', '[]']) {
        const res = await ctx.fetch(url, { method, headers: { 'Content-Type': 'application/json' }, data: Buffer.from(body) });
        expect(res.status(), `${method} ${url} ${body}`).toBe(400);
      }
    }
  });
});

test.describe('A04 E-maily', () => {
  test('A04 zapnuté ověřování: e-mail má souhrn a oba odkazy', async ({ api, db, mail, baseURL }) => {
    const res = await api.post(post, { data: reservation({ hours: [14, 15, 18], price: 300 }) });
    expect(await res.json()).toEqual({ ok: true, emailSent: true, emailVerification: true });
    const [{ cancel_token }] = await db.reservations();
    const mails = await mail.customer();
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: 'jana@test.invalid', subject: 'Potvrzení rezervace – TJ Sokol Kramolna' });
    for (const text of ['Dobrý den, Jana Testová,', 'Tenis · Kurt 1 · antuka', dmy(day(CT)), '14:00–16:00, 18:00–19:00',
      '300 Kč', 'Osobně při vrácení klíčů',
      `${baseURL}/api/reservations/confirm?token=${cancel_token}`,
      `${baseURL}/api/reservations/cancel?token=${cancel_token}`]) {
      expect(mails[0].text).toContain(text);
    }
    expect(mails[0].text).not.toMatch(/\{\w+\}/);
    expect(await mail.alerts()).toEqual([]);
  });

  test('A04 vypnuté ověřování: e-mail má souhrn a jen odkaz na zrušení', async ({ api, db, mail, baseURL }) => {
    await db.setVerification('gym', false);
    const res = await api.post(post, { data: reservation({ activity: 'gym', hours: [9], price: 100, payment: 'prevod' }) });
    expect(await res.json()).toEqual({ ok: true, emailSent: true, emailVerification: false });
    const [{ cancel_token }] = await db.reservations();
    const mails = await mail.customer();
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: 'jana@test.invalid', subject: 'Rezervace potvrzena – TJ Sokol Kramolna' });
    for (const text of ['Jana Testová', 'Posilovna · vstup', dmy(day(CT)), '9:00–10:00', '100 Kč', 'Převodem na účet Sokola',
      `${baseURL}/api/reservations/cancel?token=${cancel_token}`]) {
      expect(mails[0].text).toContain(text);
    }
    expect(mails[0].text).not.toContain('/confirm?');
    expect(mails[0].text).not.toMatch(/\{\w+\}/);
  });

  for (const service of ['oauth', 'gmail'] as const) {
    test(`A04 zapnuté ověřování: selhání služby ${service} upozorní správce`, async ({ api, db, mail }) => {
      await mail.reset([service]);
      const res = await api.post(post, { data: reservation() });
      expect(await res.json()).toEqual({ ok: true, emailSent: false, emailVerification: true });
      await expect.poll(async () => (await mail.alerts()).length).toBe(1);
      const [alert] = await mail.alerts();
      expect(alert).toMatchObject({ to: 'upozorneni@test.invalid', subject: 'Sokol Kramolna: selhalo odesílání e-mailu' });
      expect(alert.text).toContain('Jana Testová (jana@test.invalid)');
      expect(alert.text).toContain('HTTP 400: invalid_grant – Bad Request');
      // Náhradní služba v chybě opakuje celý požadavek; klíče z něj se nesmí dostat dál.
      expect(alert.text).toContain('[klíč]');
      for (const key of ['test-client', 'test-secret', 'test-refresh', 'testovaci-pristup']) expect(alert.text).not.toContain(key);
      await expect.poll(async () => (await db.reservations())[0].confirmed_at).not.toBeNull();
    });
  }

  test('A04 upozornění správci je bez překlepu', async ({ api, mail }) => {
    await mail.reset(['gmail']);
    await api.post(post, { data: reservation() });
    await expect.poll(async () => (await mail.alerts()).length).toBe(1);
    const [alert] = await mail.alerts();
    expect(alert.text).not.toContain('Reservace');
  });

  test('A04 vypnuté ověřování: selhání pošty upozorní správce', async ({ api, db, mail }) => {
    await db.setVerification('tenis', false);
    await mail.reset(['gmail']);
    const res = await api.post(post, { data: reservation() });
    expect(await res.json()).toEqual({ ok: true, emailSent: false, emailVerification: false });
    await expect.poll(async () => (await mail.alerts()).length).toBe(1);
    const [alert] = await mail.alerts();
    expect(alert).toMatchObject({ to: 'upozorneni@test.invalid', subject: 'Sokol Kramolna: selhalo odesílání e-mailu' });
    expect(alert.text).toContain('Jana Testová (jana@test.invalid)');
    expect(alert.text).toContain('invalid_grant');
    await expect.poll(async () => (await db.reservations())[0].confirmed_at).not.toBeNull();
  });

  test('A04 odmítnutá rezervace žádný e-mail neodešle', async ({ api, db, mail }) => {
    await db.addReservation();
    expect((await api.post(post, { data: reservation() })).status()).toBe(409);
    expect(await mail.requests()).toEqual([]);
  });
});

test.describe('A07 Potvrzení odkazem z e-mailu', () => {
  test('A07 odkaz z doručené zprávy ukáže rezervaci, potvrdí ji až tlačítko', async ({ page, api, db, mail }) => {
    await api.post(post, { data: reservation({ name: 'Jana <b>Testová</b> & syn' }) });
    const link = (await mail.customer())[0].text.match(/http\S+\/confirm\?token=\S+/)![0];
    // Kontrola pošty odkaz otevře, případně jen ověří hlavičky — nic se tím nesmí stát.
    expect((await api.get(link)).status()).toBe(200);
    expect((await page.goto(link))!.status()).toBe(200);
    for (const text of ['Tenis · Kurt 1 · antuka', dmy(day(CT)), '14:00–16:00', 'Jana <b>Testová</b> & syn', '200 Kč', 'Osobně při vrácení klíčů']) {
      await expect(page.locator('dl')).toContainText(text);
    }
    expect((await db.reservations())[0].confirmed_at).toBeNull();

    await page.getByRole('button', { name: 'Potvrdit rezervaci' }).click();
    await expect(page.getByText('Rezervace byla úspěšně potvrzena. Děkujeme!')).toBeVisible();
    const [{ confirmed_at }] = await db.reservations();
    expect(confirmed_at).not.toBeNull();

    expect((await page.goto(link))!.status()).toBe(200);
    await expect(page.getByText('Rezervace již byla potvrzena dříve. Děkujeme!')).toBeVisible();
    await expect(page.getByRole('button')).toHaveCount(0);
    await api.post(link);
    expect((await db.reservations())[0].confirmed_at).toBe(confirmed_at);
  });

  test('A07 po 60 minutách potvrdit nejde a termín je volný', async ({ page, api, db }) => {
    const inTime = await db.addReservation({ hours: [9], created_at: minutesAgo(58) });
    const late = await db.addReservation({ created_at: minutesAgo(61) });
    const url = (token: string | null) => `/api/reservations/confirm?token=${token}`;
    expect((await api.post(url(inTime.cancel_token))).status()).toBe(200);
    expect((await api.post(url(late.cancel_token))).status()).toBe(410);
    expect((await page.goto(url(late.cancel_token)))!.status()).toBe(410);
    await expect(page.getByText('Lhůta 60 minut na potvrzení vypršela a termín se uvolnil.')).toBeVisible();
    await expect(page.getByRole('button')).toHaveCount(0);
    expect((await db.reservations()).map((r) => r.confirmed_at !== null)).toEqual([true, false]);
    expect((await api.post(post, { data: reservation() })).status()).toBe(201);
  });

  test('A07 neznámý odkaz 404, odkaz bez tokenu 400, nic se nepotvrdí', async ({ page, db }) => {
    await db.addReservation();
    expect((await page.goto('/api/reservations/confirm?token=neznamy'))!.status()).toBe(404);
    await expect(page.getByText('Rezervace nebyla nalezena nebo již neexistuje.')).toBeVisible();
    expect((await page.goto('/api/reservations/confirm'))!.status()).toBe(400);
    await expect(page.getByText('Neplatný odkaz.')).toBeVisible();
    expect((await db.reservations())[0].confirmed_at).toBeNull();
  });

  test('A07 zrušenou rezervaci už potvrdit nejde', async ({ api, db }) => {
    const { cancel_token } = await db.addReservation();
    await api.post(`/api/reservations/cancel?token=${cancel_token}`);
    expect((await api.post(`/api/reservations/confirm?token=${cancel_token}`)).status()).toBe(404);
    expect((await api.get(`/api/reservations/confirm?token=${cancel_token}`)).status()).toBe(404);
  });
});

test.describe('A08 Zrušení odkazem z e-mailu', () => {
  test('A08 odkaz z doručené zprávy ukáže rezervaci, smaže ji až tlačítko a termín se uvolní', async ({ page, api, db, mail }) => {
    await db.addReservation({ hours: [18], name: 'Jiný zákazník' });
    await api.post(post, { data: reservation() });
    const link = (await mail.customer())[0].text.match(/http\S+\/cancel\?token=\S+/)![0];
    await mail.reset();

    expect((await api.get(link)).status()).toBe(200);
    expect((await page.goto(link))!.status()).toBe(200);
    await expect(page.locator('dl')).toContainText('14:00–16:00');
    expect(await db.reservations()).toHaveLength(2);
    await page.getByRole('button', { name: 'Zrušit rezervaci' }).click();
    await expect(page.getByText('Rezervace byla úspěšně zrušena.')).toBeVisible();
    expect((await db.reservations()).map((r) => r.name)).toEqual(['Jiný zákazník']);
    expect(await mail.requests()).toEqual([]);

    expect((await page.goto(link))!.status()).toBe(404);
    await expect(page.getByText('Rezervace nebyla nalezena nebo již byla zrušena.')).toBeVisible();

    await openReservation(page);
    await expect(slot(page, CT, 14)).toHaveClass(/free/);
    expect((await api.post(post, { data: reservation() })).status()).toBe(201);
  });

  test('A08 zrušit jde i potvrzenou rezervaci', async ({ api, db }) => {
    const { cancel_token } = await db.addReservation({ confirmed_at: new Date().toISOString() });
    expect((await api.post(`/api/reservations/cancel?token=${cancel_token}`)).status()).toBe(200);
    expect(await db.reservations()).toEqual([]);
  });

  test('A08 neznámý odkaz 404, odkaz bez tokenu 400, nic se nesmaže', async ({ page, api, db }) => {
    await db.addReservation({ cancel_token: null });
    expect((await page.goto('/api/reservations/cancel?token=neznamy'))!.status()).toBe(404);
    expect((await page.goto('/api/reservations/cancel'))!.status()).toBe(400);
    await expect(page.getByText('Neplatný odkaz.')).toBeVisible();
    expect((await page.goto('/api/reservations/cancel?token=null'))!.status()).toBe(404);
    expect((await api.post('/api/reservations/cancel?token=null')).status()).toBe(404);
    expect((await api.post('/api/reservations/cancel')).status()).toBe(400);
    expect(await db.reservations()).toHaveLength(1);
  });
});
