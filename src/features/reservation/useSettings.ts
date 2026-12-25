import { useEffect, useState } from 'react';
import { DEFAULT_OPENING, type Activity, type OpeningRules } from '../../shared/reservation-rules';

export type ActivitySettings = OpeningRules & { email_verification: boolean };

/** Nastavení sportoviště ze serveru; `ready` je false, dokud se nenačte (do té doby platí výchozí hodnoty). */
export function useSettings(activity: Activity) {
  const [loaded, setLoaded] = useState<{ activity: Activity; settings: ActivitySettings } | null>(null);
  const defaults: ActivitySettings = { email_verification: true, ...DEFAULT_OPENING[activity] };

  useEffect(() => {
    let current = true;
    fetch(`/api/settings?activity=${activity}`)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((settings: ActivitySettings) => { if (current) setLoaded({ activity, settings }); })
      .catch(() => {
        // Bez nastavení platí výchozí hodnoty; o přijetí rezervace stejně rozhodne server.
        if (current) setLoaded({ activity, settings: { email_verification: true, ...DEFAULT_OPENING[activity] } });
      });
    return () => { current = false; };
  }, [activity]);

  const ready = loaded?.activity === activity;
  const settings = ready ? loaded.settings : defaults;
  const update = (patch: Partial<ActivitySettings>) =>
    setLoaded({ activity, settings: { ...settings, ...patch } });
  return { settings, ready, update };
}
