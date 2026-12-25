import type { GapPart } from './types.ts';
import { inr, sum, type Paise } from './money.ts';
import { shortDay, type Day } from './dates.ts';
import { lowerFirst } from './explain.ts';
import { payable } from './planner.ts';

/** How the money was matched to a reason. `only` means there was one thing it could be for. */
export type How = 'only' | 'said' | 'exact' | 'oldest';

export interface CountInput {
  parts: GapPart[];
  amount: Paise;
  today: Day;
  /** The day from which each amount may be asked for. Null when nobody has named a day. */
  from: (p: GapPart) => Day | null;
  /** Reasons the client named for this payment. */
  said?: string[];
  /** Rounding that still counts as an exact match. */
  slack?: Paise;
}

export interface Counted {
  parts: GapPart[];
  how: How;
  to: { title: string; amount: Paise }[];
  /** Tax the client kept back on missed invoices that are now paid. */
  tax: Paise;
  /** Money beyond everything that was open. */
  over: Paise;
}

const NEVER = '9999-12-31';
const MOST = 12;

/**
 * Decides what a later payment was for. The rule has three steps, in this order:
 * 1. Follow what the client said.
 * 2. Otherwise look for reasons that add up to exactly this amount.
 * 3. Otherwise pay off what has been due the longest. Money that is due later comes last.
 */
export function countPayment({ parts, amount, today, from, said = [], slack = 0 }: CountInput): Counted {
  const day = (p: GapPart): Day => from(p) ?? NEVER;
  const rank = (p: GapPart): number => (p.advance ? 3 : p.answer === 'yours' || p.contested ? (day(p) <= today ? 0 : 2) : 1);
  const open = parts.filter((p) => p.answer !== 'tax_credit' && p.answer !== 'accepted')
    .sort((a, b) => rank(a) - rank(b) || (day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : 0));

  const used = new Map<string, Paise>();
  let left = amount;
  const still = (p: GapPart, value: (p: GapPart) => Paise): Paise => value(p) - (used.get(p.id) ?? 0);
  const pay = (ps: GapPart[], value: (p: GapPart) => Paise) => {
    for (const p of ps) {
      const x = Math.min(left, still(p, value));
      if (x > 0) { used.set(p.id, (used.get(p.id) ?? 0) + x); left -= x; }
    }
  };

  let how: How | null = open.length === 1 ? 'only' : null;
  const named = open.filter((p) => said.includes(p.id));
  if (named.length && !how) { how = 'said'; pay(named, payable); }

  if (left > 0) {
    const rest = open.filter((p) => still(p, payable) > 0);
    // A client may pay a missed invoice after tax, or in full.
    const [hit, value] = [payable, gross].map((v) => [exactSet(rest, left, (p) => still(p, v), rank, slack), v] as const).find(([h]) => h) ?? [null, payable];
    if (hit) { how ??= 'exact'; for (const p of hit) used.set(p.id, value(p)); left = 0; }
    else { how ??= 'oldest'; pay(rest, payable); }
  }
  // More than was asked for: the client did not cut the expected tax, or paid money that had been let go.
  pay(open, gross);
  const letGo = parts.filter((p) => p.answer === 'accepted');
  pay(letGo, gross);

  let tax = 0;
  const after = parts.flatMap((p): GapPart[] => {
    const paid = used.get(p.id) ?? 0;
    if (!paid) return [p];
    const remaining = p.amount - paid;
    if (paid >= payable(p)) { tax += Math.max(0, remaining); return []; }
    return [restOf(p, paid)];
  });
  const to = [...open, ...letGo].filter((p) => used.get(p.id)).map((p) => ({ title: p.title, amount: Math.min(used.get(p.id)!, amount) }));
  return { parts: after, how: how ?? 'oldest', to, tax, over: left };
}

const gross = (p: GapPart): Paise => p.amount;

/** Reasons that add up to the amount. What is due now is preferred, then the fewest reasons. */
function exactSet(open: GapPart[], amount: Paise, value: (p: GapPart) => Paise, rank: (p: GapPart) => number, slack: Paise): GapPart[] | null {
  const xs = open.slice(0, MOST);
  let best: { set: GapPart[]; key: number[] } | null = null;
  for (let mask = 1; mask < 1 << xs.length; mask++) {
    const set = xs.filter((_, i) => mask & (1 << i));
    const off = Math.abs(sum(set.map(value)) - amount);
    if (off > slack) continue;
    const key = [Math.max(...set.map(rank)), off, set.length, xs.indexOf(set[0]!)];
    if (!best || lower(key, best.key)) best = { set, key };
  }
  return best?.set ?? null;
}
const lower = (a: number[], b: number[]): boolean => { const i = a.findIndex((x, k) => x !== b[k]); return i >= 0 && a[i]! < b[i]!; };

/** What is left of one reason after part of it was paid. The words say "rest of" only once, however many payments come in. */
function restOf(p: GapPart, paid: Paise): GapPart {
  const arrived = (p.arrived ?? 0) + paid;
  const title = p.arrived ? p.title : `Rest of ${p.cause === 'invoice_missed' && p.invoiceNumbers ? `invoice ${p.invoiceNumbers.join(', ')}` : lowerFirst(p.title)}`;
  return { ...p, amount: p.amount - paid, arrived, title, why: `${inr(arrived)} of this has arrived.${p.dueOn ? ` The rest is due on ${shortDay(p.dueOn)}.` : ''}` };
}
