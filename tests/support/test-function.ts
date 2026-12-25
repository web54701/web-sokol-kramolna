/// <reference types="@cloudflare/workers-types" />

// Přístup testů do databáze. Tento soubor se kopíruje JEN do dočasné sestavy
// mimo projekt (viz server.mjs) — do projektu ani na ostrý web se nedostane.

import { setLatency } from './_middleware.ts';

interface Env { DB: D1Database }

const RESET = [
  'DELETE FROM reservations',
  'DELETE FROM blocked_slots',
  'DELETE FROM sessions',
  'DELETE FROM users',
  'DELETE FROM media',
  'DELETE FROM content_revisions',
  'DELETE FROM content_objects',
  'DELETE FROM settings',
  'INSERT INTO users SELECT * FROM seed_users',
  'INSERT INTO content_objects SELECT * FROM seed_content_objects',
  'INSERT INTO settings SELECT * FROM seed_settings',
];

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const { sql, params } = await request.json<{ sql?: string; params?: unknown[] }>();
  if (!sql) {
    setLatency(0);
    await env.DB.batch(RESET.map((q) => env.DB.prepare(q)));
    return Response.json([]);
  }
  const { results } = await env.DB.prepare(sql).bind(...(params ?? [])).all();
  return Response.json(results);
};

/** Nastaví odezvu databáze v ms (viz slow-db.ts). */
export const onRequestPatch: PagesFunction<Env> = async ({ request }) => {
  setLatency((await request.json<{ latency: number }>()).latency);
  return Response.json([]);
};

/** Ověří, že web běží s testovacími klíči. Hodnoty nevypisuje, jen názvy neshodných. */
export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  const expected = await request.json<Record<string, string>>();
  const wrong = Object.keys(expected).filter((k) => (env as unknown as Record<string, unknown>)[k] !== expected[k]);
  return new Response(wrong.join(), { status: wrong.length ? 500 : 200 });
};
