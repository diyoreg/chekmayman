import { beforeEach, describe, expect, it } from 'vitest';
import { migrate, type Db } from './db';
import { memoryDb } from './db/pglite';
import { markStart, markStop } from './run';

let db: Db;
beforeEach(async () => {
  db = await memoryDb();
  await migrate(db);
});

describe('алерт о перезапуске после сбоя', () => {
  it('первый запуск и обычная выкладка (новая версия поднялась раньше, чем погасла старая): без алерта', async () => {
    expect(await markStart(db, 'd1')).toBe(false);
    expect(await markStart(db, 'd2')).toBe(false);
    await markStop(db, 'd1');
    // Старая версия погасла позже и не отметила новую как остановленную: её сбой всё равно заметим.
    expect(await markStart(db, 'd2')).toBe(true);
  });

  it('штатная остановка и запуск той же выкладки: без алерта', async () => {
    await markStart(db, 'd1');
    await markStop(db, 'd1');
    expect(await markStart(db, 'd1')).toBe(false);
  });

  it('та же выкладка поднялась без штатной остановки: это сбой', async () => {
    await markStart(db, 'd1');
    expect(await markStart(db, 'd1')).toBe(true);
  });
});
