import { describe, expect, it } from 'vitest';
import { addCraving, cravingKey, parseCravings, parseReasons, removeCraving } from './cloud';

describe('записи о тяге в облаке Telegram', () => {
  const a = new Date('2026-12-17T10:00:00Z');
  const b = new Date('2026-12-17T10:05:00Z');

  it('ключ по месяцу, запись и отмена последней', () => {
    expect(cravingKey(a)).toBe('cr_202612');
    const v = addCraving(addCraving('', a), b);
    expect(parseCravings([v])).toEqual([a.getTime(), b.getTime()]);
    expect(parseCravings([removeCraving(v, b)])).toEqual([a.getTime()]);
    expect(removeCraving('', b)).toBe('');
  });

  it('значение не превышает предел CloudStorage (4096 символов)', () => {
    let v = '';
    for (let i = 0; i < 700; i++) v = addCraving(v, new Date(a.getTime() + i * 1000));
    expect(v.length).toBeLessThanOrEqual(4000);
    expect(parseCravings([v]).at(-1)).toBe(a.getTime() + 699_000);
  });

  it('причины: до трёх, мусор не ломает экран', () => {
    expect(parseReasons('["a"," ","b","c","d"]')).toEqual(['a', 'b', 'c']);
    expect(parseReasons('{')).toEqual([]);
    expect(parseReasons(undefined)).toEqual([]);
  });
});
