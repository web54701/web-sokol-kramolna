import { useState } from 'react';
import { IconByName } from '../components/IconByName';
import { MediaPickerModal } from './MediaPickerModal';
import { TYPES, ICON_OPTIONS, type FieldDef } from './schema';
import type { DocSection } from '../content/types';

type Props = {
  title: string;
  typeKey: string;
  initial: Record<string, unknown>;
  onSave: (data: Record<string, unknown>) => Promise<void>;
  onClose: () => void;
};

export function ObjectForm({ title, typeKey, initial, onSave, onClose }: Props) {
  const def = TYPES[typeKey];
  const [data, setData] = useState<Record<string, unknown>>({ ...def.empty, ...initial });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (key: string, value: unknown) => setData((d) => ({ ...d, [key]: value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSave(data);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uložení se nezdařilo.');
      setBusy(false);
    }
  };

  return (
    <div className="cms-modal-overlay" onClick={onClose}>
      <form className="cms-modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="cms-modal-head">
          <h3>{title}</h3>
          <button type="button" className="cms-modal-close" onClick={onClose} aria-label="Zavřít">✕</button>
        </div>
        <div className="cms-modal-body">
          {def.fields.map((f) => (
            <Field key={f.key} field={f} value={data[f.key]} onChange={(v) => set(f.key, v)} />
          ))}
          {error && <p className="cms-login-error">{error}</p>}
        </div>
        <div className="cms-modal-foot">
          <button type="button" className="cms-btn-secondary" onClick={onClose}>Zrušit</button>
          <button type="submit" className="skp-btn-primary" disabled={busy}>
            {busy ? 'Ukládání…' : 'Uložit'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ field, value, onChange }: {
  field: FieldDef;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const id = `cms-f-${field.key}`;

  return (
    <div className="skp-field cms-field">
      <label htmlFor={id}>{field.label}</label>

      {field.widget === 'text' && (
        <input id={id} className="skp-input" type="text"
          value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
      )}

      {field.widget === 'multiline' && (
        <textarea id={id} className="skp-input cms-textarea"
          value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
      )}

      {field.widget === 'select' && (
        <select id={id} className="skp-input cms-select"
          value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
          {field.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}

      {field.widget === 'image' && (
        <ImageField id={id} value={String(value ?? '')} onChange={onChange} />
      )}

      {field.widget === 'icon' && (
        <div className="cms-icon-grid">
          {ICON_OPTIONS.map((name) => (
            <button key={name} type="button"
              className={'cms-icon-btn' + (value === name ? ' active' : '')}
              onClick={() => onChange(name)} title={name}>
              <IconByName name={name} size={20} />
            </button>
          ))}
        </div>
      )}

      {field.widget === 'lines' && (
        <textarea id={id} className="skp-input cms-textarea"
          value={Array.isArray(value) ? (value as string[]).join('\n') : ''}
          onChange={(e) => onChange(e.target.value.split('\n'))} />
      )}

      {field.widget === 'doc_sections' && (
        <DocSectionsEditor sections={Array.isArray(value) ? value as DocSection[] : []} onChange={onChange} />
      )}

      {field.help && <p className="cms-field-help">{field.help}</p>}
    </div>
  );
}

function ImageField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [picking, setPicking] = useState(false);

  return (
    <div className="cms-image-field">
      {value && <img className="cms-image-thumb" src={value} alt="" />}
      <input id={id} className="skp-input" type="text" placeholder="/media/…"
        value={value} onChange={(e) => onChange(e.target.value)} />
      <button type="button" className="cms-btn-secondary" onClick={() => setPicking(true)}>Vybrat…</button>
      {picking && (
        <MediaPickerModal
          onPick={(url) => { onChange(url); setPicking(false); }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}

function DocSectionsEditor({ sections, onChange }: { sections: DocSection[]; onChange: (sections: DocSection[]) => void }) {
  const setSection = (i: number, patch: Partial<DocSection>) =>
    onChange(sections.map((s, si) => (si === i ? { ...s, ...patch } : s)));

  return (
    <div className="cms-doc-editor">
      {sections.map((sec, i) => (
        <div key={i} className="cms-doc-section">
          <div className="cms-doc-section-head">
            <input className="skp-input" placeholder="Nadpis sekce"
              value={sec.title} onChange={(e) => setSection(i, { title: e.target.value })} />
            <button type="button" className="cms-row-btn"
              onClick={() => onChange(sections.filter((_, si) => si !== i))} title="Smazat sekci">🗑</button>
          </div>
          <textarea className="skp-input cms-textarea" placeholder="Jeden bod na řádek; **text** = tučně"
            value={sec.items.join('\n')}
            onChange={(e) => setSection(i, { items: e.target.value.split('\n') })} />
        </div>
      ))}
      <button type="button" className="cms-btn-secondary"
        onClick={() => onChange([...sections, { title: '', items: [] }])}>
        + Přidat sekci
      </button>
    </div>
  );
}
