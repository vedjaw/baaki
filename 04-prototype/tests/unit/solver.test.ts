import { describe, expect, it } from 'vitest';
import { explain, totalOf } from '../../source-code/src/core/explain.ts';
import { rupees, sum } from '../../source-code/src/core/money.ts';
import type { Claim } from '../../source-code/src/core/types.ts';
import { claim, client, government, invoice, shape } from './helpers.ts';

const run = (fee: number, received: number, claims: Claim[] = [], extra: Partial<Parameters<typeof explain>[0]> = {}) =>
  explain({ client, invoices: [invoice(fee)], received: rupees(received), claims, habits: [], ...extra });

describe('one invoice', () => {
  it('splits ₹56,000 into tax and held GST', () => {
    const e = run(200000, 180000, [claim({ kind: 'tds', amount: rupees(20000), percent: 10 }), claim({ kind: 'gst_hold' })]);
    expect(shape(e.parts)).toEqual([['tds', 20000], ['gst_hold', 36000]]);
    expect(e.confidence).toBe('confirmed');
  });
  it('is only "likely" when arithmetic is the sole support', () => {
    const e = run(200000, 180000);
    expect(shape(e.parts)).toEqual([['tds', 20000], ['gst_hold', 36000]]);
    expect(e.confidence).toBe('likely');
  });
  it('trusts past behaviour for the tax rate', () => {
    const e = run(150000, 174000, [], { habits: [{ id: 'h', clientId: 'nimbus', kind: 'tds_rate', rate: 2, onTotal: false, times: 2, lastSeen: '2026-10-01' }] });
    expect(shape(e.parts)).toEqual([['tds', 3000]]);
    expect(e.confidence).toBe('confirmed');
  });
  it('believes a sentence over a neat number, even when the sentence has no figure', () => {
    // 10% of the fee is missing. That looks exactly like tax, but the client says why it cut the money.
    const e = run(40000, 43200, [claim({ kind: 'deduction', reason: 'Two posts not delivered' })]);
    expect(shape(e.parts)).toEqual([['deduction', 4000]]);
    expect(e.confidence).toBe('likely');
    const known = run(40000, 39200, [claim({ kind: 'tds', amount: rupees(4000), percent: 10 }), claim({ kind: 'security_held' })]);
    expect(shape(known.parts)).toEqual([['tds', 4000], ['security_held', 4000]]);
  });
  it('is not talked out of a documented reason by a sentence without a figure', () => {
    const e = run(40000, 43200, [claim({ kind: 'tds', amount: rupees(4000), percent: 10 }), claim({ kind: 'deduction' })]);
    expect(shape(e.parts)).toEqual([['tds', 4000]]);
  });
  it('joins one deduction that two documents describe in different ways', () => {
    // The payment advice gives the amount. The order gives the percentage and the date.
    const e = run(450000, 463500, [claim({ kind: 'tds', amount: rupees(45000), percent: 10 }), claim({ kind: 'security_held', amount: rupees(22500), sourceId: 'advice' }), claim({ kind: 'security_held', percent: 5, percentOf: 'fee', releaseOn: '2027-03-15', sourceId: 'order' })]);
    expect(shape(e.parts)).toEqual([['tds', 45000], ['security_held', 22500]]);
    expect(e.confidence).toBe('confirmed');
    const held = e.parts.find((p) => p.cause === 'security_held')!;
    expect(held.dueOn).toBe('2027-03-15');
    expect(held.evidence!.map((x) => x.sourceId)).toEqual(['advice', 'order']);
  });
  it('does not read a 10% gap as tax when the documents say 2% tax and 8% security', () => {
    const e = run(250000, 270000, [claim({ kind: 'tds', amount: rupees(5000), percent: 2 }), claim({ kind: 'security_held', percent: 8, percentOf: 'fee', releaseOn: '2027-01-04' })]);
    expect(shape(e.parts)).toEqual([['tds', 5000], ['security_held', 20000]]);
    expect(totalOf(e.parts, 'yours')).toBe(rupees(20000));
    expect(run(250000, 270000).parts[0]!.amount).toBe(rupees(25000)); // the same numbers without documents
  });
  it('separates tax that was wrongly cut on the GST', () => {
    const e = run(80000, 84960, [claim({ kind: 'tds', percent: 10, percentOf: 'invoice_total' })]);
    expect(shape(e.parts)).toEqual([['tds', 8000], ['tds_on_gst', 1440]]);
    expect(e.confidence).toBe('confirmed');
  });
  it('gives commercial deductions to the merchant', () => {
    const e = run(120000, 124200, [claim({ kind: 'tds', percent: 2 }), claim({ kind: 'deduction', amount: rupees(15000), reason: 'late delivery' })]);
    expect(shape(e.parts)).toEqual([['tds', 2400], ['deduction', 15000]]);
    expect(totalOf(e.parts, 'your_call')).toBe(rupees(15000));
  });
  it('shows every document that supports a part', () => {
    const e = run(200000, 180000, [claim({ kind: 'tds', amount: rupees(20000), percent: 10 }), claim({ kind: 'gst_hold', amount: rupees(36000), quote: 'on hold 36,000' }), claim({ kind: 'gst_hold', quote: 'released after GSTR-2B' })]);
    expect(e.parts[1]!.evidence!.map((x) => x.quote)).toEqual(['on hold 36,000', 'released after GSTR-2B']);
  });
  it('accepts a part of the GST held back only when a document gives the amount', () => {
    expect(shape(run(200000, 198000, [claim({ kind: 'tds', percent: 10 }), claim({ kind: 'gst_hold', amount: rupees(18000) })]).parts)).toEqual([['tds', 20000], ['gst_hold', 18000]]);
    expect(shape(run(200000, 198000, [claim({ kind: 'tds', percent: 10 })]).parts)).toEqual([['tds', 20000], ['unexplained', 18000]]);
  });
  it('never prefers a lucky fit over what a document says', () => {
    // 1% tax plus the full GST also makes 38,000, but the client wrote 10%.
    const e = run(200000, 198000, [claim({ kind: 'tds', percent: 10 })]);
    expect(e.parts.find((p) => p.cause === 'tds')!.amount).toBe(rupees(20000));
    expect(e.confidence).toBe('unclear');
  });
  it('keeps a stated tax at an unusual rate, but asks the merchant to confirm it', () => {
    const e = run(100000, 114500, [claim({ kind: 'tds', amount: rupees(3500) })]);
    expect(shape(e.parts)).toEqual([['tds', 3500]]);
    expect(e.confidence).toBe('likely');
  });
  it('treats a deduction without an amount as the rest, and only as likely', () => {
    const e = run(120000, 124200, [claim({ kind: 'tds', percent: 2 }), claim({ kind: 'deduction', reason: 'late delivery' })]);
    expect(shape(e.parts)).toEqual([['tds', 2400], ['deduction', 15000]]);
    expect(e.confidence).toBe('likely');
  });
  it('reminds the merchant of an earlier correction', () => {
    const e = run(150000, 174000, [], { habits: [{ id: 'h', clientId: 'nimbus', kind: 'reason_correction', from: 'tds', to: 'deduction', times: 1, lastSeen: '2026-10-01' }] });
    expect(e.notes.join()).toMatch(/You corrected this reason for Nimbus before/);
  });
  it('says so when nothing explains the gap', () => {
    const e = run(90000, 98000);
    expect(shape(e.parts)).toEqual([['unexplained', 8200]]);
    expect(e.confidence).toBe('unclear');
  });
  it('keeps what is known and leaves the rest open', () => {
    const e = run(90000, 98000, [], { habits: [{ id: 'h', clientId: 'nimbus', kind: 'tds_rate', rate: 2, onTotal: false, times: 2, lastSeen: '2026-10-01' }] });
    expect(shape(e.parts)).toEqual([['tds', 1800], ['unexplained', 6400]]);
  });
  it('does not claim a GST hold just because the contract allows one', () => {
    const e = run(150000, 174000, [claim({ kind: 'gst_hold' }), claim({ kind: 'tds', percent: 2 })]);
    expect(shape(e.parts)).toEqual([['tds', 3000]]);
  });
  it('allows one rupee of rounding and still adds up', () => {
    const inv = invoice(33333);
    const e = explain({ client, invoices: [inv], received: inv.total - rupees(666), claims: [], habits: [] });
    expect(sum(e.parts.map((p) => p.amount))).toBe(rupees(666));
    expect(e.parts[0]!.cause).toBe('tds');
  });
});

