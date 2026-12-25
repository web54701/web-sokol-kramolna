/// <reference types="@cloudflare/workers-types" />

// Odesílání e-mailů: Gmail API pro potvrzovací maily rezervací,
// Resend pro provozní alerty (výpadky, měsíční kontrola tokenu).

/** Jen pro testy: adresa náhradního poštovního serveru. V provozu se nenastavuje. */
export interface MailBaseEnv {
  MAIL_API_BASE?: string;
}

/** Adresa poštovní služby — skutečná, pokud není nastaven náhradní server. */
export function mailUrl(env: MailBaseEnv, url: string): string {
  return env.MAIL_API_BASE ? env.MAIL_API_BASE + new URL(url).pathname : url;
}

export interface AlertEnv extends MailBaseEnv {
  RESEND_API_KEY: string;
  ALERT_EMAIL: string;
}

export interface GmailEnv extends MailBaseEnv {
  GMAIL_CLIENT_ID: string;
  GMAIL_CLIENT_SECRET: string;
  GMAIL_REFRESH_TOKEN: string;
}

export interface EmailEnv extends GmailEnv {
  DB: D1Database;
}

/** Data rezervace pro sestavení e-mailu (strukturálně kompatibilní s ReservationBody). */
export interface ReservationEmailData {
  activity: string;
  date: string;
  hours: number[];
  name: string;
  email: string;
  payment: string;
  price: number;
}

const ACTIVITY_LABELS: Record<string, string> = {
  tenis: 'Tenis · Kurt 1 · antuka',
  gym: 'Posilovna · vstup',
};

const PAYMENT_LABELS: Record<string, string> = {
  hotove: 'Osobně při vrácení klíčů',
  prevod: 'Převodem na účet Sokola',
};

function textToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function encodeSubject(text: string): string {
  return `=?UTF-8?B?${textToBase64(text)}?=`;
}

function wrapLines(text: string, width = 76): string {
  const lines: string[] = [];
  for (let i = 0; i < text.length; i += width) lines.push(text.slice(i, i + width));
  return lines.join('\r\n');
}

function toBase64url(ascii: string): string {
  return btoa(ascii).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function formatDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-');
  return `${parseInt(day)}. ${parseInt(month)}. ${year}`;
}

/**
 * Chyba poštovní služby pro záznam a upozornění: stav, kód a popis (např. „invalid_grant – Bad Request“).
 * Celou odpověď nepřebíráme a z popisu vyřadíme `secrets`, aby se do záznamu nikdy nedostal klíč.
 */
export async function serviceError(service: string, res: Response, secrets: string[]): Promise<Error> {
  let detail = '';
  try {
    // Google OAuth: { error, error_description }, Gmail API: { error: { status, message } }, Resend: { name, message }
    const body = JSON.parse(await res.text()) as Record<string, unknown>;
    const o = (typeof body.error === 'object' && body.error !== null ? body.error : body) as Record<string, unknown>;
    detail = [o.status ?? o.error ?? o.name, o.error_description ?? o.message]
      .filter((part) => typeof part === 'string').join(' – ');
  } catch {
    // Odpověď není JSON: stačí stav.
  }
  for (const secret of secrets) {
    if (!secret) continue;
    detail = detail.replaceAll(secret, '[klíč]').replaceAll(encodeURIComponent(secret), '[klíč]');
  }
  return new Error(`${service} HTTP ${res.status}${detail && `: ${detail.slice(0, 300)}`}`);
}

export async function sendAlert(env: AlertEnv, subject: string, message: string): Promise<void> {
  const res = await fetch(mailUrl(env, 'https://api.resend.com/emails'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'onboarding@resend.dev',
      to: [env.ALERT_EMAIL],
      subject,
      text: message,
    }),
  });
  if (!res.ok) throw await serviceError('Resend', res, [env.RESEND_API_KEY]);
}

export async function getGmailAccessToken(env: GmailEnv): Promise<string> {
  const tokenRes = await fetch(mailUrl(env, 'https://oauth2.googleapis.com/token'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: env.GMAIL_CLIENT_ID,
      client_secret: env.GMAIL_CLIENT_SECRET,
      refresh_token: env.GMAIL_REFRESH_TOKEN,
    }),
  });
  if (!tokenRes.ok) {
    throw await serviceError('Google OAuth', tokenRes, [env.GMAIL_CLIENT_ID, env.GMAIL_CLIENT_SECRET, env.GMAIL_REFRESH_TOKEN]);
  }
  const { access_token } = await tokenRes.json<{ access_token: string }>();
  return access_token;
}

async function sendGmailRaw(env: MailBaseEnv, access_token: string, mime: string): Promise<void> {
  const sendRes = await fetch(mailUrl(env, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: toBase64url(mime) }),
  });
  if (!sendRes.ok) throw await serviceError('Gmail API', sendRes, [access_token]);
}

