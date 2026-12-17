import type { Api } from 'grammy';

/**
 * Алерты: в канал ops (OPS_CHAT_ID) или, пока его нет, админам в личку. Одинаковые алерты не чаще
 * раза в 10 минут, чтобы сбой в цикле не превратился в поток сообщений.
 */
export const createAlerts = (api: Api | null, targets: number[], env: string) => {
  const last = new Map<string, number>();
  return async (key: string, text: string, everyMs = 10 * 60_000) => {
    console.error(`alert ${key}: ${text}`);
    if (!api || !targets.length) return;
    const t = Date.now();
    if ((last.get(key) ?? -Infinity) > t - everyMs) return;
    last.set(key, t);
    for (const id of targets) await api.sendMessage(id, `Chekmayman! (${env}): ${text}`.slice(0, 4000)).catch(() => {});
  };
};

export type Alert = ReturnType<typeof createAlerts>;