describe('government client', () => {
  it('separates income-tax TDS from GST-TDS', () => {
    const e = explain({ client: government, invoices: [invoice(400000)], received: rupees(456000), claims: [claim({ kind: 'tds', amount: rupees(8000), percent: 2 }), claim({ kind: 'gst_tds', amount: rupees(8000), percent: 2 })], habits: [] });
    expect(shape(e.parts)).toEqual([['tds', 8000], ['gst_tds', 8000]]);
    expect(e.confidence).toBe('confirmed');
  });
});

describe('one payment for several invoices', () => {
  const three = [invoice(40000, 'KS/26-27/0131'), invoice(65000, 'KS/26-27/0134'), invoice(55000, 'KS/26-27/0137')];
  it('adds up tax lines that name one invoice each', () => {
    const lines = [claim({ kind: 'tds', amount: rupees(800), percent: 2, invoiceNumbers: ['KS/26-27/0131'] }), claim({ kind: 'tds', amount: rupees(1300), percent: 2, invoiceNumbers: ['KS/26-27/0134'] })];
    const e = explain({ client, invoices: three, received: rupees(121800), claims: lines, habits: [] });
    expect(shape(e.parts)).toEqual([['tds', 2100], ['invoice_missed', 64900]]);
    expect(e.parts[0]!.evidence).toHaveLength(2);
    expect(e.notes).toEqual([]);
  });
  it('finds the invoice that was left out', () => {
    const e = explain({ client, invoices: three, received: rupees(121800), claims: [claim({ kind: 'tds', percent: 2 })], habits: [] });
    expect(shape(e.parts)).toEqual([['tds', 2100], ['invoice_missed', 64900]]);
    expect(e.parts[1]!.invoiceNumbers).toEqual(['KS/26-27/0137']);
    expect(e.confidence).toBe('likely');
  });
});

