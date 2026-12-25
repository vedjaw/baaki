import type { Answer, GapPart, ShortCase } from './types.ts';
import { sum, type Paise } from './money.ts';
import { totalOf } from './explain.ts';

/** Where a missing rupee can be now. `back` means it has arrived since. */
export type Place = Answer | 'back';
export type Standing = Record<Place, Paise>;

/**
 * Splits the original gap by where the money is today. It always adds up to the original gap.
 * A closed case is owed nothing: what is neither tax nor back was let go.
 */
export function standing(c: ShortCase): Standing {
  const s: Standing = { tax_credit: 0, yours: 0, your_call: 0, unclear: 0, accepted: 0, back: c.recovered };
  const open = Math.max(0, c.gap);
  if (c.outcome) {
    const tax = Math.min(open, totalOf(c.parts, 'tax_credit'));
    s.tax_credit = open - tax <= 100 * c.invoiceNumbers.length ? open : tax; // Rounding to whole rupees is not money let go.
    s.accepted = open - s.tax_credit;
  } else if (c.parts.length === 0) s.unclear = open;
  else for (const p of c.parts) s[p.answer] += p.amount;
  return s;
}

/** Where the money behind one reason ended up. */
export const placeOf = (c: ShortCase, p: GapPart): Place =>
  !c.outcome || p.answer === 'tax_credit' ? p.answer : c.outcome.kind === 'recovered' ? 'back' : 'accepted';

export const addUp = (all: Standing[]): Standing => {
  const t: Standing = { tax_credit: 0, yours: 0, your_call: 0, unclear: 0, accepted: 0, back: 0 };
  for (const k of Object.keys(t) as Place[]) t[k] = sum(all.map((s) => s[k]));
  return t;
};
