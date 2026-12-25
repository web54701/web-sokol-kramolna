// Pravidla rezervací společná pro prohlížeč i server. Kalendář podle nich ukazuje,
// co je volné, a server podle nich rezervaci přijme nebo odmítne.

export type Activity = 'tenis' | 'gym';

/** Kolik míst je v jedné hodině a kolik stojí hodina za místo. */
export const ACTIVITIES: Record<Activity, { capacity: number; pricePerHour: number }> = {
  tenis: { capacity: 1, pricePerHour: 100 },
  gym: { capacity: 15, pricePerHour: 100 },
};

export const isActivity = (value: unknown): value is Activity =>
  typeof value === 'string' && Object.hasOwn(ACTIVITIES, value);

export const priceOf = (activity: Activity, hours: number, spots = 1): number =>
  ACTIVITIES[activity].pricePerHour * hours * spots;

/** Jak dlouho drží termín nepotvrzená rezervace. Texty na webu a v e-mailu uvádějí stejnou lhůtu. */
export const HOLD_MINUTES = 60;

/** Jeden e-mail bez mezer, čárek a závorek — do hlavičky zprávy nesmí projít nic dalšího. */
export const isEmail = (value: string): boolean =>
  value.length <= 254 && /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>"]+$/.test(value);

// ---------- Sezóna a otevírací doba ----------

/** Provozní doba sportoviště. Nastavuje se ve Správě rezervací → Nastavení (tabulka settings). */
export type OpeningRules = {
  /** První a poslední den sezóny „MM-DD“ včetně; obojí null = celoročně. */
  season_from: string | null;
  season_to: string | null;
  /** Otevřeno od–do v celých hodinách: pondělí až pátek, sobota a neděle. */
  weekday_from: number;
  weekday_to: number;
  weekend_from: number;
  weekend_to: number;
};

/** Výchozí hodnoty; platí, dokud v databázi nejsou jiné. Drží se v souladu s migrací 0010. */
export const DEFAULT_OPENING: Record<Activity, OpeningRules> = {
  tenis: { season_from: '04-01', season_to: '10-31', weekday_from: 8, weekday_to: 21, weekend_from: 9, weekend_to: 20 },
  gym: { season_from: null, season_to: null, weekday_from: 6, weekday_to: 22, weekend_from: 8, weekend_to: 20 },
};

/** Skutečné datum ve tvaru RRRR-MM-DD (odmítne i 30. února). */
export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

/** Den a měsíc „MM-DD“; rok 2000 je přestupný, takže projde i 29. únor. */
export const isMonthDay = (value: unknown): value is string =>
  typeof value === 'string' && isDate(`2000-${value}`);

export function isOpeningRules(value: unknown): value is OpeningRules {
  if (typeof value !== 'object' || value === null) return false;
  const o = value as Record<string, unknown>;
  const range = (from: unknown, to: unknown) =>
    Number.isInteger(from) && Number.isInteger(to) && (from as number) >= 0 && (from as number) < (to as number) && (to as number) <= 24;
  const season = (o.season_from === null && o.season_to === null) || (isMonthDay(o.season_from) && isMonthDay(o.season_to));
  return season && range(o.weekday_from, o.weekday_to) && range(o.weekend_from, o.weekend_to);
}

export function inSeason(date: string, rules: OpeningRules): boolean {
  const { season_from: from, season_to: to } = rules;
  if (from === null || to === null) return true;
  const md = date.slice(5);
  // Sezóna přes Nový rok (např. listopad–březen) má začátek větší než konec.
  return from <= to ? md >= from && md <= to : md >= from || md <= to;
}

/** Je daná hodina v provozu? Hodina h znamená blok h:00 až h+1:00. */
export function isOpen(date: string, hour: number, rules: OpeningRules): boolean {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  const weekend = dow === 0 || dow === 6;
  return inSeason(date, rules)
    && hour >= (weekend ? rules.weekend_from : rules.weekday_from)
    && hour < (weekend ? rules.weekend_to : rules.weekday_to);
}

/** Hodiny, které má kalendář ukázat: od nejdřívějšího otevření po nejpozdější zavření. */
export function calendarHours(rules: OpeningRules): number[] {
  const from = Math.min(rules.weekday_from, rules.weekend_from);
  const to = Math.max(rules.weekday_to, rules.weekend_to);
  return Array.from({ length: to - from }, (_, i) => from + i);
}

/** „1. 4. – 31. 10.“, nebo null při celoročním provozu. */
export function seasonLabel(rules: OpeningRules): string | null {
  const dm = (md: string) => { const [m, d] = md.split('-').map(Number); return `${d}. ${m}.`; };
  return rules.season_from && rules.season_to ? `${dm(rules.season_from)} – ${dm(rules.season_to)}` : null;
}

// ---------- Čas ----------

/** Dnešní datum a hodina v Česku — server na Cloudflare běží v UTC. */
export function pragueNow(now: Date): { date: string; hour: number } {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

/** Hodina už skončila. Právě běžící hodinu kalendář nabízí, a server ji proto přijme. */
export function isPast(date: string, hour: number, now: Date): boolean {
  const today = pragueNow(now);
  return date < today.date || (date === today.date && hour < today.hour);
}
