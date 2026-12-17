import type { Db } from './db';
import { getSetting, setSetting } from './db/settings';

type Run = { deploy: string; clean: boolean };

/**
 * Отметка о запуске. Railway при выкладке сначала поднимает новую версию и только потом гасит старую,
 * поэтому сбоем считаем только перезапуск той же выкладки без штатной остановки. Вернёт true, если так.
 */
export const markStart = async (db: Db, deploy: string) => {
  const prev = await getSetting<Run | null>(db, 'run', null);
  await setSetting(db, 'run', { deploy, clean: false } satisfies Run);
  return !!prev && prev.deploy === deploy && !prev.clean;
};

/** Штатная остановка: отмечаем только свою выкладку, старая версия не перезапишет отметку новой. */
export const markStop = (db: Db, deploy: string) =>
  db.query(`update settings set value = jsonb_set(value, '{clean}', 'true'), updated_at = now() where key = 'run' and value->>'deploy' = $1`, [deploy]);