describe('rules that hold for any payment', () => {
  // A small seeded generator, so a failure can be repeated.
  let s = 20261222;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)]!;

  it('parts always add up to the gap, are never negative, and are never invented', () => {
    for (let i = 0; i < 3000; i++) {
      const inv = invoice(5000 + Math.floor(rnd() * 900000));
      const received = Math.floor(rnd() * (inv.total / 100)) * 100;
      const claims = [claim({ kind: 'tds', percent: pick([1, 2, 10]) }), claim({ kind: 'gst_hold' }), claim({ kind: 'security_held', percent: pick([5, 8, 10]), percentOf: 'fee' })].filter(() => rnd() > 0.5);
      const e = explain({ client, invoices: [inv], received, claims, habits: [] });
      expect(sum(e.parts.map((p) => p.amount))).toBe(inv.total - received);
      expect(e.parts.every((p) => p.amount > 0)).toBe(true);
      expect(e.parts.every((p) => p.cause !== 'deduction' && (p.cause !== 'security_held' || claims.some((c) => c.kind === 'security_held')))).toBe(true);
    }
  });

  it('recovers the true split whenever the documents describe it', () => {
    for (let i = 0; i < 1500; i++) {
      const inv = invoice(10000 + Math.floor(rnd() * 80) * 5000);
      const rate = pick([1, 2, 10]);
      const tds = Math.round((inv.fee * rate) / 10000) * 100;
      const hold = rnd() > 0.5;
      const cut = rnd() > 0.5 ? rupees(500 + Math.floor(rnd() * 20) * 250) : 0;
      const gap = tds + (hold ? inv.gst : 0) + cut;
      const claims = [claim({ kind: 'tds', amount: tds, percent: rate }), ...(hold ? [claim({ kind: 'gst_hold' })] : []), ...(cut ? [claim({ kind: 'deduction', amount: cut, reason: 'late' })] : [])];
      const e = explain({ client, invoices: [inv], received: inv.total - gap, claims, habits: [] });
      expect(e.confidence).toBe('confirmed');
      expect(totalOf(e.parts, 'tax_credit')).toBe(tds);
      expect(totalOf(e.parts, 'yours')).toBe(hold ? inv.gst : 0);
      expect(totalOf(e.parts, 'your_call')).toBe(cut);
    }
  });
});
