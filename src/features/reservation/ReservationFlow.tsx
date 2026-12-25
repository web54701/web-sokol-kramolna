import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Icon } from '../../components/Icon';
import { MODES, type ReservationModeKey } from './reservation.config';
import { DOW, DAY_MS, epochDay, fmtDM, fmtDMY, toISODate, weekStart } from './date-utils';
import { useSettings } from './useSettings';
import { useZone, useSingletonObject } from '../../content/hooks';
import { useEdit } from '../../content/edit-context';
import { EditableText, AddRowSlot } from '../../content/editable';
import { EditStepNavigator, EmailReturnScreen, T, type EmailScreenKey } from './EditStepNavigator';
import type { UiTextData, DocData } from '../../content/types';
import { calendarHours, inSeason, isEmail, isOpen, priceOf, seasonLabel } from '../../shared/reservation-rules';

interface ApiReservation {
  date: string;
  hours: number[];
  spots?: number;
}

interface BlockedSlot {
  type: 'recurring' | 'specific';
  dow: number | null;
  date: string | null;
  hours: number[] | null;
  note: string;
  note_public: boolean;
}

type Props = {
  mode: ReservationModeKey;
  onGoOverview: () => void;
};

type SelState = { dayNo: number | null; slots: number[] };
type FormState = { name: string; email: string; phone: string; note: string; payment: 'hotove' | 'prevod' };

const TIME_COL_W = 96;
const MIN_COL_W = 80;

