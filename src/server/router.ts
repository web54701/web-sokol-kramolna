/// <reference types="@cloudflare/workers-types" />

// Společný router API. Používá ho jak produkční Pages Function
// (functions/[[path]].ts), tak lokální dev Worker (src/worker.ts).

import { handleLogin, handleLogout, handleMe } from './auth.ts';
import {
  handleGetContent,
  handleCreateContent,
  handlePatchContent,
  handleDeleteContent,
  handleReorderContent,
  handleListRevisions,
} from './content.ts';
import {
  handleGetUsers,
  handleCreateUser,
  handlePatchUser,
  handleDeleteUser,
} from './users.ts';
import {
  handleServeMedia,
  handleUploadMedia,
  handleListMedia,
  handleDeleteMedia,
} from './media.ts';
import {
  sendAlert,
  sendConfirmationEmail,
  sendConfirmedEmail,
} from './email.ts';
import { insertIfFree, isBlocked, updateHoursIfFree } from './occupancy.ts';
import { closedReason, parseHours, parseReservation, type ReservationInput } from './reservation-input.ts';
import { getSettings } from './settings.ts';
import { BadBody, readJson } from './http.ts';
import { isActivity, isEmail, type Activity } from '../shared/reservation-rules.ts';
import {
  handleReservationAdminSession,
  isReservationAdmin,
  requireReservationAdmin,
} from './reservation-admin.ts';

export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  GMAIL_CLIENT_ID: string;
  GMAIL_CLIENT_SECRET: string;
  GMAIL_REFRESH_TOKEN: string;
  RESEND_API_KEY: string;
  ALERT_EMAIL: string;
  /** Jen pro testy — viz mailUrl v email.ts. */
  MAIL_API_BASE?: string;
}

/** Minimum z ExecutionContext, které router potřebuje — má ho i PagesFunction context. */
export interface WaitUntilCtx {
  waitUntil(promise: Promise<unknown>): void;
}

interface ReservationRow {
  id: number;
  activity: string;
  date: string;
  hours: string;
  spots: number;
  name: string;
  email: string;
  phone: string;
  note: string;
  payment: string;
  price: number;
  created_at: string;
  cancel_token: string | null;
  confirmed_at: string | null;
}

interface BlockedSlotRow {
  id: number;
  activity: string;
  type: string;
  dow: number | null;
  date: string | null;
  hours: string | null;
  note: string;
  note_public: number;
}

