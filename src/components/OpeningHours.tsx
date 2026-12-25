import { useSettings } from '../features/reservation/useSettings';
import { inSeason, pragueNow, seasonLabel } from '../shared/reservation-rules';
import type { ActivityMode } from '../types';

const DAYS = ['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'];

/** Kde se hodiny mění; ukazuje se jen při živé editaci. */
export const OPENING_HINT = 'Sezónu a otevírací dobu mění správce rezervací: Tenis nebo Posilovna → záložka Správa → ozubené kolo.';

/**
 * Sezóna a otevírací doba sportoviště. Úvod, Kontakt i Přehled používají tuto komponentu,
 * takže všude platí totéž nastavení, kterým se řídí kalendář a server.
 */
export function OpeningHours({ mode, short, today }: {
  mode: ActivityMode;
  /** Zkrácené názvy dnů do úzkého sloupce na úvodu. */
  short?: boolean;
  /** Zvýraznit řádek, který platí dnes (mimo sezónu žádný). */
  today?: boolean;
}) {
  const { settings: s, ready } = useSettings(mode);
  const season = seasonLabel(s);
  const { date } = pragueNow(new Date());
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  const weekend = dow === 0 || dow === 6;
  const open = today === true && inSeason(date, s);
  const rows = [
    { label: short ? 'Po – Pá' : 'Pondělí – Pátek', from: s.weekday_from, to: s.weekday_to, now: open && !weekend },
    { label: short ? 'So – Ne' : 'Sobota – Neděle', from: s.weekend_from, to: s.weekend_to, now: open && weekend },
  ];

  // Než se nastavení načte, drží se jen místo — výchozí hodiny by mohly být jiné než skutečné.
  return (
    <div className="sk-opening" data-activity={mode} aria-busy={!ready} style={ready ? undefined : { visibility: 'hidden' }}>
      {season && <div className="row"><span className="d">Sezóna</span><span className="t">{season}</span></div>}
      {rows.map((r) => (
        <div key={r.label} className={'row' + (r.now ? ' today' : '')}>
          <span className="d">{r.label}{r.now && <span className="now"> ({DAYS[dow]})</span>}</span>
          <span className="t">{r.from}:00 – {r.to}:00</span>
        </div>
      ))}
    </div>
  );
}
