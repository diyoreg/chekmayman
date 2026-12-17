import { longStagesFrom, type MeDTO } from '@chekmayman/core';
import type { Db } from './db';

// Профиль человека из базы: общий для API Mini App и бота.

const userRow = (r: any): MeDTO['user'] =>
  r ? { lang: r.lang, createdAt: new Date(r.created_at).toISOString(), tz: r.tz, notifyStages: r.notify_stages, checkinAt: r.checkin_at } : null;
const habitRow = (r: any): MeDTO['habit'] =>
  r ? { quitAt: r.quit_at === null ? null : new Date(r.quit_at).toISOString(), perDay: r.per_day, packPrice: r.pack_price, packSize: r.pack_size, years: r.years } : null;

// Длительность серии, закрытой срывом, мс. Дата отказа могла быть чуть впереди (часы телефона): не в минус.
const STREAK_MS = "greatest(0, extract(epoch from (at - streak_from)) * 1000)";

export const loadMe = async (db: Db, uid: number): Promise<MeDTO> => {
  const [u, h, l] = await Promise.all([
    db.query('select lang, created_at, tz, notify_stages, checkin_at from users where id = $1', [uid]),
    db.query("select * from habits where user_id = $1 and kind = 'cigarettes'", [uid]),
    db.query(`select kind, at, streak_from, ${STREAK_MS}::float8 as ms from lapses where user_id = $1 order by at`, [uid]),
  ]);
  const rows = l.rows as { kind: 'slip' | 'relapse'; at: string; streak_from: string; ms: number }[];
  const last = rows.at(-1);
  // Длинные этапы (от месяца) после «одной-двух» идут от первой серии цепочки: считаем по истории срывов.
  const longFrom = longStagesFrom(rows.map((r) => ({ kind: r.kind, at: new Date(r.at), streakFrom: new Date(r.streak_from) })));
  return {
    user: userRow(u.rows[0]),
    habit: habitRow(h.rows[0]),
    streaks: {
      pastMs: Math.round(rows.reduce((a, r) => a + r.ms, 0)),
      bestMs: Math.round(rows.reduce((a, r) => Math.max(a, r.ms), 0)),
      count: rows.length,
      lastAt: last ? new Date(last.at).toISOString() : null,
      longFrom: longFrom ? longFrom.toISOString() : null,
    },
  };
};

