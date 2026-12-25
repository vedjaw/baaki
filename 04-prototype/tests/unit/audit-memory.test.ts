import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { firstBrokenEntry, maskEmail, nextEntry, type LogEntry } from '../../source-code/src/core/audit.ts';
import { sha256, stable } from '../../source-code/src/core/hash.ts';
import { learnFrom } from '../../source-code/src/core/memory.ts';
import { rupees } from '../../source-code/src/core/money.ts';
import type { ShortCase } from '../../source-code/src/core/types.ts';
import { client, contact, part } from './helpers.ts';

describe('log', () => {
  const build = () => { const log: LogEntry[] = []; for (let i = 0; i < 5; i++) log.push(nextEntry(log.at(-1) ?? null, { at: '2026-12-16T10:30:00+05:30', actor: { type: 'agent' }, action: `step.${i}`, caseId: 'c', detail: { n: i } })); return log; };
  it('matches the standard SHA-256', () => { for (const s of ['', 'abc', 'x'.repeat(200), 'बाकी ₹36,000']) expect(sha256(s)).toBe(createHash('sha256').update(s).digest('hex')); });
  it('ignores key order', () => expect(stable({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe(stable({ a: [2, { c: 4, d: 3 }], b: 1 })));
  it('accepts an untouched log', () => expect(firstBrokenEntry(build())).toBeNull());
  it('finds a changed entry', () => { const l = build(); l[2]!.detail.n = 99; expect(firstBrokenEntry(l)).toBe(3); });
  it('finds a removed entry', () => { const l = build(); l.splice(1, 1); expect(firstBrokenEntry(l)).toBe(2); });
  it('masks email addresses', () => expect(maskEmail('priya@nimbus.example')).toBe('p•••@nimbus.example'));
});

describe('learning', () => {
  const closed = (outcome: ShortCase['outcome'], sentProof = true): ShortCase => ({
    id: 'x', clientId: 'nimbus', paymentId: 'p', invoiceNumbers: ['KS/26-27/0142'], expected: 0, received: 0, gap: 0, openedAt: '2026-12-11T14:05:00+05:30', state: 'closed', version: 1,
    parts: [part({ cause: 'tds', answer: 'tax_credit', amount: rupees(20000), rate: 10 }), part({ cause: 'gst_hold', answer: 'yours', amount: rupees(36000) })],
    confidence: 'confirmed', notes: [], readBy: 'claude', suspicious: [], docIds: [], next: null, draft: null, links: [], credits: [], lastReplyAt: null, recovered: rupees(36000), waitingFor: null, scheduled: null, error: null, outcome, timeline: [],
    sent: sentProof ? [{ at: '2026-12-16T10:31:00+05:30', version: 1, to: contact, subject: '', body: '', amount: rupees(36000), attachments: [], linkId: null, approvedBy: 'Asha', kind: 'send_proof', about: ['gst_hold'] }] : [],
  });
  const won = { kind: 'recovered', recovered: rupees(36000), closedAt: '2026-12-18T11:42:00+05:30' } as const;

  it('learns nothing while a case is open', () => expect(learnFrom(closed(null), client, [], []).habits).toEqual([]));
  it('remembers the tax rate and how fast proof worked', () => {
    const r = learnFrom(closed(won), client, [], []);
    expect(r.habits.map((h) => [h.kind, h.times])).toEqual([['tds_rate', 1], ['gst_hold', 1]]);
    expect(r.habits[1]!.daysAfterProof).toEqual([2]);
    expect(r.rules).toEqual([]);
  });
  it('suggests a rule after two matches, switched off', () => {
    const first = learnFrom(closed(won), client, [], []);
    const second = learnFrom(closed(won), client, first.habits, first.rules);
    expect(second.rules).toHaveLength(1);
    expect(second.rules[0]!.status).toBe('suggested');
  });
  it('does not learn from a guess that nobody confirmed', () => {
    const c = closed({ ...won, kind: 'closed_by_merchant', recovered: 0 });
    c.parts[0]!.basis = 'arithmetic';
    expect(learnFrom(c, client, [], []).habits).toEqual([]);
  });
  it('does not learn a GST habit from money that never came back', () => expect(learnFrom(closed({ ...won, kind: 'closed_by_merchant', recovered: 0 }), client, [], []).habits.map((h) => h.kind)).toEqual(['tds_rate']));
});
