import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/** Поля, отсортированные по имени, в виде key=value через перевод строки. */
const dataCheckString = (entries: [string, string][]) =>
  entries
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

export type TgUser = { id: number; language_code?: string };

/**
 * Проверка initData Mini App по документации Telegram: HMAC-SHA256 от отсортированных полей ключом,
 * выведенным из токена бота. Возвращает пользователя или null, если подпись не сошлась или данные старше maxAgeSec.
 */
export const verifyInitData = (initData: string, botToken: string, maxAgeSec = 86_400, now = Date.now()): TgUser | null => {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  params.delete('hash');
  const check = dataCheckString([...params.entries()]);
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secret).update(check).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, 'hex'))) return null;

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || now / 1000 - authDate > maxAgeSec) return null;
  try {
    const user = JSON.parse(params.get('user') ?? '');
    return Number.isSafeInteger(user?.id) ? { id: user.id, language_code: user.language_code } : null;
  } catch {
    return null;
  }
};

/** Подписать initData так же, как Telegram: для тестов и локальной разработки. */
export const signInitData = (fields: Record<string, string>, botToken: string) => {
  const check = dataCheckString(Object.entries(fields));
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = createHmac('sha256', secret).update(check).digest('hex');
  return new URLSearchParams({ ...fields, hash }).toString();
};

// ---------- Токен сессии ----------
// Короткий токен без базы: Telegram ID и срок, подписанные ключом из токена бота. Mini App получает его
// при каждом открытии в обмен на свежий initData.

const b64 = (s: string) => Buffer.from(s).toString('base64url');

export const sessionKey = (botToken: string) => createHash('sha256').update(`session:${botToken}`).digest();

export const issueSession = (uid: number, key: Buffer, ttlSec = 12 * 3600, now = Date.now()) => {
  const body = b64(JSON.stringify({ uid, exp: Math.floor(now / 1000) + ttlSec }));
  return `${body}.${createHmac('sha256', key).update(body).digest('base64url')}`;
};

export const readSession = (token: string | undefined, key: Buffer, now = Date.now()): number | null => {
  const [body, sig] = token?.split('.') ?? [];
  if (!body || !sig) return null;
  const expected = createHmac('sha256', key).update(body).digest();
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(expected, given)) return null;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(body, 'base64url').toString());
    return Number.isSafeInteger(uid) && exp > now / 1000 ? uid : null;
  } catch {
    return null;
  }
};
