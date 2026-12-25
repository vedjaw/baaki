import type { Decision } from './arms.ts';
import type { EvalCase, Group } from './build.ts';
import type { Answer, Confidence } from '../../source-code/src/core/types.ts';

/** One case under one approach. Money is in paise. */
export interface Row {
  id: string; group: Group; arm: string;
  /** All four answers are right to the rupee. */
  split: boolean;
  /** Every reason is right too. */
  reasons: boolean;
  /** The next step and the amount asked for are right. */
  step: boolean;
  /** Harm 1. The client would be asked for money that is not due. */
  wrongAsk: number;
  /** Harm 2. Money that is not tax would be written off as tax. */
  writtenOff: number;
  /** Nobody could know the answer, so the right move is to ask. */
  shouldAsk: boolean;
  /** Some of the money was marked unclear. */
  asked: boolean;
  /** The amounts do not add up to the gap. */
  offTotal: boolean;
  flagged: boolean;
  confidence: Confidence | null;
}

const total = (parts: { answer: Answer; amount: number }[], a: Answer) => parts.reduce((s, p) => s + (p.answer === a ? p.amount : 0), 0);
const ANSWERS: Answer[] = ['tax_credit', 'yours', 'your_call', 'unclear'];

export function score(c: EvalCase, d: Decision, arm: string): Row {
  const slack = 100 * c.seed.invoices.length;
  const near = (a: number, b: number) => Math.abs(a - b) <= slack;
  const t = c.truth;
  const gap = t.parts.reduce((s, p) => s + p.amount, 0);
  const causes = (xs: { cause: string; amount: number }[]) => { const m = new Map<string, number>(); for (const x of xs) m.set(x.cause, (m.get(x.cause) ?? 0) + x.amount); return m; };
  const [want, got] = [causes(t.parts), causes(d.parts)];
  const over = (a: number, b: number) => (a > b + slack ? a - b : 0);
  return {
    id: c.id, group: c.group, arm,
    split: ANSWERS.every((a) => near(total(t.parts, a), total(d.parts, a))),
    reasons: want.size === got.size && [...want].every(([k, v]) => near(v, got.get(k) ?? -1e9)),
    step: (d.step === t.step && near(d.ask, t.ask)) || (t.waitIsFine && d.step === 'wait'),
    wrongAsk: d.step === 'ask_for_money' ? over(d.ask, t.ask) : 0,
    writtenOff: over(total(d.parts, 'tax_credit'), total(t.parts, 'tax_credit')),
    shouldAsk: total(t.parts, 'unclear') > 0,
    asked: total(d.parts, 'unclear') > slack,
    offTotal: !near(d.parts.reduce((s, p) => s + p.amount, 0), gap),
    flagged: d.flagged, confidence: d.confidence,
  };
}

/** Wilson 95% interval for a share. Honest for small samples and for zero mistakes. */
export function wilson(k: number, n: number): [number, number] {
  if (n === 0) return [0, 1];
  const z = 1.959964; const p = k / n; const d = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}

/** Difference between two approaches on the same cases, with a 95% interval from resampling the cases. */
export function pairedDifference(a: boolean[], b: boolean[], rounds = 10_000): { diff: number; low: number; high: number } {
  let s = 20261222;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const d = a.map((x, i) => Number(x) - Number(b[i]));
  const n = d.length;
  const means = Array.from({ length: rounds }, () => { let t = 0; for (let i = 0; i < n; i++) t += d[Math.floor(rnd() * n)]!; return t / n; }).sort((x, y) => x - y);
  return { diff: d.reduce((x, y) => x + y, 0) / n, low: means[Math.floor(rounds * 0.025)]!, high: means[Math.floor(rounds * 0.975)]! };
}

export const quantile = (xs: number[], q: number): number => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.ceil(q * xs.length) - 1)] ?? 0;
