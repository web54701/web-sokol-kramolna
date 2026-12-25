import { useEffect, useState, type ReactNode } from 'react';
import { ApiError, apiGet, apiSend } from './api';
import { ContentContext } from '../content/hooks';
import { EditContext, type EditApi } from '../content/edit-context';
import { DEFAULT_CONTENT } from '../content/default-content.mjs';
import type { ContentObject } from '../content/types';

/** Stejný fallback jako veřejný ContentProvider — pro neseedovanou DB. */
function defaultObjects(): ContentObject[] {
  const sortByZone = new Map<string, number>();
  return DEFAULT_CONTENT.map((seed, i) => {
    const sort = sortByZone.get(seed.zone) ?? 0;
    sortByZone.set(seed.zone, sort + 1);
    return {
      id: -(i + 1),
      zone: seed.zone,
      type: seed.type,
      sort,
      hidden: false,
      visibility: 'all' as const,
      data: seed.data,
    };
  });
}

/**
 * Obsah pro editační plátno: drží objekty ve stavu, vystavuje je přes existující
 * ContentContext (aby useZone/useSingleton fungovaly beze změny) a zároveň přes
 * EditContext nabízí mutátory, které volají API a optimisticky aktualizují stav.
 */
export function EditorProvider({ children, chromeEditable = false }: {
  children: ReactNode;
  chromeEditable?: boolean;
}) {
  const [objects, setObjects] = useState<ContentObject[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiGet<ContentObject[]>('/api/content')
      .then((data) => { if (!cancelled) setObjects(data.length > 0 ? data : defaultObjects()); })
      .catch(() => { if (!cancelled) setObjects(defaultObjects()); });
    return () => { cancelled = true; };
  }, []);

  /**
   * Odešle změnu. Když ji server nepřijme, vrátí `undo` náhled do původního stavu a chyba
   * se ukáže nad stránkou; dál se vyhodí, aby ji viděl i dialog, ze kterého změna přišla.
   */
  const save = async <R,>(send: () => Promise<R>, undo?: (o: ContentObject) => ContentObject): Promise<R> => {
    try {
      const result = await send();
      setError(null);
      return result;
    } catch (err) {
      if (undo) setObjects((prev) => prev?.map(undo) ?? prev);
      setError(err instanceof ApiError && err.status === 401
        ? 'Změna se neuložila, přihlášení vypršelo. Přihlaste se znovu.'
        : `Změna se neuložila. ${err instanceof ApiError ? err.message : 'Zkontrolujte připojení a zkuste to znovu.'}`);
      throw err;
    }
  };

  const patchData = async (id: number, data: Record<string, unknown>) => {
    const obj = objects?.find((o) => o.id === id);
    if (!obj) return;
    // Optimistická aktualizace HNED (před síťovým požadavkem) — náhled se překreslí
    // okamžitě se správnou hodnotou, nezávisle na časování po await (viz Firefox).
    setObjects((prev) => prev?.map((o) => (o.id === id ? { ...o, data } : o)) ?? prev);
    const undo = (o: ContentObject) => (o.id === id && o.data === data ? { ...o, data: obj.data } : o);
    if (obj.id < 0) {
      // Fallback objekt — zhmotníme POSTem a převezmeme reálné id.
      const res = await save(() => apiSend<{ id: number }>('POST', '/api/admin/content', {
        zone: obj.zone, type: obj.type, data, sort: obj.sort,
      }), undo);
      setObjects((prev) => prev?.map((o) => (o.id === id ? { ...o, id: res.id } : o)) ?? prev);
    } else {
      await save(() => apiSend('PATCH', `/api/admin/content/${id}`, { data }), undo);
    }
  };

  const setHidden = async (id: number, hidden: boolean) => {
    const obj = objects?.find((o) => o.id === id);
    if (!obj) return;
    setObjects((prev) => prev?.map((o) => (o.id === id ? { ...o, hidden } : o)) ?? prev);
    const undo = (o: ContentObject) => (o.id === id ? { ...o, hidden: obj.hidden } : o);
    if (obj.id < 0) {
      const res = await save(async () => {
        const created = await apiSend<{ id: number }>('POST', '/api/admin/content', {
          zone: obj.zone, type: obj.type, data: obj.data, sort: obj.sort,
        });
        await apiSend('PATCH', `/api/admin/content/${created.id}`, { hidden });
        return created;
      }, undo);
      setObjects((prev) => prev?.map((o) => (o.id === id ? { ...o, id: res.id } : o)) ?? prev);
    } else {
      await save(() => apiSend('PATCH', `/api/admin/content/${id}`, { hidden }), undo);
    }
  };

  const remove = async (id: number) => {
    if (id >= 0) await save(() => apiSend('DELETE', `/api/admin/content/${id}`));
    setObjects((prev) => prev?.filter((o) => o.id !== id) ?? prev);
  };

  const createInZone = async (zone: string, type: string, data: Record<string, unknown>) => {
    const res = await save(() => apiSend<{ id: number }>('POST', '/api/admin/content', { zone, type, data }));
    const nextSort = Math.max(-1, ...(objects ?? []).filter((o) => o.zone === zone).map((o) => o.sort)) + 1;
    const created: ContentObject = {
      id: res.id, zone, type, sort: nextSort, hidden: false, visibility: 'all', data,
    };
    setObjects((prev) => [...(prev ?? []), created]);
  };

  const reorder = async (zone: string, orderedIds: number[]) => {
    const before = new Map(objects?.map((o) => [o.id, o.sort]));
    setObjects((prev) => prev?.map((o) =>
      o.zone === zone && orderedIds.includes(o.id) ? { ...o, sort: orderedIds.indexOf(o.id) } : o
    ) ?? prev);
    // Fallback objekty (id < 0) nejsou v DB — pořadí se drží jen lokálně,
    // stejně jako formulářový editor na neseedované DB nic nenabízí.
    if (orderedIds.every((id) => id >= 0)) {
      await save(() => apiSend('PUT', '/api/admin/content/reorder', { zone, ids: orderedIds }),
        (o) => (o.zone === zone ? { ...o, sort: before.get(o.id) ?? o.sort } : o));
    }
  };

  if (objects === null) return <div className="cms-loading">Načítání…</div>;

  const api: EditApi = { enabled: true, chromeEditable, patchData, setHidden, remove, createInZone, reorder };

  return (
    <ContentContext.Provider value={objects}>
      <EditContext.Provider value={api}>
        {children}
        {error && (
          <div className="sk-ed-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)}>Zavřít</button>
          </div>
        )}
      </EditContext.Provider>
    </ContentContext.Provider>
  );
}
