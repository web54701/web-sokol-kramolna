/// <reference types="@cloudflare/workers-types" />

import { DEFAULT_OPENING, isOpeningRules, type Activity, type OpeningRules } from '../shared/reservation-rules.ts';

export type Settings = OpeningRules & { email_verification: boolean };

/** Nastavení sportoviště; co v databázi chybí nebo nedává smysl, doplní výchozí hodnoty. */
export async function getSettings(db: D1Database, activity: Activity): Promise<Settings> {
  // SELECT * záměrně: před migrací 0010 sloupce s provozní dobou neexistují.
  const row = await db.prepare('SELECT * FROM settings WHERE activity = ?').bind(activity).first();
  const { season_from, season_to, weekday_from, weekday_to, weekend_from, weekend_to } =
    isOpeningRules(row) ? row : DEFAULT_OPENING[activity];
  return {
    email_verification: row ? row.email_verification === 1 : true,
    season_from, season_to, weekday_from, weekday_to, weekend_from, weekend_to,
  };
}
