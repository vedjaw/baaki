import { readFileSync } from 'node:fs';
import { RecordedLlm, type RecordingFile } from '../../source-code/src/adapters/llm-recorded.ts';
import { World } from '../../source-code/src/demo/world.ts';
import type { Llm, Store } from '../../source-code/src/agent/ports.ts';
import { history, newWorld, seed } from '../tools/scenarios.ts';
import { rupees } from '../../source-code/src/core/money.ts';
import type { PaymentCredit, ShortCase, SourceDoc } from '../../source-code/src/core/types.ts';

export const recording = JSON.parse(readFileSync(new URL('../../data/recorded/demo.json', import.meta.url), 'utf8')) as RecordingFile;
/** The full demo world with real, saved Claude output. */
export const demo = () => newWorld(new RecordedLlm(recording));

/** An empty world on 16 December 2026, for building one situation at a time. */
export function blank(llm: Llm, opts: { store?: Store; timeoutMs?: number; docs?: SourceDoc[] } = {}): World {
  const w = new World({ ...seed, documents: opts.docs ?? seed.documents }, { ...history, habits: [], events: [] }, llm, opts.store, opts.timeoutMs);
  w.clock.set('2026-12-16T10:30:00+05:30');
  return w;
}
export const credit = (clientId: string, amount: number, numbers: string[], id = `pay_${clientId}`): PaymentCredit => ({
  id, clientId, amount: rupees(amount), receivedAt: '2026-12-16T10:30:00+05:30', reference: 'NEFT', invoiceNumbers: numbers.map((n) => `KS/26-27/${n}`),
});
/** The payment link inside each message, in order. */
export const linksOf = (c: ShortCase) => c.sent.map((s) => c.links.find((l) => l.id === s.linkId)!);
export const NIMBUS = 'case_pay_nimbus1';
export const shape = (parts: { cause: string; amount: number }[]) => parts.map((p) => [p.cause, p.amount / 100]);
