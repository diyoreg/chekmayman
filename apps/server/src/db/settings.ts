import type { Db } from './index';

/** Служебные флаги в таблице settings: технические работы, штатная остановка. */
export const getSetting = async <T>(db: Db, key: string, fallback: T): Promise<T> => {
  const r = await db.query<{ value: T }>('select value from settings where key = $1', [key]);
  return r.rows.length ? r.rows[0].value : fallback;
};

export const setSetting = async (db: Db, key: string, value: unknown) => {
  await db.query(
    `insert into settings (key, value) values ($1, $2::jsonb)
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(value)],
  );
};
