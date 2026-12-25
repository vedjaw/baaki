import { describe, expect, it } from 'vitest';
import { addUp, placeOf, standing } from '../../source-code/src/core/standing.ts';
import type { GapPart, ShortCase } from '../../source-code/src/core/types.ts';
import { sum } from '../../source-code/src/core/money.ts';

const part = (answer: GapPart['answer'], rupees: number): GapPart => ({ id: answer, cause: 'tds', answer, amount: rupees * 100, title: '', why: '', basis: 'document' });
const c = (x: Partial<ShortCase>): ShortCase => ({ invoiceNumbers: ['A'], gap: 56_000_00, recovered: 0, outcome: null, parts: [part('tax_credit', 20_000), part('yours', 36_000)], ...x }) as ShortCase;
const outcome = (kind: 'recovered' | 'closed_by_merchant') => ({ kind, recovered: 0, closedAt: '2026-12-18T10:30:00+05:30' });

describe('where the missing money stands', () => {
  it('follows the reasons while a case is open', () => {
    expect(standing(c({}))).toMatchObject({ tax_credit: 20_000_00, yours: 36_000_00, back: 0 });
  });
  it('says nothing is owed once the money is back', () => {
    const paid = c({ gap: 20_000_00, recovered: 36_000_00, outcome: outcome('recovered') });
    expect(standing(paid)).toEqual({ tax_credit: 20_000_00, yours: 0, your_call: 0, unclear: 0, accepted: 0, back: 36_000_00 });
    expect(placeOf(paid, paid.parts[1]!)).toBe('back');
    expect(placeOf(paid, paid.parts[0]!)).toBe('tax_credit');
  });
  it('calls money let go when the merchant closes the case', () => {
    expect(standing(c({ outcome: outcome('closed_by_merchant') }))).toMatchObject({ yours: 0, accepted: 36_000_00, tax_credit: 20_000_00 });
  });
  it('counts a late, partial payment once', () => {
    expect(standing(c({ gap: 26_000_00, recovered: 30_000_00, outcome: outcome('recovered') }))).toMatchObject({ back: 30_000_00, accepted: 6_000_00, tax_credit: 20_000_00 });
  });
  it('does not call rounding a loss, and copes with overpayment', () => {
    expect(standing(c({ gap: 20_000_50, recovered: 35_999_50, outcome: outcome('recovered') })).accepted).toBe(0);
    expect(standing(c({ gap: -500_00, recovered: 56_500_00, parts: [], outcome: outcome('recovered') }))).toMatchObject({ tax_credit: 0, accepted: 0 });
  });
  it('shows an unread gap as unclear, so the total is right from the first second', () => {
    expect(standing(c({ parts: [], state: 'reading' })).unclear).toBe(56_000_00);
  });
  it('adds up across cases', () => {
    const t = addUp([standing(c({})), standing(c({ gap: 20_000_00, recovered: 36_000_00, outcome: outcome('recovered') }))]);
    expect(sum(Object.values(t))).toBe(112_000_00);
  });
});
