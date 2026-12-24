// Obnova Gmail refresh tokenu pro odesílání e-mailů (postup viz GMAIL.md).
//
//   npm run gmail:token             otevře přihlášení Google a nový token uloží do .dev.vars
//   npm run gmail:token -- --check  jen ověří, že uložený token funguje
//
// Běží jen na tomto počítači. Tokeny ani hesla nikam nevypisuje.

import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const ENV_FILE = new URL('../.dev.vars', import.meta.url);
const PORT = 8765;
const START_URL = `http://localhost:${PORT}/`;
// Musí být přesně takto v Google Cloud: Clients → Authorized redirect URIs.
const REDIRECT_URI = `http://localhost:${PORT}/callback`;
const SCOPE = 'https://www.googleapis.com/auth/gmail.send';
const TOKEN_LINE = /^GMAIL_REFRESH_TOKEN=[^\r\n]*/m;
const TIMEOUT_MIN = 15;

function readVar(name) {
  const value = readFileSync(ENV_FILE, 'utf8').match(new RegExp(`^${name}=([^\\r\\n]*)`, 'm'))?.[1].trim();
  if (!value) throw new Error(`V souboru .dev.vars chybí ${name}.`);
  return value;
}

async function requestToken(params) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    signal: AbortSignal.timeout(20_000),
    body: new URLSearchParams({
      client_id: readVar('GMAIL_CLIENT_ID'),
      client_secret: readVar('GMAIL_CLIENT_SECRET'),
      ...params,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Google odpověděl: ${data.error} – ${data.error_description ?? ''}`);
  return data;
}

const verify = refreshToken => requestToken({ grant_type: 'refresh_token', refresh_token: refreshToken });

/** Vymění kód z přihlášení za token, ověří ho a teprve pak přepíše .dev.vars. */
async function saveNewToken(code) {
  const data = await requestToken({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI });
  if (!data.refresh_token) throw new Error('Google nevrátil refresh token.');
  if (!(data.scope ?? '').split(' ').includes(SCOPE)) throw new Error('Nebylo povoleno odesílání e-mailů.');
  await verify(data.refresh_token);

  const line = `GMAIL_REFRESH_TOKEN=${data.refresh_token}`;
  const content = readFileSync(ENV_FILE, 'utf8');
  writeFileSync(ENV_FILE, TOKEN_LINE.test(content)
    ? content.replace(TOKEN_LINE, () => line)
    : `${content.replace(/\s*$/, '')}\n${line}\n`);
}

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  execFile(cmd, args, () => { /* když se prohlížeč neotevře, adresa je vypsaná níže */ });
}

function signIn() {
  const state = randomBytes(16).toString('hex');
  const authUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: readVar('GMAIL_CLIENT_ID'),
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state,
  });

  return new Promise((resolve, reject) => {
    let used = false;
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, START_URL);
      if (url.pathname === '/') {
        res.writeHead(302, { Location: authUrl, Connection: 'close' }).end();
        return;
      }
      if (url.pathname !== '/callback' || url.searchParams.get('state') !== state || used) {
        res.writeHead(404, { Connection: 'close' }).end();
        return;
      }
      used = true;

      let error = null;
      try {
        const denied = url.searchParams.get('error');
        if (denied) throw new Error(`Google přihlášení nepovolil: ${denied}`);
        await saveNewToken(url.searchParams.get('code') ?? '');
      } catch (err) {
        error = err;
      }
      const message = error ? 'Nepovedlo se. Podrobnosti jsou v terminálu.' : 'Hotovo, toto okno můžete zavřít.';
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' })
        .end(`<!DOCTYPE html><meta charset="utf-8"><p style="font:18px system-ui;margin:80px">${message}</p>`);
      clearTimeout(timer);
      server.close(() => (error ? reject(error) : resolve()));
      server.closeIdleConnections();
    });
    const timer = setTimeout(() => {
      server.close();
      server.closeAllConnections();
      reject(new Error(`Přihlášení neproběhlo do ${TIMEOUT_MIN} minut.`));
    }, TIMEOUT_MIN * 60_000);

    server.on('error', err => { clearTimeout(timer); reject(err); });
    server.listen(PORT, 'localhost', () => {
      console.log(`Přihlaste se v prohlížeči. Pokud se neotevřel, zadejte adresu ${START_URL}`);
      openBrowser(START_URL);
    });
  });
}

try {
  if (process.argv.includes('--check')) {
    await verify(readVar('GMAIL_REFRESH_TOKEN'));
    console.log('Token v .dev.vars funguje.');
  } else {
    await signIn();
    console.log('Nový token je ověřený a uložený v .dev.vars.');
    console.log('Ještě ho zkopírujte do Cloudflare (Production i Preview) a web znovu nasaďte – viz GMAIL.md, krok 5.');
  }
} catch (err) {
  console.error(`Chyba: ${err.message}`);
  process.exitCode = 1;
}
