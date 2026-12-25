// Náhradní poštovní server: napodobuje Google OAuth, Gmail API a Resend.
// Nic neodesílá, zprávy jen ukládá do paměti a vydá je testům.
import { createServer } from 'node:http';

const read = async (req) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
};

export function startMailServer(host, port) {
  let requests = [];
  let failing = [];

  const server = createServer(async (req, res) => {
    const send = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };
    const body = await read(req);

    // Ovládání z testů
    if (req.url === '/__requests') return send(200, requests);
    if (req.url === '/__reset') {
      requests = [];
      failing = JSON.parse(body || '{}').failing ?? [];
      return send(200, { ok: true });
    }

    const service = { '/token': 'oauth', '/gmail/v1/users/me/messages/send': 'gmail', '/emails': 'resend' }[req.url];
    if (!service) return send(404, { error: `Neznámá adresa ${req.url}` });

    const failed = failing.includes(service);
    requests.push({ service, failed, authorization: req.headers.authorization ?? null, body });
    // Služba v popisu chyby zopakuje celý požadavek i s klíči; do upozornění se dostat nesmí.
    if (failed) return send(400, { error: 'invalid_grant', error_description: `Bad Request ${req.headers.authorization ?? ''} ${body.slice(0, 200)}` });
    return send(200, service === 'oauth' ? { access_token: 'testovaci-pristup' } : { id: 'test' });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
}
