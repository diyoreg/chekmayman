import { InlineKeyboard, type Api } from 'grammy';
import {
  BOT_TEXTS,
  STAGE_TEXT,
  amount,
  dateParts,
  dateText,
  isLang,
  longStagesFrom,
  stageKey,
  stageProgress,
  toCyrillic,
  type Lang,
  type LapseKind,
  type StageView,
} from '@chekmayman/core';
import type { Db } from './db';
import { deliver, screenUrl } from './bot';

/** Пишем только днём по часовому поясу человека: этап, пройденный в 3:00, поздравим в 9:00. */
export const DAY_FROM = 9;
export const DAY_TO = 21;
/** Сколько назад смотрим на пройденные этапы: хватает, чтобы пережить ночь и перезапуск сервера. */
const LOOKBACK_MS = 36 * 3_600_000;
/** Вечерний вопрос задаём в течение двух часов после выбранного времени, позже уже не к месту. */
const CHECKIN_WINDOW_MIN = 120;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const stageTitle = (v: StageView, lang: Lang) => amount(v.stage.n, v.stage.unit, lang);
const stageText = (v: StageView, lang: Lang) => {
  const key = stageKey(v.stage);
  return lang === 'ru' ? STAGE_TEXT.ru[key] : lang === 'uz-Cyrl' ? toCyrillic(STAGE_TEXT.uz[key]) : STAGE_TEXT.uz[key];
};

/** Поздравляем с этапами от суток: часовые в первый день шли бы пачкой из пяти сообщений. */
export const congratulated = (v: StageView) => v.stage.unit !== 'soat';
/** Ключ поздравления: этап и его точка отсчёта. После срыва короткие этапы идут заново, и поздравление снова к месту. */
export const congratsKey = (v: StageView) => `stage:${stageKey(v.stage)}:${v.from.getTime()}`;

export type Tick = { db: Db; api: Api; webAppUrl: string; botUsername: string | null; now: Date };

/** Один проход планировщика: поздравления и вечерние вопросы. Повторный проход ничего не дублирует. */
export const runTick = async (tick: Tick) => ({ stages: await sendStageCongrats(tick), checkins: await sendCheckins(tick) });

type Row = { id: number; lang: string; tz: string; created_at: string; quit_at: string };

