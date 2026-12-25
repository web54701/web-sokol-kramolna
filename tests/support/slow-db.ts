/// <reference types="@cloudflare/workers-types" />

// Middleware jen pro testovací sestavu (viz server.mjs). Místní databáze odpovídá okamžitě
// a ve stejném vlákně, takže se souběžné požadavky nikdy nepotkají. Na Cloudflare je databáze
// přes síť; tuto odezvu lze zapnout přes PATCH /__test. Výchozí je 0 = beze změny.

let latency = 0;
export const setLatency = (ms: number) => { latency = ms; };

const RAW = Symbol('raw');
type Wrapped = D1PreparedStatement & { [RAW]?: D1PreparedStatement };
const wait = async () => { if (latency > 0) await new Promise((r) => setTimeout(r, latency)); };

function wrapStatement(raw: D1PreparedStatement): Wrapped {
  return new Proxy(raw as Wrapped, {
    get(target, key) {
      if (key === RAW) return target;
      const value = Reflect.get(target, key, target) as unknown;
      if (typeof value !== 'function') return value;
      if (key === 'bind') return (...args: unknown[]) => wrapStatement(target.bind(...args));
      return async (...args: unknown[]) => { await wait(); return await (value as (...a: unknown[]) => unknown).apply(target, args); };
    },
  });
}

function wrapDatabase(db: D1Database): D1Database {
  return new Proxy(db, {
    get(target, key) {
      if (key === 'prepare') return (sql: string) => wrapStatement(target.prepare(sql));
      if (key === 'batch') {
        return async (list: Wrapped[]) => { await wait(); return await target.batch(list.map((s) => s[RAW] ?? s)); };
      }
      const value = Reflect.get(target, key, target) as unknown;
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

const installed = new WeakSet<object>();

export const onRequest: PagesFunction<{ DB: D1Database }> = ({ env, next }) => {
  // Obalit jen jednou, env sdílí všechny požadavky; o čekání rozhoduje až aktuální hodnota.
  if (latency > 0 && !installed.has(env.DB)) {
    env.DB = wrapDatabase(env.DB);
    installed.add(env.DB);
  }
  return next();
};
