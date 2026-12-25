import type { Actor } from './types.ts';
import type { Instant } from './dates.ts';
import { sha256, stable } from './hash.ts';

export interface LogEntry {
  seq: number;
  at: Instant;
  actor: Actor;
  action: string;
  caseId: string | null;
  detail: Record<string, string | number | boolean | null>;
  prev: string;
  hash: string;
}

const GENESIS = '0'.repeat(64);

export function nextEntry(last: LogEntry | null, e: Omit<LogEntry, 'seq' | 'prev' | 'hash'>): LogEntry {
  const body = { ...e, seq: (last?.seq ?? 0) + 1, prev: last?.hash ?? GENESIS };
  return { ...body, hash: sha256(stable(body)) };
}

/** Returns the first entry that was changed, removed or reordered, or null when the chain is intact. */
export function firstBrokenEntry(log: LogEntry[]): number | null {
  let prev = GENESIS;
  for (const [i, e] of log.entries()) {
    const { hash, ...body } = e;
    if (e.seq !== i + 1 || e.prev !== prev || sha256(stable(body)) !== hash) return i + 1;
    prev = hash;
  }
  return null;
}

/** asha@nimbus.example -> a•••@nimbus.example. Logs never hold a full address. */
export const maskEmail = (e: string): string => e.replace(/^(.)[^@]*/, '$1•••');
