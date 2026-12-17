/*
 * Личное, что не уходит на наш сервер: свои причины бросить и записи о тяге. Лежат в CloudStorage Telegram
 * (у каждого бота своё хранилище, до 1024 ключей по 4096 символов). Вне Telegram и в старых клиентах без
 * CloudStorage: localStorage устройства, в демо только память вкладки, чтобы снимки не зависели от прошлых запусков.
 */

type Store = {
  get(keys: string[]): Promise<Record<string, string>>;
  set(key: string, value: string): Promise<void>;
  remove(keys: string[]): Promise<void>;
  keys(): Promise<string[]>;
};

const tg = () => (window as any).Telegram?.WebApp;

const telegramStore = (cs: any): Store => {
  const call = <T,>(fn: (cb: (err: unknown, res: T) => void) => void) =>
    new Promise<T>((resolve, reject) => fn((err, res) => (err ? reject(err) : resolve(res))));
  return {
    get: (keys) => (keys.length ? call((cb) => cs.getItems(keys, cb)) : Promise.resolve({})),
    set: (key, value) => call((cb) => cs.setItem(key, value, cb)).then(() => undefined),
    remove: (keys) => (keys.length ? call((cb) => cs.removeItems(keys, cb)).then(() => undefined) : Promise.resolve()),
    keys: () => call((cb) => cs.getKeys(cb)),
  };
};

const mapStore = (backing: { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void; keys(): string[] }): Store => ({
  get: async (keys) => Object.fromEntries(keys.map((k) => [k, backing.getItem(k) ?? ''])),
  set: async (k, v) => backing.setItem(k, v),
  remove: async (keys) => keys.forEach((k) => backing.removeItem(k)),
  keys: async () => backing.keys(),
});

const memory = () => {
  const m = new Map<string, string>();
  return mapStore({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), keys: () => [...m.keys()] });
};

const PREFIX = 'chekmayman:';
const local = () =>
  mapStore({
    getItem: (k) => localStorage.getItem(PREFIX + k),
    setItem: (k, v) => localStorage.setItem(PREFIX + k, v),
    removeItem: (k) => localStorage.removeItem(PREFIX + k),
    keys: () => Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length)),
  });

export const cloudStore = (demo: boolean): Store => {
  if (demo) return memory();
  const w = tg();
  if (w?.CloudStorage && (w.isVersionAtLeast?.('6.9') ?? true)) return telegramStore(w.CloudStorage);
  try {
    localStorage.length;
    return local();
  } catch {
    return memory();
  }
};

// ---------- Записи о тяге ----------

/** Ключ месяца: записи за месяц в одной строке, секунды в base36 через запятую (около 500 записей на ключ). */
export const cravingKey = (d: Date) => `cr_${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
const MAX_VALUE = 4000;

export const parseCravings = (values: string[]) =>
  values.flatMap((v) => (v ? v.split(',').map((x) => parseInt(x, 36) * 1000) : [])).filter((t) => Number.isFinite(t));

export const addCraving = (value: string, at: Date) => {
  let list = value ? value.split(',') : [];
  list.push(Math.floor(at.getTime() / 1000).toString(36));
  // Переполнение месяца: старейшие записи уходят, счёт остаётся близким к правде.
  while (list.join(',').length > MAX_VALUE) list = list.slice(1);
  return list.join(',');
};

export const removeCraving = (value: string, at: Date) => {
  const list = value ? value.split(',') : [];
  const i = list.lastIndexOf(Math.floor(at.getTime() / 1000).toString(36));
  if (i >= 0) list.splice(i, 1);
  return list.join(',');
};

// ---------- Причины ----------

export const REASONS_KEY = 'reasons';
export const MAX_REASONS = 3;
export const REASON_LEN = 80;

export const parseReasons = (v: string | undefined): string[] => {
  try {
    const a = JSON.parse(v || '[]');
    return Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x.trim()).slice(0, MAX_REASONS) : [];
  } catch {
    return [];
  }
};
