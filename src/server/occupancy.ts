/// <reference types="@cloudflare/workers-types" />

// Zápis obsazenosti. Kontrola volného místa je součástí samotného INSERT/UPDATE:
// jeden příkaz SQLite proběhne celý bez přerušení, takže dva souběžné požadavky
// nemohou oba uvidět tentýž termín jako volný. Kontrolu nikdy nevytahovat do
// samostatného SELECT před zápisem.

/** Kolik míst je v jedné hodině. Kurt je jeden, posilovna má 15 míst. */
export const CAPACITY: Record<string, number> = { tenis: 1, gym: 15 };

export interface NewReservation {
  activity: string;
  date: string;
  hours: number[];
  spots: number;
  name: string;
  email: string;
  phone: string;
  note: string;
  payment: string;
  price: number;
  cancel_token: string | null;
  confirmed_at: string | null;
}

/**
 * Podmínka: v žádné z požadovaných hodin nepřesáhne součet míst kapacitu.
 * Parametry jsou SQL výrazy; `except` vynechá upravovanou rezervaci.
 */
function fits(p: { activity: string; date: string; hours: string; spots: string; capacity: string; except?: string }): string {
  return `NOT EXISTS (
    SELECT 1 FROM json_each(${p.hours}) AS wanted
    WHERE ${p.spots} + (
      SELECT COALESCE(SUM(other.spots), 0)
      FROM reservations AS other, json_each(other.hours) AS taken
      WHERE other.activity = ${p.activity} AND other.date = ${p.date} AND taken.value = wanted.value
        ${p.except ? `AND other.id <> ${p.except}` : ''}
    ) > ${p.capacity}
  )`;
}

/** Uloží rezervaci, jen pokud je ve všech hodinách místo. Vrátí její číslo, nebo null při obsazení. */
export async function insertIfFree(db: D1Database, r: NewReservation): Promise<number | null> {
  const result = await db.prepare(
    `INSERT INTO reservations (activity, date, hours, spots, name, email, phone, note, payment, price, created_at, cancel_token, confirmed_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13
     WHERE ${fits({ activity: '?1', date: '?2', hours: '?3', spots: '?4', capacity: '?14' })}`
  ).bind(
    r.activity, r.date, JSON.stringify(r.hours), r.spots, r.name, r.email, r.phone, r.note,
    r.payment, r.price, new Date().toISOString(), r.cancel_token, r.confirmed_at, CAPACITY[r.activity] ?? 1,
  ).run();
  return result.meta.changes > 0 ? result.meta.last_row_id : null;
}

/** Změní hodiny rezervace, jen pokud se do nich vejde vedle ostatních. */
export async function updateHoursIfFree(db: D1Database, id: number, activity: string, hours: number[]): Promise<boolean> {
  const result = await db.prepare(
    `UPDATE reservations SET hours = ?1
     WHERE id = ?2 AND ${fits({
      activity: 'reservations.activity', date: 'reservations.date', hours: '?1',
      spots: 'reservations.spots', capacity: '?3', except: 'reservations.id',
    })}`
  ).bind(JSON.stringify(hours), id, CAPACITY[activity] ?? 1).run();
  return result.meta.changes > 0;
}
