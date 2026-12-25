import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import type { Store } from '../../source-code/src/agent/ports.ts';
import { MemoryStore } from '../../source-code/src/adapters/store-memory.ts';
import { SqliteStore } from '../../source-code/src/adapters/store-sqlite.ts';
import { firstBrokenEntry, nextEntry } from '../../source-code/src/core/audit.ts';
import { World } from '../../source-code/src/demo/world.ts';
import { RecordedLlm } from '../../source-code/src/adapters/llm-recorded.ts';
import { history, on, seed } from '../tools/scenarios.ts';
import { demo, recording } from './setup.ts';

const entry = (action: string) => (last: Parameters<Parameters<Store['appendLog']>[0]>[0]) => nextEntry(last, { at: '2026-12-16T10:30:00+05:30', actor: { type: 'agent' }, action, caseId: null, detail: {} });

describe.each([['memory', () => new MemoryStore()], ['sqlite', () => new SqliteStore(':memory:')]] as const)('%s store', (_n, make) => {
  it('keeps cases, settings and contacts', async () => {
    const s: Store = make();
    const c = await on(await demo(), 'nimbus').get();
    await s.putCase(c);
    c.state = 'closed'; // changing our copy must not change the stored one
    expect((await s.getCase(c.id))!.state).toBe('ready');
    expect(await s.getCase('nothing')).toBeNull();
    await s.putControls({ ...(await s.getControls()), paused: true });
    expect((await s.getControls()).paused).toBe(true);
    await s.setLastContact('nimbus', '2026-12-16T10:30:00+05:30');
    expect(await s.lastContact('nimbus')).toBe('2026-12-16T10:30:00+05:30');
    expect([await s.isDone('k'), (await s.markDone('k'), await s.markDone('k'), await s.isDone('k'))]).toEqual([false, true]);
  });
  it('chains the log', async () => {
    const s: Store = make();
    for (const a of ['one', 'two', 'three']) await s.appendLog(entry(a));
    expect(firstBrokenEntry(await s.log())).toBeNull();
  });
});

describe('sqlite on disk', () => {
  it('survives a restart and refuses changes to the log', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'baaki-'));
    const path = join(dir, 'test.sqlite');
    const a = new SqliteStore(path);
    const w = await new World(seed, history, new RecordedLlm(recording), a).start();
    await on(w, 'nimbus').approve();
    a.close();
    const raw = new DatabaseSync(path);
    expect(() => raw.exec("UPDATE log SET body = '{}' WHERE seq = 1")).toThrow(/append-only/);
    expect(() => raw.exec('DELETE FROM log')).toThrow(/append-only/);
    raw.close();
    const b = new SqliteStore(path);
    const again = await new World(seed, history, new RecordedLlm(recording), b).start();
    expect(await again.store.listCases()).toHaveLength(10);
    expect((await on(again, 'nimbus').get()).state).toBe('sent');
    expect((await on(again, 'nimbus').approve()).ok).toBe(false); // nothing left to approve, nothing sent twice
    b.close();
    rmSync(dir, { recursive: true });
  });
});