export function ReservationFlow({ mode, onGoOverview }: Props) {
  const cfg = MODES[mode];
  const edit = useEdit();
  const uiTexts = useZone<UiTextData>('resv.texts');
  const radObj = useSingletonObject<DocData>('legal.rad');
  const rad = radObj?.data ?? null;
  // Text průvodce dle klíče; fallback na výchozí znění, kdyby objekt v DB chyběl.
  const t = (key: string, fallback: string): string =>
    uiTexts.find((o) => o.data.key === key)?.data.text ?? fallback;
  const NOW = new Date();
  const [step, setStep] = useState(1);
  const [emailSent, setEmailSent] = useState(false);
  const { settings, ready } = useSettings(mode);
  // V editaci ověřování řídí navigátor stavů, po odeslání odpověď serveru; jinak platí nastavení.
  const [verificationOverride, setEmailVerification] = useState<boolean | null>(null);
  const emailVerification = verificationOverride ?? (edit.enabled || settings.email_verification);
  const [weekOff, setWeekOff] = useState(0);
  const calScrollRef = useRef<HTMLDivElement>(null);
  // Náhled návratové stránky z e-mailu (jen v editaci; přepíná navigátor)
  const [emailScreen, setEmailScreen] = useState<EmailScreenKey | null>(null);
  // Na editačním plátně startuje průvodce s ukázkovými daty, aby šly kroky 2–4
  // procházet bez klikání — a bez čtení/zápisu localStorage.
  const [sel, setSel] = useState<SelState>(() =>
    edit.enabled
      ? { dayNo: epochDay(new Date(Date.now() + DAY_MS)), slots: [17, 18] }
      : { dayNo: null, slots: [] });
  const [form, setForm] = useState<FormState>(() => {
    if (edit.enabled) {
      return { name: 'Jan Novák', email: 'jan@email.cz', phone: '+420 777 123 456', note: '', payment: 'hotove' };
    }
    try {
      const saved = localStorage.getItem('skp-contact');
      const c = saved ? JSON.parse(saved) : {};
      return { name: c.name ?? '', email: c.email ?? '', phone: c.phone ?? '', note: '', payment: 'hotove' };
    } catch {
      return { name: '', email: '', phone: '', note: '', payment: 'hotove' };
    }
  });
  const [touched, setTouched] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [busySlots, setBusySlots] = useState<Map<string, number>>(new Map());
  const [blockedSlots, setBlockedSlots] = useState<BlockedSlot[]>([]);
  const [spots, setSpots] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Auto-scroll: na aktuální týden zobrazí dnešní den vlevo, na jiné týdny pondělí
  useEffect(() => {
    const el = calScrollRef.current;
    if (!el) return;
    const colW = el.scrollWidth > el.clientWidth
      ? (el.scrollWidth - TIME_COL_W) / 7
      : MIN_COL_W;
    const idx = weekOff === 0 ? (new Date().getDay() + 6) % 7 : 0;
    el.scrollLeft = idx * colW;
  }, [weekOff]);

  const { dayNo, slots } = sel;

  const week = useMemo(() => {
    const start = weekStart(NOW, weekOff);
    return Array.from({ length: 7 }, (_, i) => {
      return new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekOff]);

  // Načíst obsazené sloty z DB pro aktuální týden
  useEffect(() => {
    const from = toISODate(week[0]);
    const to = toISODate(week[6]);
    // Odpověď na dřívější dotaz (rychlé listování) už nesmí přepsat zobrazený týden.
    let current = true;
    fetch(`/api/reservations?activity=${mode}&from=${from}&to=${to}`)
      .then(r => r.json())
      .then((data: unknown) => {
        if (!current) return;
        const map = new Map<string, number>();
        for (const r of data as ApiReservation[]) {
          for (const h of r.hours) {
            const key = `${r.date}-${h}`;
            map.set(key, (map.get(key) ?? 0) + (r.spots ?? 1));
          }
        }
        setBusySlots(map);
      })
      .catch(() => { /* při chybě zobrazit vše jako volné */ });
    return () => { current = false; };
  }, [week, mode, refreshKey]);

  // Načíst blokování
  useEffect(() => {
    let current = true;
    fetch(`/api/blocked?activity=${mode}`)
      .then(r => r.json())
      .then((data: unknown) => { if (current) setBlockedSlots(data as BlockedSlot[]); })
      .catch(() => { if (current) setBlockedSlots([]); });
    return () => { current = false; };
  }, [mode, refreshKey]);

  const rangeLabel = `${fmtDM(week[0])} – ${fmtDMY(week[6])}`;

  function findBlock(date: Date, h: number): BlockedSlot | undefined {
    const dateStr = toISODate(date);
    const dow = date.getDay();
    for (const b of blockedSlots) {
      if (b.type === 'recurring' && b.dow !== dow) continue;
      if (b.type === 'specific' && b.date !== dateStr) continue;
      if (b.hours === null || b.hours.includes(h)) return b;
    }
    return undefined;
  }

  function slotInfo(date: Date, h: number): { st: string; remaining?: number; blockNote?: string } {
    const dn = epochDay(date);
    const isToday = dn === epochDay(NOW);
    if (dn < epochDay(NOW) || (isToday && h < NOW.getHours())) return { st: 'past' };
    if (!isOpen(toISODate(date), h, settings)) return { st: 'closed' };
    const block = findBlock(date, h);
    if (block) return { st: 'blocked', blockNote: block.note_public ? block.note : undefined };
    const count = busySlots.get(`${toISODate(date)}-${h}`) ?? 0;
    if (mode === 'tenis') {
      return { st: count > 0 ? 'busy' : 'free' };
    } else {
      const remaining = Math.max(0, cfg.capacity! - count);
      return { st: remaining < spots ? 'full' : 'free', remaining };
    }
  }

  const hours = calendarHours(settings);
  const season = seasonLabel(settings);
  const outOfSeason = week.some((d) => !inSeason(toISODate(d), settings));

  /** Popisek políčka při najetí myší. */
  function slotTitle(d: Date, h: number, info: { st: string; blockNote?: string }): string {
    if (info.st === 'past') return 'Již proběhlo';
    const when = `${DOW[d.getDay()]} ${fmtDM(d)} ${h}:00 – ${h + 1}:00`;
    switch (info.st) {
      case 'free': return when;
      case 'closed': return `${when}\n${inSeason(toISODate(d), settings) ? 'Zavřeno' : 'Mimo sezónu'}`;
      case 'blocked': return `${when}\n${info.blockNote || 'Nedostupné'}`;
      default: return `${when}\n${mode === 'gym' ? 'Plně obsazeno' : 'Obsazeno'}`;
    }
  }

  function changeSpots(n: number) {
    if (n < 1 || n > cfg.capacity!) return;
    setSpots(n);
    if (sel.dayNo !== null && sel.slots.length > 0 && selDate) {
      const valid = sel.slots.every(h => {
        const count = busySlots.get(`${toISODate(selDate)}-${h}`) ?? 0;
        return Math.max(0, cfg.capacity! - count) >= n;
      });
      if (!valid) setSel({ dayNo: null, slots: [] });
    }
  }

  function clickSlot(date: Date, h: number, st: string) {
    if (st !== 'free') return;
    const dn = epochDay(date);
    setSel((prev) => {
      if (dn !== prev.dayNo) return { dayNo: dn, slots: [h] };
      const cur = prev.slots;
      if (cur.includes(h)) {
        if (h === Math.min(...cur) || h === Math.max(...cur)) {
          const next = cur.filter((x) => x !== h);
          return next.length === 0 ? { dayNo: null, slots: [] } : { dayNo: dn, slots: next };
        }
        return prev;
      }
      if (h === Math.min(...cur) - 1 || h === Math.max(...cur) + 1) {
        return { dayNo: dn, slots: [...cur, h].sort((a, b) => a - b) };
      }
      return { dayNo: dn, slots: [h] };
    });
  }

  const selDate = dayNo != null ? new Date(dayNo * DAY_MS) : null;
  const sortedSlots = [...slots].sort((a, b) => a - b);
  const total = priceOf(mode, sortedSlots.length, mode === 'gym' ? spots : 1);
  const timeLabel = sortedSlots.length
    ? `${sortedSlots[0]}:00 – ${sortedSlots[sortedSlots.length - 1] + 1}:00`
    : '—';
  const hoursCount = sortedSlots.length;

  const emailOk = isEmail(form.email.trim());
  const nameOk = form.name.trim().length >= 2;
  const phoneOk = form.phone.trim().length === 0 || form.phone.replace(/\s/g, '').length >= 9;
  const formOk = nameOk && emailOk && phoneOk;

  async function submit() {
    // Na editačním plátně se rezervace nikdy neodesílá (žádný POST ani e-maily) —
    // závěrečné obrazovky se přepínají navigátorem stavů.
    if (edit.enabled) return;
    if (!selDate || isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError(null);
    try { localStorage.setItem('skp-contact', JSON.stringify({ name: form.name, email: form.email, phone: form.phone })); } catch { /* ignore */ }
    try {
      const res = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activity: mode,
          date: toISODate(selDate),
          hours: sortedSlots,
          spots: mode === 'gym' ? spots : 1,
          name: form.name,
          email: form.email,
          phone: form.phone,
          note: form.note,
          payment: form.payment,
        }),
      });
      if (res.status === 409 || res.status === 400) {
        const { error } = await res.json() as { error: string };
        setSubmitError(res.status === 409 ? `${error} Vyberte prosím jiný čas.` : error);
        setRefreshKey((k) => k + 1); // ať se po návratu do kalendáře ukáže skutečný stav
        return;
      }
      if (!res.ok) throw new Error('server error');
      const data = await res.json() as { ok: boolean; emailSent: boolean; emailVerification: boolean };
      setEmailSent(data.emailSent);
      setEmailVerification(data.emailVerification);
      setStep(4);
      window.scrollTo(0, 0);
    } catch {
      setSubmitError('Nepodařilo se odeslat rezervaci. Zkuste to prosím znovu.');
    } finally {
      setIsSubmitting(false);
    }
  }

  function reset() {
    setStep(1);
    setSel({ dayNo: null, slots: [] });
    setForm((f) => ({ name: f.name, email: f.email, phone: f.phone, note: '', payment: 'hotove' }));
    setTouched(false);
    setEmailVerification(null);
    setRefreshKey(k => k + 1);
    window.scrollTo(0, 0);
  }

  function goStep(n: number) {
    setStep(n);
    window.scrollTo(0, 0);
  }

  // Plovoucí přepínač stavů průvodce — jen na editačním plátně
  const navigator = edit.enabled ? (
    <EditStepNavigator
      step={step} setStep={goStep}
      emailVerification={emailVerification} setEmailVerification={setEmailVerification}
      emailSent={emailSent} setEmailSent={setEmailSent}
      showRules={showRules} setShowRules={setShowRules}
      emailScreen={emailScreen} setEmailScreen={setEmailScreen}
    />
  ) : null;

  // ---------- NÁVRATOVÉ STRÁNKY Z E-MAILU (jen editace) ----------
  if (edit.enabled && emailScreen) {
    return (
      <>
        <EmailReturnScreen screen={emailScreen} />
        {navigator}
      </>
    );
  }

  const holdNotice = <T k="hold_notice" fallback="Rezervaci potvrďte odkazem v e-mailu do 60 minut, potom se termín uvolní." />;

  // ---------- SUCCESS ----------
  if (step === 4) {
    // requiresConfirmation = ověřování zapnuto A e-mail byl odeslán
    const requiresConfirmation = emailVerification && emailSent;

    let leadText: React.ReactNode;
    let emailSectionTitle: React.ReactNode;
    let emailSectionNote: React.ReactNode;

    if (requiresConfirmation) {
      leadText = <T k="success_lead_confirm" fallback="Termín je předběžně zarezervován. Aby byla rezervace platná, je nutné ji potvrdit kliknutím na odkaz v e-mailu." />;
      emailSectionTitle = <T k="success_title_confirm" fallback="Zkontrolujte e-mail a potvrďte rezervaci" />;
      emailSectionNote = (
        <>
          <strong className="skp-hold">{holdNotice}</strong>
          <T k="success_note_confirm" fallback="Odkaz k potvrzení jsme odeslali na výše uvedenou adresu. Rezervaci lze stejným odkazem kdykoliv zdarma zrušit." />
        </>
      );
    } else if (emailVerification && !emailSent) {
      leadText = <T k="success_lead_done" fallback="Rezervace je platná a termín je zarezervován." />;
      emailSectionTitle = <T k="success_title_auto" fallback="Rezervace je potvrzena automaticky" />;
      emailSectionNote = <T k="success_note_auto" fallback="E-mail s odkazem se nepodařilo odeslat, proto jsme rezervaci potvrdili automaticky. Kontaktujte nás, pokud chcete rezervaci zrušit." />;
    } else if (emailSent) {
      leadText = <T k="success_lead_done" fallback="Rezervace je platná a termín je zarezervován." />;
      emailSectionTitle = <T k="success_title_sent" fallback="Potvrzení bylo odesláno na e-mail" />;
      emailSectionNote = <T k="success_note_sent" fallback="Shrnutí rezervace jsme odeslali na výše uvedenou adresu. Rezervaci můžete kdykoli zdarma zrušit odkazem v e-mailu. Pokud zpráva nedorazí, podívejte se i do složky Spam." />;
    } else {
      leadText = <T k="success_lead_done" fallback="Rezervace je platná a termín je zarezervován." />;
      emailSectionTitle = <T k="success_title_plain" fallback="Rezervace je potvrzena" />;
      emailSectionNote = <T k="success_note_plain" fallback="Chcete-li rezervaci zrušit, kontaktujte správce." />;
    }

    return (
      <div className="skp-success">
        <div className="skp-success-card">
          <div className="skp-success-head">
            <div className={`skp-success-badge${requiresConfirmation ? ' pending' : ''}`}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 6 9 17l-5-5"/>
              </svg>
            </div>
            <div>
              <h2>Rezervace přijata</h2>
              <p className="lead">{leadText}</p>
            </div>
          </div>

          <div className={`skp-email-confirm${requiresConfirmation ? ' pending' : ''}`}>
            <div className="skp-email-confirm-icon">
              <Icon.email size={32} />
            </div>
            <div className="skp-email-confirm-body">
              <div className="skp-email-confirm-title">{emailSectionTitle}</div>
              <div className="skp-email-confirm-addr">{form.email}</div>
              <div className="skp-email-confirm-note">{emailSectionNote}</div>
            </div>
          </div>

          <div className="skp-success-detail">
            <div className="row"><span className="k">Termín</span><span className="v">{DOW[selDate!.getDay()]} {fmtDMY(selDate!)}</span></div>
            <div className="row"><span className="k">Čas</span><span className="v">{timeLabel} · {hoursCount} h</span></div>
            {mode === 'gym' && <div className="row"><span className="k">Míst</span><span className="v">{spots}</span></div>}
            <div className="row"><span className="k">Jméno</span><span className="v">{form.name}</span></div>
            <div className="row"><span className="k">Platba</span><span className="v">{form.payment === 'hotove'
              ? <T k="payment_full_hotove" fallback="Osobně při vrácení klíčů" />
              : <T k="payment_full_prevod" fallback="Převodem na účet Sokola" />}</span></div>
            <div className="row"><span className="k">Celkem</span><span className="v" style={{ fontSize: 16 }}>{total} Kč</span></div>
          </div>

          <div className="skp-btn-row">
            <button className="skp-btn-ghost" onClick={reset}>Nová rezervace</button>
            <button className="skp-btn-primary" onClick={onGoOverview}>Hotovo</button>
          </div>
        </div>
        {navigator}
      </div>
    );
  }

  // ---------- summary panel (kroky 1–3) ----------
  const summary = (
    <aside className="skp-summary">
      <h3>Souhrn rezervace</h3>
      <div className="sub">{cfg.court}</div>

      {hoursCount === 0 ? (
        <div className="skp-sum-empty">
          <T k="sum_empty" fallback={'Zatím nemáte vybraný termín.\nKlikněte na volné hodiny v kalendáři.'} />
        </div>
      ) : (
        <>
          <div className="skp-sum-row"><span className="k">Datum</span><span className="v">{DOW[selDate!.getDay()]} {fmtDM(selDate!)}</span></div>
          <div className="skp-sum-row"><span className="k">Čas</span><span className="v">{timeLabel}</span></div>
          <div className="skp-sum-row"><span className="k">Délka</span><span className="v">{hoursCount} {hoursCount === 1 ? 'hodina' : hoursCount < 5 ? 'hodiny' : 'hodin'}</span></div>
          {mode === 'gym' && <div className="skp-sum-row"><span className="k">Míst</span><span className="v">{spots}</span></div>}
          <div className="skp-sum-row"><span className="k">Sazba</span><span className="v">{mode === 'tenis' ? '100 Kč / h' : 'Jednorázový vstup'}</span></div>
          <div className="skp-sum-total"><span className="k">Celkem</span><span className="v">{total} Kč</span></div>
        </>
      )}

      <div className="skp-btn-row">
        {step > 1 && <button className="skp-btn-ghost" onClick={() => goStep(step - 1)}>Zpět</button>}
        {step === 1 && (
          <button className="skp-btn-primary" disabled={hoursCount === 0} onClick={() => goStep(2)}>
            Pokračovat <Icon.arrowR size={18} />
          </button>
        )}
        {step === 2 && (
          <button className="skp-btn-primary" onClick={() => { setTouched(true); if (formOk) goStep(3); }}>
            Pokračovat <Icon.arrowR size={18} />
          </button>
        )}
        {step === 3 && (
          <button className="skp-btn-primary" onClick={() => { void submit(); }} disabled={isSubmitting}>
            {isSubmitting ? 'Odesílám…' : 'Rezervovat'}
          </button>
        )}
      </div>
      {step === 2 && !formOk && touched && (
        <div className="skp-err-msg" style={{ marginTop: 8 }}>Vyplňte prosím všechna povinná pole.</div>
      )}
      {step === 3 && submitError && (
        <div className="skp-err-msg" style={{ marginTop: 8 }}>{submitError}</div>
      )}
    </aside>
  );

  // ---------- STEPPER ----------
  const STEPS: [string, string][] = [['1', 'Termín'], ['2', 'Vaše údaje'], ['3', 'Potvrzení']];
  const stepper = (
    <div className="skp-stepper">
      {STEPS.map(([n, label], i) => {
        const idx = i + 1;
        const isDone = step > idx;
        const cls = step === idx ? 'active' : isDone ? 'done' : '';
        return (
          <React.Fragment key={n}>
            <div
              className={'skp-step ' + cls}
              onClick={isDone ? () => goStep(idx) : undefined}
              style={isDone ? { cursor: 'pointer' } : undefined}
            >
              <span className="num">{isDone ? '✓' : n}</span>
              <span>{label}</span>
            </div>
            {idx < 3 && <span className={'skp-step-line' + (isDone ? ' done' : '')} />}
          </React.Fragment>
        );
      })}
    </div>
  );

  // ---------- STEP CONTENT ----------
  let mainContent: React.ReactNode;

  if (step === 1) {
    mainContent = (
      <div className="sk-cal-panel skp-cal" style={{ flex: 1 }}>
        <div className="skp-weeknav">
          <span className="range"><Icon.cal /> {rangeLabel}</span>
          <>
            <button className="sk-cal-pill icon" onClick={() => setWeekOff((w) => Math.max(0, w - 1))} disabled={weekOff === 0} style={weekOff === 0 ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}>
              <Icon.chev dir="left" />
            </button>
            <button className="sk-cal-pill" onClick={() => setWeekOff(0)}>Dnes</button>
            <button className="sk-cal-pill icon" onClick={() => setWeekOff((w) => Math.min(3, w + 1))} disabled={weekOff === 3} style={weekOff === 3 ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}>
              <Icon.chev />
            </button>
          </>
        </div>

        {mode === 'gym' && (
          <div className="skp-cal-spots">
            <span className="k">Počet míst</span>
            <span className="skp-spots-ctrl">
              <button className="skp-spots-btn" onClick={() => changeSpots(spots - 1)} disabled={spots <= 1}>−</button>
              <span className="skp-spots-val">{spots}</span>
              <button className="skp-spots-btn" onClick={() => changeSpots(spots + 1)} disabled={spots >= cfg.capacity!}>+</button>
            </span>
          </div>
        )}

        {outOfSeason && (
          <div className="skp-cal-season" role="status">
            <Icon.cal size={15} /> Sezóna trvá {season}. Mimo ni rezervovat nejde.
          </div>
        )}

        <div className="sk-cal-scroll-outer">
          <div className="sk-cal-scroll" ref={calScrollRef}>
        <div className="sk-cal-grid" aria-busy={!ready} style={{
          gridTemplateColumns: `${TIME_COL_W}px repeat(7, minmax(${MIN_COL_W}px, 1fr))`,
          gridTemplateRows: `28px repeat(${hours.length}, 1fr)`,
        }}>
          <div className="sk-cal-cell sk-cal-headrow time"></div>
          {week.map((d) => (
            <div key={d.getTime()} className="sk-cal-cell sk-cal-headrow">{DOW[d.getDay()]} {fmtDM(d)}</div>
          ))}
          {hours.map((h) => (
            <React.Fragment key={h}>
              <div className="sk-cal-cell sk-cal-time">{h}:00 – {h + 1}:00</div>
              {week.map((d, i) => {
                const info = slotInfo(d, h);
                const isSel = epochDay(d) === dayNo && slots.includes(h);
                let selCls = '';
                if (isSel) {
                  if (sortedSlots.length === 1) selCls = 'sel sel-only';
                  else if (h === sortedSlots[0]) selCls = 'sel sel-top';
                  else if (h === sortedSlots[sortedSlots.length - 1]) selCls = 'sel sel-bot';
                  else selCls = 'sel sel-mid';
                }
                const cls = ['sk-cal-cell', 'sk-cal-slot', info.st, selCls].filter(Boolean).join(' ');
                return (
                  <div
                    key={d.getTime() + '-' + h}
                    className={cls}
                    data-day={i}
                    data-hour={h}
                    onClick={() => clickSlot(d, h, info.st)}
                    title={slotTitle(d, h, info)}
                  >
                    {mode === 'gym' && (info.st === 'free' || info.st === 'full') && (
                      <span className="cap">{info.remaining}</span>
                    )}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
          </div>
        </div>

        <div className="sk-cal-legend">
          <span><i className="sw" style={{ background: 'var(--sk-status-ok)' }} />Volno</span>
          <span><i className="sw" style={{ background: 'var(--sk-status-busy)' }} />{mode === 'gym' ? 'Plno' : 'Obsazeno'}</span>
          <span><i className="sw" style={{ background: 'var(--sk-green-800)' }} />Vaše volba</span>
          <span><i className="sw" style={{ background: 'var(--sk-status-na)' }} />Zavřeno</span>
          {blockedSlots.length > 0 && (
            <span><i className="sw" style={{ background: 'var(--sk-blocked)' }} />Nedostupné</span>
          )}
          {mode === 'gym' && <span style={{ marginLeft: 'auto', color: 'var(--sk-mute)' }}>Číslo = volná místa</span>}
        </div>
        <div className="skp-cal-tip">
          <Icon.clock size={15} />
          <T as="span" k="cal_tip" fallback="Klikněte na volné hodiny. Sousední hodiny můžete **spojit do delšího bloku**." />
        </div>
      </div>
    );
  } else if (step === 2) {
    const showErr = (ok: boolean) => touched && !ok ? ' err' : '';
    mainContent = (
      <div className="skp-form-card">
        <h3>Vaše údaje</h3>
        <p className="lead">{emailVerification
          ? <T k="step2_lead_verify" fallback="Na e-mail vám pošleme potvrzovací odkaz a detaily rezervace." />
          : <T k="step2_lead_noverify" fallback="Na e-mail vám pošleme shrnutí rezervace." />}</p>
        <div className="skp-form-grid">
          <div className="skp-field full">
            <label>Jméno a příjmení <span className="req">*</span></label>
            <input className={'skp-input' + showErr(nameOk)} value={form.name} placeholder="Jan Novák"
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
            {touched && !nameOk && <span className="skp-err-msg">Zadejte jméno (alespoň 2 znaky).</span>}
          </div>
          <div className="skp-field">
            <label>E-mail <span className="req">*</span></label>
            <input className={'skp-input' + showErr(emailOk)} value={form.email} placeholder="jan@email.cz"
              onChange={(e) => setForm({ ...form, email: e.target.value })} />
            {touched && !emailOk && <span className="skp-err-msg">Zadejte platný e-mail.</span>}
          </div>
          <div className="skp-field">
            <label>Telefon <span style={{ color: 'var(--sk-mute)', fontWeight: 400 }}>(nepovinné)</span></label>
            <input className={'skp-input' + showErr(phoneOk)} value={form.phone} placeholder="+420 777 123 456"
              onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            {touched && !phoneOk && form.phone.trim().length > 0 && <span className="skp-err-msg">Zadejte platné tel. číslo (min. 9 číslic).</span>}
          </div>
          <div className="skp-field full">
            <label>Poznámka <span style={{ color: 'var(--sk-mute)', fontWeight: 400 }}>(nepovinné)</span></label>
            {edit.enabled ? (
              // Placeholder je atribut textarey a nelze ho editovat inline — v editaci
              // ho zastupuje editovatelný text ve stejně stylovaném rámečku.
              <div className="skp-input sk-ed-ph-field">
                <T
                  k={mode === 'tenis' ? 'note_placeholder_tenis' : 'note_placeholder_gym'}
                  fallback={mode === 'tenis' ? 'Např. půjčení vybavení, počet hráčů…' : 'Např. první návštěva, potřebuji instruktora…'}
                />
              </div>
            ) : (
              <textarea className="skp-input" value={form.note}
                placeholder={mode === 'tenis' ? t('note_placeholder_tenis', 'Např. půjčení vybavení, počet hráčů…') : t('note_placeholder_gym', 'Např. první návštěva, potřebuji instruktora…')}
                onChange={(e) => setForm({ ...form, note: e.target.value })} />
            )}
          </div>
          <div className="skp-field full">
            <label>Způsob platby <span className="req">*</span></label>
            <div className="skp-payment">
              <label>
                <input type="radio" name="payment" value="hotove" checked={form.payment === 'hotove'} onChange={() => setForm({ ...form, payment: 'hotove' })} />
                <span><strong><T k="payment_hotove_title" fallback="Osobně" /></strong><T k="payment_hotove_desc" fallback="Při vrácení klíčů u správce" /></span>
              </label>
              <label>
                <input type="radio" name="payment" value="prevod" checked={form.payment === 'prevod'} onChange={() => setForm({ ...form, payment: 'prevod' })} />
                <span><strong><T k="payment_prevod_title" fallback="Převodem" /></strong><T k="payment_prevod_desc" fallback="Na účet Sokola Kramolna" /></span>
              </label>
            </div>
          </div>
          <div className="full">
            <p className="skp-rules-notice">
              <T k="rules_notice" fallback="Vstupem na kurt souhlasíte s" />{' '}
              {/* V editaci klik na odkaz edituje text; modál řádu otevírá navigátor stavů */}
              <a onClick={(e) => { e.preventDefault(); if (!edit.enabled) setShowRules(true); }}>
                <T k="rules_notice_link" fallback="provozním řádem" />
              </a>.
            </p>
          </div>
        </div>
      </div>
    );
  } else if (step === 3) {
    mainContent = (
      <div className="skp-review-card">
        <h3>Zkontrolujte rezervaci</h3>
        <div className="skp-review-sec">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div className="lbl">Termín</div>
            <button className="skp-edit" onClick={() => goStep(1)}>Změnit</button>
          </div>
          <div className="kv"><span className="k">Datum</span><span className="v">{DOW[selDate!.getDay()]} {fmtDMY(selDate!)}</span></div>
          <div className="kv"><span className="k">Čas</span><span className="v">{timeLabel} · {hoursCount} h</span></div>
          {mode === 'gym' && <div className="kv"><span className="k">Míst</span><span className="v">{spots}</span></div>}
        </div>
        <div className="skp-review-sec">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div className="lbl">Kontaktní údaje</div>
            <button className="skp-edit" onClick={() => goStep(2)}>Změnit</button>
          </div>
          <div className="kv"><span className="k">Jméno</span><span className="v">{form.name}</span></div>
          <div className="kv"><span className="k">E-mail</span><span className="v">{form.email}</span></div>
          {form.phone.trim() && <div className="kv"><span className="k">Telefon</span><span className="v">{form.phone}</span></div>}
          {form.note && <div className="kv"><span className="k">Poznámka</span><span className="v" style={{ maxWidth: 260, textAlign: 'right', fontWeight: 400 }}>{form.note}</span></div>}
        </div>
        <div className="skp-review-sec">
          <div className="lbl">Platba</div>
          <div className="kv">
            <span className="k">Způsob platby</span>
            <span className="v">{form.payment === 'hotove'
              ? <T k="payment_full_hotove" fallback="Osobně při vrácení klíčů" />
              : <T k="payment_full_prevod" fallback="Převodem na účet Sokola" />}</span>
          </div>
          <div className="kv"><span className="k">Celkem k úhradě</span><span className="v" style={{ fontSize: 18 }}>{total} Kč</span></div>
          {emailVerification && <strong className="skp-hold">{holdNotice}</strong>}
          <p style={{ fontSize: 13, color: 'var(--sk-mute)', margin: '8px 0 0', lineHeight: 1.5 }}>{emailVerification
            ? <T k="review_cancel_verify" fallback="Rezervaci lze kdykoliv zdarma zrušit kliknutím na odkaz v potvrzovacím e-mailu." />
            : <T k="review_cancel_noverify" fallback="Rezervaci lze zrušit kontaktováním správce." />}</p>
        </div>
      </div>
    );
  }

  // Uložení provozního řádu (patch celého dokumentu — zrcadlí widget doc_sections)
  const saveRad = (patch: Partial<DocData>) => {
    if (radObj) void edit.patchData(radObj.id, { ...radObj.data, ...patch });
  };
  const patchSection = (si: number, patchFn: (s: DocData['sections'][number]) => DocData['sections'][number]) => {
    if (rad) saveRad({ sections: rad.sections.map((s, i) => (i === si ? patchFn(s) : s)) });
  };

  const rulesModal = showRules && rad && (
    <div className="skp-modal-overlay" onClick={() => setShowRules(false)}>
      <div className="skp-modal" onClick={(e) => e.stopPropagation()}>
        <button className="skp-modal-close" onClick={() => setShowRules(false)} aria-label="Zavřít">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M18 6 6 18M6 6l12 12"/>
          </svg>
        </button>
        <EditableText as="h3" value={rad.title} onSave={(v) => saveRad({ title: v })} />
        <EditableText as="p" multiline value={rad.intro} onSave={(v) => saveRad({ intro: v })} />
        {rad.sections.map((sec, si) => (
          <React.Fragment key={si}>
            <div className="sk-ed-row">
              <EditableText as="h4" value={sec.title} onSave={(v) => patchSection(si, (s) => ({ ...s, title: v }))} />
              {edit.enabled && (
                <button type="button" className="sk-ed-doc-del" title="Smazat sekci"
                  onClick={() => { if (window.confirm('Opravdu smazat celou sekci?')) saveRad({ sections: rad.sections.filter((_, i) => i !== si) }); }}>
                  🗑
                </button>
              )}
            </div>
            <ul>
              {sec.items.map((item, ii) => (
                <li key={ii} className="sk-ed-row">
                  <EditableText as="span" multiline value={item}
                    onSave={(v) => patchSection(si, (s) => ({ ...s, items: s.items.map((x, j) => (j === ii ? v : x)) }))} />
                  {edit.enabled && (
                    <button type="button" className="sk-ed-doc-del" title="Smazat bod"
                      onClick={() => patchSection(si, (s) => ({ ...s, items: s.items.filter((_, j) => j !== ii) }))}>
                      🗑
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <AddRowSlot label="Přidat bod" onClick={() => patchSection(si, (s) => ({ ...s, items: [...s.items, 'Nový bod'] }))} />
          </React.Fragment>
        ))}
        <AddRowSlot label="Přidat sekci" onClick={() => saveRad({ sections: [...rad.sections, { title: 'Nová sekce', items: [] }] })} />
        <EditableText as="p" multiline className="skp-modal-footer" value={rad.footer} onSave={(v) => saveRad({ footer: v })} />
        <div style={{ marginTop: 24 }}>
          <button className="skp-btn-primary" style={{ maxWidth: 260 }} onClick={() => setShowRules(false)}>
            Zavřít
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="skp-scroll" style={{ paddingRight: 4 }}>
        <div style={{ marginBottom: 20 }}>{stepper}</div>
        <div className="skp-resv">
          <div className="skp-resv-main">{mainContent}</div>
          {summary}
        </div>
      </div>
      {rulesModal}
      {navigator}
    </>
  );
}