type EmailTemplate = { subject: string; body: string };

// Fallback, kdyby šablony v DB chyběly (zóna email.templates) — drží se v synci se seedem.
const DEFAULT_EMAIL_TEMPLATES: Record<string, EmailTemplate> = {
  confirmation: {
    subject: 'Potvrzení rezervace – TJ Sokol Kramolna',
    body: 'Dobrý den, {name},\n\nVaše rezervace byla přijata. Níže najdete shrnutí a odkazy pro potvrzení nebo zrušení.\n\nAktivita: {activity}\nDatum:    {date}\nHodiny:   {hours}\nCena:     {price} Kč\nPlatba:   {payment}\n\n─────────────────────────────────────────\nPOTVRDIT REZERVACI (do 60 minut, potom se termín uvolní):\n{confirmUrl}\n\nZRUŠIT REZERVACI:\n{cancelUrl}\n─────────────────────────────────────────\n\nS pozdravem,\nTJ Sokol Kramolna',
  },
  confirmed: {
    subject: 'Rezervace potvrzena – TJ Sokol Kramolna',
    body: 'Dobrý den, {name},\n\nVaše rezervace byla potvrzena. Níže najdete souhrn.\n\nAktivita: {activity}\nDatum:    {date}\nHodiny:   {hours}\nCena:     {price} Kč\nPlatba:   {payment}\n\n─────────────────────────────────────────\nZRUŠIT REZERVACI:\n{cancelUrl}\n─────────────────────────────────────────\n\nS pozdravem,\nTJ Sokol Kramolna',
  },
  cancelled: {
    subject: 'Rezervace zrušena – TJ Sokol Kramolna',
    body: 'Dobrý den, {name},\n\nVaši rezervaci jsme museli zrušit.\n\nAktivita: {activity}\nDatum:    {date}\nHodiny:   {hours}\n\nPokud chcete vědět víc nebo si domluvit jiný termín, ozvěte se nám. Kontakty najdete na webu.\n\nS pozdravem,\nTJ Sokol Kramolna',
  },
};

async function getEmailTemplate(env: EmailEnv, key: string): Promise<EmailTemplate> {
  try {
    const { results } = await env.DB.prepare(
      "SELECT data FROM content_objects WHERE zone = 'email.templates'"
    ).all<{ data: string }>();
    for (const r of results) {
      const d = JSON.parse(r.data) as { key?: string; subject?: string; body?: string };
      if (d.key === key && d.subject && d.body) return { subject: d.subject, body: d.body };
    }
  } catch {
    // tabulka content_objects nemusí existovat — použije se fallback
  }
  return DEFAULT_EMAIL_TEMPLATES[key];
}

function fillTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => vars[key] ?? match);
}

/** Údaje rezervace tak, jak je čte zákazník v e-mailu a na stránkách z něj. */
export function describeReservation(r: ReservationEmailData): Record<string, string> {
  return {
    name: r.name,
    activity: ACTIVITY_LABELS[r.activity] ?? r.activity,
    date: formatDate(r.date),
    hours: buildHoursFormatted(r.hours),
    price: String(r.price),
    payment: PAYMENT_LABELS[r.payment] ?? r.payment,
  };
}

function buildHoursFormatted(hours: number[]): string {
  const sortedHours = [...hours].sort((a, b) => a - b);
  const ranges: string[] = [];
  let i = 0;
  while (i < sortedHours.length) {
    let j = i;
    while (j + 1 < sortedHours.length && sortedHours[j + 1] === sortedHours[j] + 1) j++;
    ranges.push(`${sortedHours[i]}:00–${sortedHours[j] + 1}:00`);
    i = j + 1;
  }
  return ranges.join(', ');
}

/** Pošle zákazníkovi zprávu podle šablony z administrace. `link` chybí u zprávy o zrušení. */
export async function sendReservationEmail(
  env: EmailEnv,
  template: 'confirmation' | 'confirmed' | 'cancelled',
  reservation: ReservationEmailData,
  link?: { token: string; origin: string },
): Promise<void> {
  const access_token = await getGmailAccessToken(env);
  const { subject, body } = await getEmailTemplate(env, template);
  const vars = describeReservation(reservation);
  if (link) {
    vars.confirmUrl = `${link.origin}/api/reservations/confirm?token=${link.token}`;
    vars.cancelUrl = `${link.origin}/api/reservations/cancel?token=${link.token}`;
  }

  const mime = [
    `From: web54701@gmail.com`,
    `To: ${reservation.email}`,
    `Subject: ${encodeSubject(fillTemplate(subject, vars))}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset=UTF-8`,
    `Content-Transfer-Encoding: base64`,
    ``,
    wrapLines(textToBase64(fillTemplate(body, vars))),
  ].join('\r\n');

  await sendGmailRaw(env, access_token, mime);
}
