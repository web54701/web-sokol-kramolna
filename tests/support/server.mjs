// Připraví a spustí testovací prostředí (spouští ho Playwright, viz playwright.config.ts):
//   1. sestaví web a zkopíruje serverový kód do dočasné složky MIMO projekt,
//   2. založí databázi ze všech migrací + testovacího správce,
//   3. spustí náhradní poštu, weby (jeden na paralelní proces) a cron Worker.
// Mimo projekt proto, že wrangler hledá konfiguraci i v nadřazených složkách a uvnitř projektu
// by načetl skutečné klíče z .dev.vars. Prostředí navíc bez ověřených testovacích klíčů nenaběhne.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMailServer } from './mail-server.mjs';
import { STACKS, HOST, webPort, mailPort, inspectorPort, CRON_PORT, CRON_MAIL_PORT, CRON_INSPECTOR_PORT } from './ports.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TMP = join(tmpdir(), 'sokol-kramolna-testy');
const APP = join(TMP, 'app');
const WRANGLER = join(ROOT, 'node_modules/wrangler/bin/wrangler.js');
const VITE = join(ROOT, 'node_modules/vite/bin/vite.js');

const ADMIN_EMAIL = 'spravce@test.invalid';
const ADMIN_PASSWORD = 'testovaci-heslo';

const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', NO_COLOR: '1' };
// Kdyby měl vývojář přihlášení do Cloudflare v prostředí, testy ho nesmí zdědit.
for (const k of Object.keys(env)) if (/^(CLOUDFLARE_|CF_|GMAIL_|RESEND_|ALERT_|MAIL_|npm_|INIT_CWD$|PWD$|OLDPWD$)/i.test(k)) delete env[k];

const VARS = {
  GMAIL_CLIENT_ID: 'test-client',
  GMAIL_CLIENT_SECRET: 'test-secret',
  GMAIL_REFRESH_TOKEN: 'test-refresh',
  RESEND_API_KEY: 'test-resend',
  ALERT_EMAIL: 'upozorneni@test.invalid',
};
const varsFor = (port) => ({ ...VARS, MAIL_API_BASE: `http://${HOST}:${port}` });

const node = (args, cwd) => {
  try {
    return execFileSync(process.execPath, args, { cwd, env, encoding: 'utf8', stdio: 'pipe' });
  } catch (err) {
    console.error(err.stdout, err.stderr);
    throw err;
  }
};
const stateDir = (i) => join(TMP, `state-${i}`);

function buildApp() {
  rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  mkdirSync(APP, { recursive: true });
  node([VITE, 'build', '--outDir', join(APP, 'dist'), '--emptyOutDir'], ROOT);

  for (const dir of ['src', 'functions', 'cron-worker']) {
    cpSync(join(ROOT, dir), join(APP, dir), {
      recursive: true,
      filter: (src) => !/[\\/](\.wrangler|\.dev\.vars[^\\/]*|\.env[^\\/]*)$/.test(src),
    });
  }
  cpSync(join(ROOT, 'tests/support/test-function.ts'), join(APP, 'functions/__test.ts'));
  cpSync(join(ROOT, 'tests/support/slow-db.ts'), join(APP, 'functions/_middleware.ts'));

  const routesFile = join(APP, 'dist/_routes.json');
  const routes = JSON.parse(readFileSync(routesFile, 'utf8'));
  routes.include.push('/__test');
  writeFileSync(routesFile, JSON.stringify(routes));

  // Vlastní konfigurace: smyšlené ID databáze, nic nemíří na skutečné prostředí.
  const compatibility_date = readFileSync(join(ROOT, 'wrangler.jsonc'), 'utf8')
    .match(/"compatibility_date":\s*"([^"]+)"/)[1];
  writeFileSync(join(APP, 'wrangler.jsonc'), JSON.stringify({
    name: 'sokol-kramolna-test',
    pages_build_output_dir: 'dist',
    compatibility_date,
    d1_databases: [{ binding: 'DB', database_name: 'test-db', database_id: 'test-db' }],
    r2_buckets: [{ binding: 'MEDIA', bucket_name: 'test-media' }],
  }));

  writeFileSync(join(APP, 'cron-worker/.dev.vars'),
    Object.entries(varsFor(CRON_MAIL_PORT)).map(([k, v]) => `${k}=${v}`).join('\n'));
}

