import {
  ACTIVITIES, isActivity, isDate, isEmail, isOpen, isPast, inSeason, priceOf, type Activity, type OpeningRules,
} from '../shared/reservation-rules.ts';

export interface ReservationInput {
  activity: Activity;
  date: string;
  hours: number[];
  spots: number;
  name: string;
  email: string;
  phone: string;
  note: string;
  payment: string;
  price: number;
}

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

/** Hodiny 0–23 bez opakování, seřazené; jinak null. */
export function parseHours(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (!value.every((h) => Number.isInteger(h) && h >= 0 && h <= 23)) return null;
  if (new Set(value).size !== value.length) return null;
  return [...value as number[]].sort((a, b) => a - b);
}

/**
 * Zkontroluje tvar údajů a doplní cenu podle sazby (cenu z prohlížeče nečte).
 * Vrátí rezervaci, nebo český popis chyby.
 */
export function parseReservation(body: Record<string, unknown>, opts: { emailRequired: boolean }): ReservationInput | string {
  const { activity, date, payment } = body;
  const name = text(body.name, 200);
  const email = text(body.email, 300);
  if (!activity || !date || !body.hours || !name || !payment || (opts.emailRequired && !email)) return 'Chybí povinné pole.';
  if (!isActivity(activity)) return 'Neznámá aktivita.';
  if (!isDate(date)) return 'Neplatné datum.';
  const hours = parseHours(body.hours);
  if (!hours) return 'Neplatné hodiny.';
  if (email && !isEmail(email)) return 'Zadejte platný e-mail.';
  if (payment !== 'hotove' && payment !== 'prevod') return 'Neplatný způsob platby.';
  const spots = body.spots ?? 1;
  // Horní mez posilovny hlídá až kontrola obsazenosti, kurt je vždy jen jeden.
  if (!Number.isInteger(spots) || (spots as number) < 1 || (ACTIVITIES[activity].capacity === 1 && spots !== 1)) {
    return 'Neplatný počet míst.';
  }
  return {
    activity, date, hours, name, email, payment,
    spots: spots as number,
    phone: text(body.phone, 50),
    note: text(body.note, 2000),
    price: priceOf(activity, hours.length, spots as number),
  };
}

/** Proč nejde termín rezervovat (minulost, sezóna, otevírací doba); null = jde. */
export function closedReason(date: string, hours: number[], rules: OpeningRules, now: Date): string | null {
  if (hours.some((h) => isPast(date, h, now))) return 'Vybraný termín už proběhl.';
  if (!inSeason(date, rules)) return 'Vybraný termín je mimo sezónu.';
  if (hours.some((h) => !isOpen(date, h, rules))) return 'Vybraný čas je mimo otevírací dobu.';
  return null;
}
