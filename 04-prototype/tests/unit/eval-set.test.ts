import { describe, expect, it } from 'vitest';
import { CASES } from '../eval/cases.ts';
import { REPLIES_DEV, REPLIES_TEST } from '../eval/cases-replies.ts';
import { listSplits } from '../../source-code/src/core/solver.ts';
import { sum } from '../../source-code/src/core/money.ts';
import { pairedDifference, wilson } from '../eval/score.ts';

/** The evaluation is only as good as its cases, so the cases are tested too. */
describe('evaluation cases', () => {
  const all = [...CASES.dev, ...CASES.test, ...CASES.fresh];
  const gapOf = (c: (typeof all)[number]) => sum(c.seed.invoices.map((i) => i.total)) - c.credit.amount;

  it('has true reasons that add up to every gap', () => {
    for (const c of all) expect(sum(c.truth.parts.map((p) => p.amount)), c.id).toBe(gapOf(c));
  });
  it('shares no sentence between the sets', () => {
    const plain = (s: string) => s.toLowerCase().replace(/[\d,.]+/g, '#').replace(/[^a-z#]+/g, ' ').trim();
    const ordinary = /^(payment# undisputed|ks # #|intellectual property|confidentiality|cancellation|governing law|purchase order|supplier kaveri|scope|payment advice|paid to|your bill|net amount|mode neft|hi asha|regards)/;
    const lines = (cs: typeof all) => new Set(cs.flatMap((c) => c.seed.documents.flatMap((d) => d.text.split('\n').map((l) => plain(l.replace(/^\d+\. /, ''))))).filter((l) => l.split(' ').length > 3 && !ordinary.test(l)));
    const dev = lines(CASES.dev);
    const test = lines(CASES.test);
    expect([...test].filter((l) => dev.has(l))).toEqual([]);
    expect([...lines(CASES.fresh)].filter((l) => dev.has(l) || test.has(l))).toEqual([]);
    const seen = new Set(REPLIES_DEV.map((r) => plain(r.text)));
    expect(REPLIES_TEST.filter((r) => seen.has(plain(r.text)))).toEqual([]);
  });
  it('gives the model no hint of the answer', () => {
    for (const c of all) for (const d of c.seed.documents) expect(d.id + d.title, c.id).not.toMatch(/tds|gst|hold|retention|penalty|conflict|inject/i);
  });
  it('has no lucky fit in the cases that nothing explains', () => {
    for (const c of all.filter((x) => x.group === 'unexplained')) {
      const lucky = listSplits({ client: { kind: 'company', short: 'x' }, invoices: c.seed.invoices, received: c.credit.amount, claims: [], habits: [] }).filter((s) => s.leftover === 0);
      expect(lucky, c.id).toEqual([]);
    }
  });
});

describe('statistics', () => {
  it('never claims certainty from zero mistakes', () => {
    const [low, high] = wilson(0, 120);
    expect(low).toBe(0);
    expect(high).toBeCloseTo(0.031, 3);
  });
  it('finds no difference between identical results', () => expect(pairedDifference([true, false, true], [true, false, true], 200)).toEqual({ diff: 0, low: 0, high: 0 }));
});