interface BlockedSlotBody {
  activity: string;
  type: 'recurring' | 'specific';
  dow?: number;
  date?: string;
  hours?: number[] | null;
  note?: string;
  note_public?: boolean;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function html(body: string, status = 200): Response {
  return new Response(`<!DOCTYPE html><html lang="cs"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rezervace · TJ Sokol Kramolna</title><style>body{font-family:system-ui,sans-serif;max-width:480px;margin:80px auto;padding:0 24px;color:#222}p{font-size:1.1rem;line-height:1.6}</style></head><body><p>${body}</p></body></html>`, {
    status,
    headers: { 'Content-Type': 'text/html; charset=UTF-8' },
  });
}

/** Text průvodce z CMS (zóna resv.texts) — pro návratové stránky z e-mailu. */
async function getUiText(env: Env, key: string, fallback: string): Promise<string> {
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

async function handleGetSettings(request: Request, env: Env): Promise<Response> {
  const activity = new URL(request.url).searchParams.get('activity');
  if (!activity) return json({ error: 'Missing activity' }, 400);

  if (!isActivity(activity)) return json({ error: 'Neznámá aktivita.' }, 400);
  return json(await getSettings(env.DB, activity));
}

async function handlePatchSettings(request: Request, env: Env): Promise<Response> {
  const activity = new URL(request.url).searchParams.get('activity');
  if (!activity) return json({ error: 'Missing activity' }, 400);

  const body = await readJson(request) as { email_verification?: boolean };
  if (body.email_verification === undefined) return json({ error: 'Missing email_verification' }, 400);

  await env.DB.prepare(
    'INSERT INTO settings (activity, email_verification) VALUES (?, ?) ON CONFLICT(activity) DO UPDATE SET email_verification = excluded.email_verification'
  ).bind(activity, body.email_verification ? 1 : 0).run();

  return json({ ok: true });
}

/** Veřejný kalendář: jen obsazené časy, žádné osobní údaje. */
async function handleGetReservations(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const activity = url.searchParams.get('activity');
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');

  if (!activity || !from || !to) {
    return json({ error: 'Missing parameters: activity, from, to' }, 400);
  }

  const { results } = await env.DB.prepare(
    'SELECT date, hours, spots FROM reservations WHERE activity = ? AND date >= ? AND date <= ? ORDER BY date, id'
  ).bind(activity, from, to).all<Pick<ReservationRow, 'date' | 'hours' | 'spots'>>();

  return json(results.map(r => ({ ...r, hours: JSON.parse(r.hours) as number[] })));
}

/** Správa: celé rezervace včetně kontaktů (bez tokenu z e-mailového odkazu). */
async function handleGetAdminReservations(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const activity = url.searchParams.get('activity');
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');

  if (!activity || !from || !to) {
    return json({ error: 'Missing parameters: activity, from, to' }, 400);
  }

  const { results } = await env.DB.prepare(
    'SELECT id, activity, date, hours, spots, name, email, phone, note, payment, price, created_at, confirmed_at FROM reservations WHERE activity = ? AND date >= ? AND date <= ? ORDER BY date, id'
  ).bind(activity, from, to).all<Omit<ReservationRow, 'cancel_token'>>();

  return json(results.map(r => ({ ...r, hours: JSON.parse(r.hours) as number[] })));
}

/** Upozorní správce, že zákazníkovi nešel odeslat e-mail o rezervaci. */
function alertEmailFailure(env: Env, body: ReservationInput, error: unknown): Promise<void> {
  return sendAlert(
    env,
    'Sokol Kramolna: selhalo odesílání e-mailu',
    `Nepodařilo se odeslat potvrzovací e-mail zákazníkovi ${body.name} (${body.email}).\n\nRezervace byla automaticky potvrzena.\n\nChyba: ${error}\n\nPravděpodobná příčina: expirovaný Gmail refresh token. Postup obnovy viz GMAIL.md.`,
  ).catch(alertErr => console.error('Alert send failed:', alertErr));
}

/** Odmítnutí zápisu: řekne, zda je termín blokovaný, nebo obsazený. */
async function takenResponse(
  env: Env, r: { activity: Activity; date: string; hours: number[] }, takenText: string,
): Promise<Response> {
  const blocked = await isBlocked(env.DB, r.activity, r.date, r.hours);
  return json({ error: blocked ? 'Vybraný termín je blokovaný.' : takenText }, 409);
}

async function handlePostReservation(
  request: Request,
  env: Env,
  ctx: WaitUntilCtx,
): Promise<Response> {
  const input = parseReservation(await readJson(request), { emailRequired: true });
  if (typeof input === 'string') return json({ error: input }, 400);
  const settings = await getSettings(env.DB, input.activity);
  const closed = closedReason(input.date, input.hours, settings, new Date());
  if (closed) return json({ error: closed }, 400);

  const token = crypto.randomUUID();
  const emailVerification = settings.email_verification;
  const id = await insertIfFree(env.DB, {
    ...input,
    cancel_token: token,
    // Bez ověřování platí rezervace hned, se zapnutým čeká na potvrzení odkazem.
    confirmed_at: emailVerification ? null : new Date().toISOString(),
  });
  if (id === null) return takenResponse(env, input, 'Vybraný termín byl mezitím obsazen.');

  const origin = new URL(request.url).origin;
  let emailSent = false;
  let emailError: unknown = null;

  if (emailVerification) {
    try {
      await sendConfirmationEmail(env, input, token, origin);
      emailSent = true;
    } catch (err) {
      emailError = err;
      console.error('Email send failed:', err);
    }

    if (!emailSent) {
      ctx.waitUntil(
        Promise.all([
          env.DB.prepare('UPDATE reservations SET confirmed_at = ? WHERE cancel_token = ?')
            .bind(new Date().toISOString(), token).run()
            .catch(dbErr => console.error('Auto-confirm failed:', dbErr)),
          alertEmailFailure(env, input, emailError),
        ])
      );
    }
  } else {
    try {
      await sendConfirmedEmail(env, input, token, origin);
      emailSent = true;
    } catch (err) {
      console.error('Confirmed email send failed:', err);
      ctx.waitUntil(alertEmailFailure(env, input, err));
    }
  }

  return json({ ok: true, emailSent, emailVerification }, 201);
}

async function handlePatchReservation(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const idStr = url.pathname.split('/').pop();
  const id = idStr ? parseInt(idStr, 10) : NaN;

  if (isNaN(id)) return json({ error: 'Invalid id' }, 400);

  const { hours, name, email, phone } = await readJson(request);

  if (hours === undefined && name === undefined && email === undefined && phone === undefined) {
    return json({ error: 'Nothing to update' }, 400);
  }

  const row = await env.DB.prepare(
    'SELECT activity, date, hours FROM reservations WHERE id = ?'
  ).bind(id).first<{ activity: Activity; date: string; hours: string }>();

  if (!row) return json({ error: 'Not found' }, 404);

  // Nejdřív se zkontroluje všechno, aby se při chybě neuložila jen část změn.
  const texts: [column: string, value: string][] = [];
  if (name !== undefined) {
    const value = String(name).trim();
    if (!value) return json({ error: 'Jméno nesmí být prázdné.' }, 400);
    texts.push(['name', value]);
  }
  if (email !== undefined) {
    const value = String(email).trim();
    if (value && !isEmail(value)) return json({ error: 'Zadejte platný e-mail.' }, 400);
    texts.push(['email', value]);
  }
  if (phone !== undefined) texts.push(['phone', String(phone).trim()]);

  if (hours !== undefined) {
    const wanted = parseHours(hours);
    if (!wanted) return json({ error: 'Neplatné hodiny.' }, 400);
    // Provozní doba se hlídá jen u přidaných hodin: dřívější rezervaci musí jít zkrátit.
    const current = JSON.parse(row.hours) as number[];
    const added = wanted.filter(h => !current.includes(h));
    const closed = closedReason(row.date, added, await getSettings(env.DB, row.activity), new Date());
    if (added.length > 0 && closed) return json({ error: closed }, 400);
    if (!await updateHoursIfFree(env.DB, id, row.activity, wanted)) {
      return takenResponse(env, { ...row, hours: added }, 'Vybraný termín koliduje s jinou rezervací.');
    }
  }

  if (texts.length > 0) {
    await env.DB.prepare(`UPDATE reservations SET ${texts.map(([column]) => `${column} = ?`).join(', ')} WHERE id = ?`)
      .bind(...texts.map(([, value]) => value), id).run();
  }

  return json({ ok: true });
}

async function handleAdminReservation(request: Request, env: Env): Promise<Response> {
  const input = parseReservation(await readJson(request), { emailRequired: false });
  if (typeof input === 'string') return json({ error: input }, 400);
  const closed = closedReason(input.date, input.hours, await getSettings(env.DB, input.activity), new Date());
  if (closed) return json({ error: closed }, 400);

  const id = await insertIfFree(env.DB, { ...input, cancel_token: null, confirmed_at: new Date().toISOString() });
  if (id === null) return takenResponse(env, input, 'Vybraný termín je obsazen.');

  return json({ ok: true, id }, 201);
}

async function handleGetBlocked(request: Request, env: Env): Promise<Response> {
  const activity = new URL(request.url).searchParams.get('activity');
  if (!activity) return json({ error: 'Missing activity' }, 400);

  const { results } = await env.DB.prepare(
    'SELECT * FROM blocked_slots WHERE activity = ? ORDER BY type, dow, date'
  ).bind(activity).all<BlockedSlotRow>();

  const admin = isReservationAdmin(request);
  const slots = results.map(r => ({
    ...r,
    // Neveřejnou poznámku vidí jen správce.
    note: admin || r.note_public === 1 ? r.note : '',
    hours: r.hours ? JSON.parse(r.hours) as number[] : null,
    note_public: r.note_public === 1,
  }));
  return json(slots);
}

async function handlePostBlocked(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request) as unknown as BlockedSlotBody;
  const { activity, type, dow, date, hours } = body;

  if (!activity || !type) return json({ error: 'Chybí activity nebo type.' }, 400);
  if (type === 'recurring' && dow === undefined) return json({ error: 'Chybí dow.' }, 400);
  if (type === 'specific' && !date) return json({ error: 'Chybí date.' }, 400);

  const result = await env.DB.prepare(
    'INSERT INTO blocked_slots (activity, type, dow, date, hours, note, note_public) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).bind(
    activity, type,
    type === 'recurring' ? (dow ?? null) : null,
    type === 'specific' ? (date ?? null) : null,
    hours != null ? JSON.stringify(hours) : null,
    body.note ?? '',
    body.note_public ? 1 : 0,
  ).run();

  return json({ ok: true, id: result.meta.last_row_id }, 201);
}

async function handlePatchBlocked(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const idStr = url.pathname.split('/').pop();
  const id = idStr ? parseInt(idStr, 10) : NaN;
  if (isNaN(id)) return json({ error: 'Invalid id' }, 400);

  const body = await readJson(request) as unknown as BlockedSlotBody;
  const { type, dow, date, hours, note, note_public } = body;

  if (!type) return json({ error: 'Chybí type.' }, 400);

  await env.DB.prepare(
    'UPDATE blocked_slots SET type=?, dow=?, date=?, hours=?, note=?, note_public=? WHERE id=?'
  ).bind(
    type,
    type === 'recurring' ? (dow ?? null) : null,
    type === 'specific' ? (date ?? null) : null,
    hours != null ? JSON.stringify(hours) : null,
    note ?? '',
    note_public ? 1 : 0,
    id,
  ).run();

  return json({ ok: true });
}

async function handleDeleteBlocked(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const idStr = url.pathname.split('/').pop();
  const id = idStr ? parseInt(idStr, 10) : NaN;
  if (isNaN(id)) return json({ error: 'Invalid id' }, 400);

  await env.DB.prepare('DELETE FROM blocked_slots WHERE id = ?').bind(id).run();
  return json({ ok: true });
}

async function handleDeleteReservation(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const idStr = url.pathname.split('/').pop();
  const id = idStr ? parseInt(idStr, 10) : NaN;

  if (isNaN(id)) return json({ error: 'Invalid id' }, 400);

  const { success } = await env.DB.prepare(
    'DELETE FROM reservations WHERE id = ?'
  ).bind(id).run();

  return json({ ok: success });
}

async function handleAdminConfirm(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const idStr = url.pathname.split('/').pop();
  const id = idStr ? parseInt(idStr, 10) : NaN;

  if (isNaN(id)) return json({ error: 'Invalid id' }, 400);

  const result = await env.DB.prepare(
    'UPDATE reservations SET confirmed_at = ? WHERE id = ? AND confirmed_at IS NULL'
  ).bind(new Date().toISOString(), id).run();

  return json({ ok: result.meta.changes > 0 });
}

async function handleConfirmReservation(request: Request, env: Env): Promise<Response> {
  const token = new URL(request.url).searchParams.get('token');
  if (!token) return html(await getUiText(env, 'email_link_invalid', 'Neplatný odkaz.'), 400);

  const result = await env.DB.prepare(
    'UPDATE reservations SET confirmed_at = ? WHERE cancel_token = ? AND confirmed_at IS NULL'
  ).bind(new Date().toISOString(), token).run();

  if (result.meta.changes === 0) {
    const row = await env.DB.prepare(
      'SELECT confirmed_at FROM reservations WHERE cancel_token = ?'
    ).bind(token).first<{ confirmed_at: string | null }>();

    if (row?.confirmed_at) return html(await getUiText(env, 'email_confirm_already', 'Rezervace již byla potvrzena dříve. Děkujeme!'));
    return html(await getUiText(env, 'email_confirm_notfound', 'Rezervace nebyla nalezena nebo již neexistuje.'), 404);
  }

  return html(await getUiText(env, 'email_confirm_ok', 'Rezervace byla úspěšně potvrzena. Děkujeme!'));
}

async function handleCancelReservation(request: Request, env: Env): Promise<Response> {
  const token = new URL(request.url).searchParams.get('token');
  if (!token) return html(await getUiText(env, 'email_link_invalid', 'Neplatný odkaz.'), 400);

  const result = await env.DB.prepare(
    'DELETE FROM reservations WHERE cancel_token = ?'
  ).bind(token).run();

  if (result.meta.changes === 0) {
    return html(await getUiText(env, 'email_cancel_notfound', 'Rezervace nebyla nalezena nebo již byla zrušena.'), 404);
  }

  return html(await getUiText(env, 'email_cancel_ok', 'Rezervace byla úspěšně zrušena.'));
}

/**
 * Obslouží API cestu. Vrací null, pokud request žádné API routě neodpovídá —
 * volající pak servíruje statický obsah (Pages automaticky, dev Worker přes ASSETS).
 */
export async function routeRequest(
  request: Request,
  env: Env,
  ctx: WaitUntilCtx,
): Promise<Response | null> {
  try {
    return await dispatch(request, env, ctx);
  } catch (err) {
    if (err instanceof BadBody) return json({ error: 'Nečitelná data.' }, 400);
    throw err;
  }
}

async function dispatch(
  request: Request,
  env: Env,
  ctx: WaitUntilCtx,
): Promise<Response | null> {
  const url = new URL(request.url);
  const { pathname, method } = { pathname: url.pathname, method: request.method };

  if (pathname === '/api/auth/login') {
    if (method === 'POST') return handleLogin(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/auth/logout') {
    if (method === 'POST') return handleLogout(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/auth/me') {
    if (method === 'GET') return handleMe(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname.startsWith('/media/')) {
    if (method === 'GET') return handleServeMedia(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/admin/media') {
    if (method === 'GET') return handleListMedia(request, env);
    if (method === 'POST') return handleUploadMedia(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname.startsWith('/api/admin/media/')) {
    if (method === 'DELETE') return handleDeleteMedia(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/admin/users') {
    if (method === 'GET') return handleGetUsers(request, env);
    if (method === 'POST') return handleCreateUser(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname.startsWith('/api/admin/users/')) {
    if (method === 'PATCH') return handlePatchUser(request, env);
    if (method === 'DELETE') return handleDeleteUser(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/content') {
    if (method === 'GET') return handleGetContent(env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/admin/content') {
    if (method === 'POST') return handleCreateContent(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/admin/content/reorder') {
    if (method === 'PUT') return handleReorderContent(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/admin/content/revisions') {
    if (method === 'GET') return handleListRevisions(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname.startsWith('/api/admin/content/')) {
    if (method === 'PATCH') return handlePatchContent(request, env);
    if (method === 'DELETE') return handleDeleteContent(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/reservations') {
    if (method === 'GET') return handleGetReservations(request, env);
    if (method === 'POST') return handlePostReservation(request, env, ctx);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/settings') {
    if (method === 'GET') return handleGetSettings(request, env);
    if (method === 'PATCH') return requireReservationAdmin(request) ?? handlePatchSettings(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/blocked') {
    if (method === 'GET') return handleGetBlocked(request, env);
    if (method === 'POST') return requireReservationAdmin(request) ?? handlePostBlocked(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname.startsWith('/api/blocked/')) {
    const denied = requireReservationAdmin(request);
    if (denied) return denied;
    if (method === 'DELETE') return handleDeleteBlocked(request, env);
    if (method === 'PATCH') return handlePatchBlocked(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/reservations/admin-session') {
    if (method === 'POST') return handleReservationAdminSession(request);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/reservations/admin') {
    const denied = requireReservationAdmin(request);
    if (denied) return denied;
    if (method === 'GET') return handleGetAdminReservations(request, env);
    if (method === 'POST') return handleAdminReservation(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/reservations/confirm') {
    if (method === 'GET') return handleConfirmReservation(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname === '/api/reservations/cancel') {
    if (method === 'GET') return handleCancelReservation(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (pathname.startsWith('/api/reservations/')) {
    const denied = requireReservationAdmin(request);
    if (denied) return denied;
    if (method === 'DELETE') return handleDeleteReservation(request, env);
    if (method === 'POST') return handleAdminConfirm(request, env);
    if (method === 'PATCH') return handlePatchReservation(request, env);
    return new Response('Method Not Allowed', { status: 405 });
  }

  return null;
}
