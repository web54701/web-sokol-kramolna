/// <reference types="@cloudflare/workers-types" />

// Vstup do správy rezervací (5× klik na logo).
//
// POZOR: dočasné řešení pro předváděcí provoz. Relaci získá kdokoli, kdo o vstupu
// ví — neověřuje se heslo. Před ostrým provozem se skutečnými rezervacemi nahradit
// přihlášením (requireAuth v auth.ts); stačí změnit requireReservationAdmin.

const COOKIE_NAME = 'sk_resv_admin';

function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

export function isReservationAdmin(request: Request): boolean {
  const cookies = request.headers.get('Cookie') ?? '';
  return cookies.split(';').some(c => c.trim() === `${COOKIE_NAME}=1`);
}

/** Vrátí 401 Response, pokud request nemá relaci správce rezervací; jinak null. */
export function requireReservationAdmin(request: Request): Response | null {
  return isReservationAdmin(request) ? null : json({ error: 'Unauthorized' }, 401);
}

/** Založí relaci správce — platí do zavření prohlížeče. */
export function handleReservationAdminSession(request: Request): Response {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return json({ ok: true }, 200, {
    'Set-Cookie': `${COOKIE_NAME}=1; HttpOnly${secure}; SameSite=Strict; Path=/api`,
  });
}
