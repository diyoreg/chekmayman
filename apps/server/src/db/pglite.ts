import type { Db } from './index';

/** Postgres в памяти процесса для тестов и локального запуска: тот же SQL, что на Railway, без сервера. */
export const memoryDb = async (): Promise<Db> => {
  // Пакет подключается только здесь: в прод-сборке этот код не выполняется.
  const { PGlite, types } = await import('@electric-sql/pglite');
  const pg = await PGlite.create({ parsers: { [types.INT8]: Number, [types.NUMERIC]: Number } });
  // Миграции из нескольких команд идут через exec, запросы с параметрами через query.
  const run = (t: Pick<typeof pg, 'query' | 'exec'>) => (sql: string, params?: unknown[]) =>
    (params?.length ? t.query(sql, params) : t.exec(sql).then((r) => r.at(-1) ?? { rows: [] })) as any;
  return { query: run(pg), tx: (fn) => pg.transaction((t) => fn(run(t))) };
};
