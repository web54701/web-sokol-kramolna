/// <reference types="@cloudflare/workers-types" />

// Zápis obsazenosti. Kontrola volného místa je součástí samotného INSERT/UPDATE:
// jeden příkaz SQLite proběhne celý bez přerušení, takže dva souběžné požadavky
// nemohou oba uvidět tentýž termín jako volný. Kontrolu nikdy nevytahovat do
// samostatného SELECT před zápisem.

import { ACTIVITIES, HOLD_MINUTES, type Activity } from '../shared/reservation-rules.ts';
import type { ReservationInput } from './reservation-input.ts';

export interface NewReservation extends ReservationInput {
  cancel_token: string | null;
  confirmed_at: string | null;
}

/** Nepotvrzené rezervace vytvořené do této chvíle už propadly (hodnota pro porovnání s created_at). */
export const holdCutoff = (): string => new Date(Date.now() - HOLD_MINUTES * 60_000).toISOString();

/** Podmínka: rezervace drží termín — je potvrzená, nebo ještě běží lhůta na potvrzení. */
export const active = (table: string, cutoff: string): string =>
  `(${table}.confirmed_at IS NOT NULL OR ${table}.created_at > ${cutoff})`;

/**
 * Podmínka: v žádné z požadovaných hodin není blokace. Parametry jsou SQL výrazy;
 * `keep` jsou hodiny, které rezervace už má — ty jí pozdější blokace nebere.
 */
function notBlocked(p: { activity: string; date: string; hours: string; keep?: string }): string {
  return `NOT EXISTS (
    SELECT 1 FROM json_each(${p.hours}) AS wanted, blocked_slots AS block
    WHERE block.activity = ${p.activity}
      AND ((block.type = 'recurring' AND block.dow = CAST(strftime('%w', ${p.date}) AS INTEGER))
        OR (block.type = 'specific' AND block.date = ${p.date}))
      AND (block.hours IS NULL OR wanted.value IN (SELECT value FROM json_each(block.hours)))
      ${p.keep ? `AND wanted.value NOT IN (SELECT value FROM json_each(${p.keep}))` : ''}
  )`;
}

/**
 * Podmínka: v žádné z požadovaných hodin nepřesáhne součet míst kapacitu.
 * Parametry jsou SQL výrazy; `except` vynechá upravovanou rezervaci.
 */
function fits(p: { activity: string; date: string; hours: string; spots: string; capacity: string; cutoff: string; except?: string }): string {
  return `NOT EXISTS (
    SELECT 1 FROM json_each(${p.hours}) AS wanted
    WHERE ${p.spots} + (
      SELECT COALESCE(SUM(other.spots), 0)
      FROM reservations AS other, json_each(other.hours) AS taken
      WHERE other.activity = ${p.activity} AND other.date = ${p.date} AND taken.value = wanted.value
        AND ${active('other', p.cutoff)}
        ${p.except ? `AND other.id <> ${p.except}` : ''}
    ) > ${p.capacity}
  )`;
}

/** Uloží rezervaci, jen pokud je ve všech hodinách místo a žádná blokace. Vrátí její číslo, jinak null. */
export async function insertIfFree(db: D1Database, r: NewReservation): Promise<number | null> {
  const result = await db.prepare(
    `INSERT INTO reservations (activity, date, hours, spots, name, email, phone, note, payment, price, created_at, cancel_token, confirmed_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13
     WHERE ${fits({ activity: '?1', date: '?2', hours: '?3', spots: '?4', capacity: '?14', cutoff: '?15' })}
       AND ${notBlocked({ activity: '?1', date: '?2', hours: '?3' })}`
  ).bind(
    r.activity, r.date, JSON.stringify(r.hours), r.spots, r.name, r.email, r.phone, r.note,
    r.payment, r.price, new Date().toISOString(), r.cancel_token, r.confirmed_at, ACTIVITIES[r.activity].capacity, holdCutoff(),
  ).run();
  return result.meta.changes > 0 ? result.meta.last_row_id : null;
}

/** Změní hodiny rezervace, jen pokud se do nich vejde vedle ostatních a nové hodiny nejsou blokované. */
export async function updateHoursIfFree(db: D1Database, id: number, activity: Activity, hours: number[]): Promise<boolean> {
  const result = await db.prepare(
    `UPDATE reservations SET hours = ?1
     WHERE id = ?2 AND ${fits({
      activity: 'reservations.activity', date: 'reservations.date', hours: '?1',
      spots: 'reservations.spots', capacity: '?3', cutoff: '?4', except: 'reservations.id',
    })} AND ${notBlocked({
      activity: 'reservations.activity', date: 'reservations.date', hours: '?1', keep: 'reservations.hours',
    })}`
  ).bind(JSON.stringify(hours), id, ACTIVITIES[activity].capacity, holdCutoff()).run();
  return result.meta.changes > 0;
}

/**
 * Potvrdí rezervaci za zákazníka. Propadlou jen tehdy, když její termín mezitím nikdo neobsadil.
 * Vrátí false, i když už potvrzená je.
 */
export async function confirmIfFree(db: D1Database, id: number, activity: Activity): Promise<boolean> {
  const result = await db.prepare(
    `UPDATE reservations SET confirmed_at = ?1
     WHERE id = ?2 AND confirmed_at IS NULL AND (created_at > ?4 OR ${fits({
      activity: 'reservations.activity', date: 'reservations.date', hours: 'reservations.hours',
      spots: 'reservations.spots', capacity: '?3', cutoff: '?4', except: 'reservations.id',
    })})`
  ).bind(new Date().toISOString(), id, ACTIVITIES[activity].capacity, holdCutoff()).run();
  return result.meta.changes > 0;
}

/** Zasahuje do termínu blokace? Jen pro znění hlášky po odmítnutí — o přijetí rozhoduje samotný zápis. */
export async function isBlocked(db: D1Database, activity: Activity, date: string, hours: number[]): Promise<boolean> {
  const row = await db.prepare(`SELECT ${notBlocked({ activity: '?1', date: '?2', hours: '?3' })} AS free`)
    .bind(activity, date, JSON.stringify(hours)).first<{ free: number }>();
  return row?.free === 0;
}
