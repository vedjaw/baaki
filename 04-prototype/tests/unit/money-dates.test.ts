import { describe, expect, it } from 'vitest';
import { inr, moneyIn, percentOf, rupees, assertPaise } from '../../source-code/src/core/money.ts';
import { datesIn, daysBetween, longDay, nextOpening, nextReturn, visibleIn2bOn } from '../../source-code/src/core/dates.ts';

describe('money', () => {
  it('groups digits the Indian way', () => {
    expect([0, 999, 1000, 100000, 236000, 12345678].map((n) => inr(rupees(n)))).toEqual(['₹0', '₹999', '₹1,000', '₹1,00,000', '₹2,36,000', '₹1,23,45,678']);
    expect(inr(12345)).toBe('₹123.45');
    expect(inr(-500000)).toBe('−₹5,000');
  });
  it('refuses fractions of a paisa', () => expect(() => assertPaise(10.5)).toThrow());
  it('rounds tax to the nearest rupee', () => expect(percentOf(rupees(12345), 2)).toBe(rupees(247)));
  it('reads amounts in common Indian formats', () => {
    expect(moneyIn('₹36,000 · Rs. 36000 · INR 36,000.00 · 36,000/- · 36k · 1.5 lakh').map((p) => p / 100)).toEqual([36000, 36000, 36000, 36000, 36000, 150000]);
  });
  it('does not mistake invoice numbers, years or durations for money', () => expect(moneyIn('Invoice KS/26-27/0142 of 2026, due in 45 days')).toEqual([]));
  it('reads back every amount it writes', () => {
    for (let i = 0; i < 500; i++) { const p = rupees(1000 + ((i * 7919) % 9_000_000)); expect(moneyIn(inr(p))).toEqual([p]); }
  });
});

describe('dates', () => {
  it('knows when a filing becomes visible to the client', () => {
    expect(visibleIn2bOn('2026-12-10')).toBe('2026-12-14');
    expect(visibleIn2bOn('2026-12-11')).toBe('2026-12-14');
    expect(visibleIn2bOn('2026-12-12')).toBe('2027-01-14');
  });
  it('knows which return can carry a corrected GSTIN', () => {
    expect(nextReturn('2026-12-16')).toEqual({ period: 'December 2026', dueOn: '2027-01-11', visibleOn: '2027-01-14' });
    expect(nextReturn('2027-01-05')).toEqual({ period: 'December 2026', dueOn: '2027-01-11', visibleOn: '2027-01-14' });
    expect(nextReturn('2027-01-11')).toEqual({ period: 'January 2027', dueOn: '2027-02-11', visibleOn: '2027-02-14' });
  });
  it('moves messages to working hours and skips Sunday', () => {
    expect(nextOpening('2026-12-16T10:30:00+05:30')).toBe('2026-12-16T10:30:00+05:30');
    expect(nextOpening('2026-12-16T21:00:00+05:30')).toBe('2026-12-17T09:00:00+05:30');
    expect(nextOpening('2026-12-19T19:30:00+05:30')).toBe('2026-12-21T09:00:00+05:30');
    expect(nextOpening('2026-12-16T06:00:00+05:30')).toBe('2026-12-16T09:00:00+05:30');
  });
  it('finds dates in several forms', () => {
    expect(datesIn('filed 10 Dec 2026, visible 14th December, due 04/01/2027', '2026-12-16').sort()).toEqual(['2026-12-10', '2026-12-14', '2027-01-04']);
    expect(datesIn('by Dec 18', '2026-12-16')).toEqual(['2026-12-18']);
    expect(datesIn('pay on 5 January', '2026-12-16')).toEqual(['2027-01-05']);
  });
  it('counts and prints days', () => { expect(daysBetween('2026-12-11', '2026-12-18')).toBe(7); expect(longDay('2027-01-04')).toBe('4 Jan 2027'); });
});
