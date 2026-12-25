import { test as base, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { MailBox } from './support/fixtures.ts';
import { HOST, CRON_PORT, CRON_MAIL_PORT } from './support/ports.mjs';

// Cron Worker běží jen jeden, testy proto jdou za sebou a používají vlastní schránku.
base.describe.configure({ mode: 'serial' });

const mail = new MailBox(`http://${HOST}:${CRON_MAIL_PORT}`);
const run = async () => { expect((await fetch(`http://${HOST}:${CRON_PORT}/__scheduled?cron=0+9+1+*+*`)).status).toBe(200); };

base('A35 platný přístup: správci odejde „v pořádku“', async () => {
  await mail.reset();
  await run();
  await expect.poll(async () => (await mail.alerts()).length).toBe(1);
  expect((await mail.alerts())[0]).toMatchObject({
    to: 'upozorneni@test.invalid', subject: 'Sokol Kramolna: Gmail token v pořádku',
  });
  expect(await mail.customer()).toEqual([]);
});

base('A35 neplatný přístup: správci odejde „expiroval“ s chybou', async () => {
  await mail.reset(['oauth']);
  await run();
  await expect.poll(async () => (await mail.alerts()).length).toBe(1);
  const [alert] = await mail.alerts();
  expect(alert.subject).toBe('Sokol Kramolna: Gmail token expiroval');
  expect(alert.text).toContain('invalid_grant');
  expect(alert.text).toContain('GMAIL.md');
  for (const key of ['test-client', 'test-secret', 'test-refresh']) expect(alert.text).not.toContain(key);
});

base('A35 spouští se 1. den v měsíci v 9:00 UTC', () => {
  expect(readFileSync('cron-worker/wrangler.jsonc', 'utf8')).toMatch(/"crons":\s*\["0 9 1 \* \*"\]/);
});
