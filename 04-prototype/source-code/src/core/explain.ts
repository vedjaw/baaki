import type { Answer, Cause, Claim, Confidence, Evidence, Explanation, GapPart, Reason } from './types.ts';
import { inr, sum, type Paise } from './money.ts';
import { listSplits, rankSplits, type Split, type SolverInput } from './solver.ts';

/** Turns the possible splits into one explanation, or says that it cannot. */
export function explain(input: SolverInput): Explanation {
  const gap = sum(input.invoices.map((i) => i.total)) - input.received;
  const splits = rankSplits(listSplits(input));
  // Numbers can fit by chance. A guess that contradicts a verified statement is never offered as an explanation.
  const exact = splits.filter((s) => s.leftover === 0 && !(s.guesses > 0 && s.against > 0));
  const best = exact[0];
  const notes: string[] = [];

  // A verified sentence beats a lucky number, even when the sentence gives no figure. A 10% gap can be tax or a 10% penalty.
  const overlooked = !!best && best.parts.some((p) => p.basis !== 'document') && reasonsWithoutFigure(input.claims, best.parts).length > 0;
  if (best && !overlooked) {
    const rival = exact.find((s) => s !== best && sameStrength(s, best) && !sameAnswers(s, best));
    if (rival) {
      notes.push(`Two explanations fit equally well: ${story(best)}, or ${story(rival)}.`);
      const quotes = againstEachOther(best, rival);
      const part = unexplained(gap, 'Two different reasons add up to the same amount. The client can tell you which.');
      return { parts: [quotes ? { ...part, title: 'Two documents disagree', evidence: quotes } : part], confidence: 'unclear', notes };
    }
    if (best.against > 0) notes.push('A document mentions a deduction that does not fit this payment. Please check it.');
    if (best.parts.some((p) => p.unusual)) notes.push('This tax does not match a standard rate. Check it against your tax credit statement.');
    notes.push(...pastCorrections(best.parts, input));
    return { parts: order(best.parts), confidence: confidenceOf(best), notes };
  }

  // Nothing adds up. Keep only what a document or past behaviour supports, and be open about the rest.
  const partial = splits
    .filter((s) => s.guesses === 0 && s.leftover > 0)
    .sort((a, b) => a.against - b.against || a.leftover - b.leftover)[0];
  const known = partial?.parts ?? [];
  const rest = gap - sum(known.map((p) => p.amount));

  const named = namedWithoutFigure(input.claims, known);
  if (named) {
    notes.push('The document gives the reason but not the amount. This is what is left after everything else.');
    return { parts: order([...known, restAs(named, rest)]), confidence: 'likely', notes };
  }
  return {
    parts: order([...known, unexplained(rest, known.length ? 'No document explains this part.' : 'No document or tax rate explains this amount.')]),
    confidence: 'unclear',
    notes,
  };
}

function confidenceOf(s: Split): Confidence {
  return s.guesses === 0 && s.against === 0 && !s.parts.some((p) => p.unusual) ? 'confirmed' : 'likely';
}

const sameStrength = (a: Split, b: Split): boolean => a.against === b.against && a.guesses === b.guesses && a.uses === b.uses;

const sameAnswers = (a: Split, b: Split): boolean => {
  const key = (s: Split) => (['tax_credit', 'yours', 'your_call'] as const).map((k) => totalOf(s.parts, k)).join('|');
  return key(a) === key(b);
};

/** The quotes behind two rival explanations, when each comes from a different document. */
function againstEachOther(a: Split, b: Split): Evidence[] | null {
  const of = (s: Split) => s.parts.flatMap((p) => p.evidence ?? []);
  const only = (xs: Evidence[], ys: Evidence[]) => xs.filter((x) => !ys.some((y) => y.sourceId === x.sourceId && y.quote === x.quote));
  const [x, y] = [only(of(a), of(b)), only(of(b), of(a))];
  return x.length && y.length && x.some((p) => y.some((q) => q.sourceId !== p.sourceId)) ? [...x, ...y] : null;
}

const story = (s: Split): string => s.parts.map((p) => `${inr(p.amount)} ${lowerFirst(p.title)}`).join(' plus ');

