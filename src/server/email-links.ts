/// <reference types="@cloudflare/workers-types" />

// Stránky za odkazy v e-mailu. Otevření odkazu (GET) jen ukáže rezervaci — odkaz může
// otevřít i kontrola pošty. Potvrzení a zrušení provede až tlačítko (POST).

import { describeReservation, type ReservationEmailData } from './email.ts';
import { holdCutoff } from './occupancy.ts';

interface LinkEnv { DB: D1Database }

type LinkRow = Omit<ReservationEmailData, 'hours'> & {
  hours: string; spots: number; created_at: string; confirmed_at: string | null;
};

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const STYLE = `
*{box-sizing:border-box}
body{margin:0;background:#f5efe2;color:#1f2b25;font-family:system-ui,sans-serif;line-height:1.5}
main{max-width:480px;margin:0 auto;padding:48px 20px}
h1{font-size:1.5rem;margin:0 0 12px;color:#1a3a2e}
p{font-size:1.1rem;margin:0 0 20px}
dl{margin:0 0 24px;background:#fff;border:1px solid #d9d2c0;border-radius:12px;padding:6px 18px}
dl div{display:flex;justify-content:space-between;gap:16px;padding:9px 0;border-bottom:1px solid #ece6d8}
dl div:last-child{border-bottom:0}
dt{color:#5a675f;flex-shrink:0}
dd{margin:0;font-weight:600;text-align:right;overflow-wrap:anywhere;min-width:0}
button{width:100%;min-height:48px;border:0;border-radius:10px;background:#1a3a2e;color:#fff;font:inherit;font-weight:600;cursor:pointer}
button.cancel{background:#a8431f}
a{display:inline-block;margin-top:20px;color:#1a3a2e}`;

function page(opts: { title: string; text: string; status?: number; reservation?: LinkRow; button?: { label: string; cls?: string } }): Response {
  const { title, text, status = 200, reservation: r, button } = opts;
  let details = '';
  if (r) {
    const d = describeReservation({ ...r, hours: JSON.parse(r.hours) as number[] });
    const rows = [
      ['Sportoviště', d.activity], ['Datum', d.date], ['Čas', d.hours],
      ...(r.activity === 'gym' ? [['Míst', String(r.spots)]] : []),
      ['Jméno', d.name], ['Cena', `${d.price} Kč`], ['Platba', d.payment],
    ];
    details = `<dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}</dl>`;
  }
  // Formulář bez action se odešle na stejnou adresu, tedy i se stejným tokenem.
  const form = button ? `<form method="post"><button${button.cls ? ` class="${button.cls}"` : ''}>${button.label}</button></form>` : '';
  return new Response(`<!DOCTYPE html><html lang="cs"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · TJ Sokol Kramolna</title><style>${STYLE}</style></head><body><main><h1>${title}</h1><p>${escapeHtml(text)}</p>${details}${form}<a href="/">Přejít na web Sokola</a></main></body></html>`, {
    status,
    headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
}

/** Text průvodce z CMS (zóna resv.texts). */
async function uiText(env: LinkEnv, key: string, fallback: string): Promise<string> {
  try {
    const { results } = await env.DB.prepare(
      "SELECT data FROM content_objects WHERE zone = 'resv.texts' AND hidden = 0"
    ).all<{ data: string }>();
    for (const r of results) {
      const d = JSON.parse(r.data) as { key?: string; text?: string };
      if (d.key === key && d.text) return d.text;
    }
  } catch {
    // tabulka content_objects nemusí existovat — použije se fallback
  }
  return fallback;
}

const findByToken = (env: LinkEnv, token: string) => env.DB.prepare(
  'SELECT activity, date, hours, spots, name, email, payment, price, created_at, confirmed_at FROM reservations WHERE cancel_token = ?'
).bind(token).first<LinkRow>();

const invalidLink = async (env: LinkEnv) =>
  page({ title: 'Neplatný odkaz', text: await uiText(env, 'email_link_invalid', 'Neplatný odkaz.'), status: 400 });

export async function handleConfirmLink(request: Request, env: LinkEnv): Promise<Response> {
  const token = new URL(request.url).searchParams.get('token');
  if (!token) return invalidLink(env);
  const title = 'Potvrzení rezervace';

  if (request.method === 'POST') {
    const { meta } = await env.DB.prepare(
      'UPDATE reservations SET confirmed_at = ? WHERE cancel_token = ? AND confirmed_at IS NULL AND created_at > ?'
    ).bind(new Date().toISOString(), token, holdCutoff()).run();
    if (meta.changes > 0) {
      return page({
        title, reservation: await findByToken(env, token) ?? undefined,
        text: await uiText(env, 'email_confirm_ok', 'Rezervace byla úspěšně potvrzena. Děkujeme!'),
      });
    }
  }

  const reservation = await findByToken(env, token);
  if (!reservation) {
    return page({ title, status: 404, text: await uiText(env, 'email_confirm_notfound', 'Rezervace nebyla nalezena nebo již neexistuje.') });
  }
  if (reservation.confirmed_at) {
    return page({ title, reservation, text: await uiText(env, 'email_confirm_already', 'Rezervace již byla potvrzena dříve. Děkujeme!') });
  }
  if (reservation.created_at <= holdCutoff()) {
    return page({
      title, reservation, status: 410,
      text: await uiText(env, 'email_confirm_expired', 'Lhůta 60 minut na potvrzení vypršela a termín se uvolnil. Založte prosím rezervaci znovu.'),
    });
  }
  return page({
    title, reservation, button: { label: 'Potvrdit rezervaci' },
    text: await uiText(env, 'email_confirm_ask', 'Zkontrolujte údaje a rezervaci potvrďte tlačítkem.'),
  });
}

export async function handleCancelLink(request: Request, env: LinkEnv): Promise<Response> {
  const token = new URL(request.url).searchParams.get('token');
  if (!token) return invalidLink(env);
  const title = 'Zrušení rezervace';
  const notFound = async () =>
    page({ title, status: 404, text: await uiText(env, 'email_cancel_notfound', 'Rezervace nebyla nalezena nebo již byla zrušena.') });

  if (request.method === 'POST') {
    const { meta } = await env.DB.prepare('DELETE FROM reservations WHERE cancel_token = ?').bind(token).run();
    if (meta.changes === 0) return notFound();
    return page({ title, text: await uiText(env, 'email_cancel_ok', 'Rezervace byla úspěšně zrušena.') });
  }

  const reservation = await findByToken(env, token);
  if (!reservation) return notFound();
  return page({
    title, reservation, button: { label: 'Zrušit rezervaci', cls: 'cancel' },
    text: await uiText(env, 'email_cancel_ask', 'Opravdu chcete tuto rezervaci zrušit? Zrušení nejde vrátit.'),
  });
}
