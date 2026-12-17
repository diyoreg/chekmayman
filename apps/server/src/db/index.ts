import { MIGRATIONS } from './migrations';

/** Всё, что нужно коду от базы. Его реализуют пул pg (прод) и PGlite (тесты). */
export type Db = {
  query<R = any>(sql: string, params?: unknown[]): Promise<{ rows: R[] }>;
  /** Несколько запросов одной транзакцией. */
  tx<T>(fn: (q: Db['query']) => Promise<T>): Promise<T>;
};

/** Применяет недостающие миграции. Блокировка не даёт двум экземплярам сервера мигрировать разом. */
export const migrate = async (db: Db) => {
  await db.tx(async (q) => {
    await q('select pg_advisory_xact_lock(424242)');
    await q('create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())');
    const done = new Set((await q<{ name: string }>('select name from schema_migrations')).rows.map((r) => r.name));
    for (const m of MIGRATIONS) {
      if (done.has(m.name)) continue;
      await q(m.sql);
      await q('insert into schema_migrations (name) values ($1)', [m.name]);
      console.log(`миграция ${m.name}`);
    }
  });
};

/** Пул pg для Railway. Импорт динамический, чтобы тесты на PGlite не тянули pg. */
export const pgDb = async (url: string): Promise<Db & { end: () => Promise<void> }> => {
  const { default: pg } = await import('pg');
  // bigint (Telegram ID) приходит строкой, numeric (стаж) тоже: превращаем в числа. ID до 2^53 безопасны.
  pg.types.setTypeParser(20, (v) => Number(v));
  pg.types.setTypeParser(1700, (v) => Number(v));
  const pool = new pg.Pool({ connectionString: url, max: 10, idleTimeoutMillis: 30_000 });
  return {
    query: (sql, params) => pool.query(sql, params as any[]) as any,
    tx: async (fn) => {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const res = await fn((sql, params) => client.query(sql, params as any[]) as any);
        await client.query('commit');
        return res;
      } catch (e) {
        await client.query('rollback');
        throw e;
      } finally {
        client.release();
      }
    },
    end: () => pool.end(),
  };
};