function createDatabase() {
  const migrations = readdirSync(join(ROOT, 'migrations')).filter((f) => f.endsWith('.sql')).sort()
    .map((f) => readFileSync(join(ROOT, 'migrations', f), 'utf8'));
  const hash = node([join(ROOT, 'scripts/hash-password.mjs'), ADMIN_PASSWORD], ROOT).trim();
  const seed = `
INSERT INTO users (id, email, name, password_hash, created_at)
VALUES (1, '${ADMIN_EMAIL}', 'Testovací správce', '${hash}', '2026-01-01T00:00:00.000Z');
-- Většina testů běží s kurtem otevřeným celoročně, aby výsledek nezávisel na ročním období.
-- Skutečné hodnoty z migrace zůstávají v migrated_settings a mají vlastní testy (tests/provoz.spec.ts).
CREATE TABLE migrated_settings AS SELECT * FROM settings;
UPDATE settings SET season_from = NULL, season_to = NULL;
CREATE TABLE seed_users AS SELECT * FROM users;
CREATE TABLE seed_content_objects AS SELECT * FROM content_objects;
CREATE TABLE seed_settings AS SELECT * FROM settings;`;
  const file = join(TMP, 'databaze.sql');
  writeFileSync(file, [...migrations, seed].join('\n;\n'));
  node([WRANGLER, 'd1', 'execute', 'test-db', '--local', '--yes', '--persist-to', stateDir(0), '--file', file], APP);
  for (let i = 1; i < STACKS; i++) cpSync(stateDir(0), stateDir(i), { recursive: true });
}

function startWrangler(label, args, cwd) {
  const child = spawn(process.execPath, [WRANGLER, ...args], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { log = (log + d).slice(-20000); });
  // Prodleva: při běžném ukončení testů Playwright mezitím ukončí i tento proces.
  child.on('exit', (code) => setTimeout(() => {
    console.error(`${label} skončil (kód ${code}):\n${log}`);
    process.exit(1);
  }, 1000));
  process.on('exit', () => child.kill());
}

async function waitFor(url, init) {
  for (let i = 0; i < 240; i++) {
    try {
      if ((await fetch(url, init)).ok) return;
    } catch { /* server ještě neběží */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server ${url} se nespustil.`);
}

buildApp();
createDatabase();

const stacks = Array.from({ length: STACKS }, (_, i) => i);
await Promise.all([...stacks.map(mailPort), CRON_MAIL_PORT].map((p) => startMailServer(HOST, p)));

for (const i of stacks) {
  startWrangler(`web ${i}`, ['pages', 'dev', '--ip', HOST, '--port', String(webPort(i)), '--inspector-port', String(inspectorPort(i)),
    '--persist-to', stateDir(i), '--d1', 'DB=test-db', 
    ...Object.entries(varsFor(mailPort(i))).flatMap(([k, v]) => ['--binding', `${k}=${v}`])], APP);
}
startWrangler('cron', ['dev', '-c', 'wrangler.jsonc', '--test-scheduled', '--ip', HOST, '--port', String(CRON_PORT), '--inspector-port', String(CRON_INSPECTOR_PORT),
  '--persist-to', join(TMP, 'state-cron')], join(APP, 'cron-worker'));

// Pojistka: web musí mít přesně testovací klíče, jinak se prostředí nespustí.
await Promise.all(stacks.map(async (i) => {
  const url = `http://${HOST}:${webPort(i)}/__test`;
  await waitFor(url, { method: 'POST', body: '{}' });
  const res = await fetch(url, { method: 'PUT', body: JSON.stringify(varsFor(mailPort(i))) });
  if (!res.ok) throw new Error(`Web nemá testovací klíče: ${await res.text()}`);
}));
// Cron Worker nemá fetch; stačí, že odpovídá na portu (stav nezkoumáme).
for (let i = 0; ; i++) {
  try { await fetch(`http://${HOST}:${CRON_PORT}/`); break; } catch (err) {
    if (i > 240) throw err;
    await new Promise((r) => setTimeout(r, 250));
  }
}
console.log('PROSTREDI PRIPRAVENO');
