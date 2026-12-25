import { useState } from 'react';
import type { Activity, OpeningRules } from '../../shared/reservation-rules';

const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const pad = (n: number) => String(n).padStart(2, '0');
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

function MonthDay({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [month, date] = value.split('-').map(Number);
  const set = (m: number, d: number) => onChange(`${pad(m)}-${pad(Math.min(d, DAYS_IN_MONTH[m - 1]))}`);
  return (
    <div className="sk-admin-opening-row">
      <span className="k">{label}</span>
      <select className="sk-admin-add-input" aria-label={`${label}: den`} value={date} onChange={(e) => set(month, +e.target.value)}>
        {range(1, DAYS_IN_MONTH[month - 1]).map((d) => <option key={d} value={d}>{d}.</option>)}
      </select>
      <select className="sk-admin-add-input" aria-label={`${label}: měsíc`} value={month} onChange={(e) => set(+e.target.value, date)}>
        {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
      </select>
    </div>
  );
}

function HourRange({ label, from, to, onChange }: { label: string; from: number; to: number; onChange: (from: number, to: number) => void }) {
  return (
    <div className="sk-admin-opening-row">
      <span className="k">{label}</span>
      <select className="sk-admin-add-input" aria-label={`${label}: od`} value={from}
        onChange={(e) => onChange(+e.target.value, Math.max(to, +e.target.value + 1))}>
        {range(0, 23).map((h) => <option key={h} value={h}>{h}:00</option>)}
      </select>
      <select className="sk-admin-add-input" aria-label={`${label}: do`} value={to} onChange={(e) => onChange(from, +e.target.value)}>
        {range(from + 1, 24).map((h) => <option key={h} value={h}>{h}:00</option>)}
      </select>
    </div>
  );
}

/** Sezóna a otevírací doba — jediné místo, kterým se řídí web, kalendář i server. */
export function OpeningForm({ activity, value, onSaved }: { activity: Activity; value: OpeningRules; onSaved: (v: OpeningRules) => void }) {
  const [form, setForm] = useState<OpeningRules>({
    season_from: value.season_from, season_to: value.season_to,
    weekday_from: value.weekday_from, weekday_to: value.weekday_to,
    weekend_from: value.weekend_from, weekend_to: value.weekend_to,
  });
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const change = (patch: Partial<OpeningRules>) => { setForm((f) => ({ ...f, ...patch })); setStatus(null); };

  async function save() {
    setSaving(true);
    try {
      const res = await fetch(`/api/settings?activity=${activity}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      onSaved(form);
      setStatus({ ok: true, text: 'Uloženo.' });
    } catch {
      setStatus({ ok: false, text: 'Změnu se nepodařilo uložit.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="sk-admin-opening">
      <div className="sk-admin-settings-label">Sezóna a otevírací doba</div>
      <div className="sk-admin-settings-desc">
        Řídí se jí web, kalendář i přijímání rezervací. Dříve přijaté rezervace zůstanou.
      </div>
      <label className="sk-admin-opening-check">
        <input type="checkbox" checked={form.season_from === null}
          onChange={(e) => change(e.target.checked ? { season_from: null, season_to: null } : { season_from: '04-01', season_to: '10-31' })} />
        Otevřeno celoročně
      </label>
      {form.season_from !== null && form.season_to !== null && (
        <>
          <MonthDay label="Sezóna od" value={form.season_from} onChange={(v) => change({ season_from: v })} />
          <MonthDay label="Sezóna do" value={form.season_to} onChange={(v) => change({ season_to: v })} />
        </>
      )}
      <HourRange label="Po – Pá" from={form.weekday_from} to={form.weekday_to} onChange={(f, t) => change({ weekday_from: f, weekday_to: t })} />
      <HourRange label="So – Ne" from={form.weekend_from} to={form.weekend_to} onChange={(f, t) => change({ weekend_from: f, weekend_to: t })} />
      <button className="sk-admin-popup-btn confirm" onClick={() => void save()} disabled={saving}>
        {saving ? 'Ukládám…' : 'Uložit otevírací dobu'}
      </button>
      {status && <div role="status" className={status.ok ? 'sk-admin-settings-desc' : 'skp-err-msg'}>{status.text}</div>}
    </div>
  );
}