/** Deductions and security that a document describes without giving an amount, and that no part uses yet. */
const reasonsWithoutFigure = (claims: Claim[], known: GapPart[]): Claim[] =>
  claims.filter((c) => (c.kind === 'deduction' || c.kind === 'security_held') && c.amount === null && c.percent === null && !known.some((p) => p.evidence?.some((e) => e.quote === c.quote)));

/** The one reason that is left, if there is only one kind. */
function namedWithoutFigure(claims: Claim[], known: GapPart[]): Claim | null {
  const open = reasonsWithoutFigure(claims, known);
  const kinds = new Set(open.map((c) => c.kind));
  return kinds.size === 1 ? open[0]! : null;
}

function restAs(c: Claim, amount: Paise): GapPart {
  const evidence = [{ sourceId: c.sourceId, quote: c.quote }];
  if (c.kind === 'security_held')
    return { id: 'security_rest', cause: 'security_held', answer: 'yours', amount, title: 'Held as security', why: 'Still yours. The documents do not state the amount.', basis: 'document', evidence, ...(c.releaseOn ? { dueOn: c.releaseOn } : {}) };
  return {
    id: 'deduction_rest', cause: 'deduction', answer: 'your_call', amount, title: c.reason ? upperFirst(c.reason) : 'Deduction by the client',
    why: 'The client cut this on purpose. Only you can say whether it is fair.', basis: 'document', evidence, ...(c.reason ? { reason: c.reason } : {}),
  };
}

/** If the merchant has corrected this same guess before, say so instead of repeating it quietly. */
function pastCorrections(parts: GapPart[], input: SolverInput): string[] {
  return input.habits
    .filter((h) => h.kind === 'reason_correction' && h.from && parts.some((p) => p.cause === h.from && p.basis === 'arithmetic'))
    .map((h) => `You corrected this reason for ${input.client.short} before, from “${CAUSE_WORDS[h.from!]}” to “${CAUSE_WORDS[h.to ?? 'unexplained']}”.`);
}

function unexplained(amount: Paise, why: string): GapPart {
  return { id: 'unexplained', cause: 'unexplained', answer: 'unclear', amount, title: 'No reason found', why, basis: 'none' };
}

const RANK: Record<Answer, number> = { tax_credit: 0, yours: 1, your_call: 2, unclear: 3, accepted: 4 };
export const order = (parts: GapPart[]): GapPart[] => [...parts].sort((a, b) => RANK[a.answer] - RANK[b.answer]);

export const totalOf = (parts: GapPart[], answer: Answer): Paise => sum(parts.filter((p) => p.answer === answer).map((p) => p.amount));

/** True when two documents give different reasons for the same money. */
export const documentsDisagree = (parts: GapPart[]): boolean => parts.some((p) => p.cause === 'unexplained' && !!p.evidence?.length);

/** Money that is neither tax nor already let go. Closing a case now would give all of it up. */
export const atStake = (parts: GapPart[]): Paise => sum(parts.filter((p) => p.answer !== 'tax_credit' && p.answer !== 'accepted').map((p) => p.amount));

/** Money that a message may ask for. A deduction counts only after the merchant has chosen to contest it. */
export const canAskFor = (p: GapPart): boolean => p.answer === 'yours' || (p.answer === 'your_call' && !!p.contested && !p.advance);

/** What the merchant still has to decide. If everything was decided once, all of it can be decided again. */
export function toDecide(parts: GapPart[]): GapPart[] {
  const cuts = parts.filter((p) => p.answer === 'your_call');
  const open = cuts.filter((p) => !p.contested);
  return open.length ? open : cuts;
}

export const reasonOf = (p: GapPart): Reason => (p.advance ? 'advance' : p.cause);
export const CAUSE_WORDS: Record<Reason, string> = {
  tds: 'TDS', tds_on_gst: 'TDS cut on GST', gst_tds: 'GST-TDS', gst_hold: 'GST held back', security_held: 'security held', deduction: 'client deduction', invoice_missed: 'missed invoice', advance: 'advance already paid', unexplained: 'no reason found',
};

/** "TDS at 10%" stays as it is. "Late delivery" becomes "late delivery". */
export const lowerFirst = (s: string): string => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
export const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1).replace(/\.$/, '');