export const sendStageCongrats = async ({ db, api, webAppUrl, botUsername, now }: Tick) => {
  const users = (
    await db.query<Row>(
      `select u.id, u.lang, u.tz, u.created_at, h.quit_at from users u
       join habits h on h.user_id = u.id and h.kind = 'cigarettes'
       where u.notify_stages and u.blocked_at is null and h.quit_at is not null and h.quit_at <= $1`,
      [now],
    )
  ).rows;
  if (!users.length) return 0;
  const lapses = (
    await db.query<{ user_id: number; kind: LapseKind; at: string; streak_from: string }>(
      'select user_id, kind, at, streak_from from lapses where user_id = any($1) order by at',
      [users.map((u) => u.id)],
    )
  ).rows;
  let sent = 0;
  for (const u of users) {
    const hour = dateParts(now, u.tz).hour;
    if (hour < DAY_FROM || hour >= DAY_TO) continue;
    const mine = lapses.filter((l) => l.user_id === u.id).map((l) => ({ kind: l.kind, at: new Date(l.at), streakFrom: new Date(l.streak_from) }));
    const progress = stageProgress(new Date(u.quit_at), longStagesFrom(mine), now);
    // Пройденные недавно и уже после регистрации: тому, кто бросил год назад, не шлём 19 поздравлений разом.
    const since = Math.max(now.getTime() - LOOKBACK_MS, new Date(u.created_at).getTime());
    const due = progress.views.filter((v) => v.passed && congratulated(v) && v.end.getTime() > since);
    if (!due.length) continue;
    const done = new Set(
      (await db.query<{ key: string }>('select key from notifications where user_id = $1 and key = any($2)', [u.id, due.map(congratsKey)])).rows.map((r) => r.key),
    );
    const fresh = due.filter((v) => !done.has(congratsKey(v)));
    if (!fresh.length) continue;
    // Несколько сразу (ночь, простой сервера): поздравляем с последним, остальные отмечаем как отправленные.
    const latest = fresh.reduce((a, b) => (b.end > a.end ? b : a));
    const claimed = (
      await db.query<{ key: string }>(
        `insert into notifications (user_id, key) select $1, unnest($2::text[]) on conflict do nothing returning key`,
        [u.id, fresh.map(congratsKey)],
      )
    ).rows.map((r) => r.key);
    // Ключ забрал другой экземпляр сервера: он и отправит.
    if (!claimed.includes(congratsKey(latest))) continue;

    const lang: Lang = isLang(u.lang) ? u.lang : 'uz';
    const t = BOT_TEXTS[lang];
    const title = stageTitle(latest, lang);
    const next = progress.views.filter((v) => !v.passed).sort((a, b) => a.end.getTime() - b.end.getTime())[0];
    const text = [
      `<b>${esc(t.stageDone(title))}</b>`,
      `${esc(stageText(latest, lang))}.`,
      ...(next ? ['', esc(t.stageNext(stageTitle(next, lang), dateText(next.end, lang, now, u.tz)))] : []),
    ].join('\n');
    const kb = new InlineKeyboard();
    if (botUsername) {
      const share = `https://t.me/share/url?url=${encodeURIComponent(`https://t.me/${botUsername}`)}&text=${encodeURIComponent(t.shareText(title))}`;
      kb.url(t.share, share).row();
    }
    kb.webApp(t.open, screenUrl(webAppUrl, 'stages'));
    try {
      if (await deliver(db, u.id, () => api.sendMessage(u.id, text, { parse_mode: 'HTML', reply_markup: kb }))) sent++;
    } catch (e) {
      // Не дошло по другой причине: снимаем отметку, попробуем на следующем проходе.
      await db.query('delete from notifications where user_id = $1 and key = any($2)', [u.id, claimed]);
      throw e;
    }
  }
  return sent;
};

const pad = (n: number) => String(n).padStart(2, '0');

export const sendCheckins = async ({ db, api, now }: Tick) => {
  const users = (
    await db.query<{ id: number; lang: string; tz: string; checkin_at: string }>(
      `select u.id, u.lang, u.tz, u.checkin_at from users u
       join habits h on h.user_id = u.id and h.kind = 'cigarettes'
       where u.checkin_at is not null and u.blocked_at is null and h.quit_at is not null and h.quit_at <= $1`,
      [now],
    )
  ).rows;
  let sent = 0;
  for (const u of users) {
    const p = dateParts(now, u.tz);
    const [hh, mm] = u.checkin_at.split(':').map(Number);
    const minutes = p.hour * 60 + p.minute - (hh * 60 + mm);
    if (minutes < 0 || minutes >= CHECKIN_WINDOW_MIN) continue;
    const today = `${p.year}-${pad(p.month)}-${pad(p.day)}`;
    // Отметка «сегодня спросили» до отправки: второй экземпляр сервера не спросит дважды.
    const claim = await db.query('update users set checkin_sent_on = $2 where id = $1 and checkin_sent_on is distinct from $2 returning id', [u.id, today]);
    if (!claim.rows.length) continue;
    const t = BOT_TEXTS[isLang(u.lang) ? u.lang : 'uz'];
    const kb = new InlineKeyboard().text(t.checkinOk, 'ci:ok').row().text(t.checkinHard, 'ci:hard').row().text(t.checkinLapse, 'ci:lapse');
    if (await deliver(db, u.id, () => api.sendMessage(u.id, t.checkin, { reply_markup: kb }))) sent++;
  }
  return sent;
};
