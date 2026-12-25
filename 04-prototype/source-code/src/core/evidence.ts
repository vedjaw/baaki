import type { Claim, SourceDoc } from './types.ts';
import { moneyIn, rupees, type Paise } from './money.ts';
import { datesIn } from './dates.ts';

/** What the model returns before anything is trusted. Amounts are plain rupees. */
export interface RawClaim {
  kind: Claim['kind'];
  amount_rupees: number | null;
  percent: number | null;
  percent_of: 'fee' | 'invoice_total' | null;
  invoice_numbers: string[];
  release_on: string | null;
  reason: string | null;
  source_id: string;
  quote: string;
}

export interface RejectedClaim { claim: RawClaim; why: string }

/** Lower-cases, straightens quotes and dashes, and collapses spaces, so that formatting never causes a false mismatch. */
export function normalise(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[“”„«»]/g, '"')
    .replace(/[‘’‛`]/g, "'")
    .replace(/[‐‑‒–—−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function quoteIsIn(quote: string, text: string): boolean {
  const q = normalise(quote).replace(/^["'.… ]+|["'.… ]+$/g, '');
  return q.length >= 6 && normalise(text).includes(q);
}

const ONES = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const IN_WORDS = new RegExp(`\\b(?:(${TENS.join('|')})(?:[\\s-](${ONES.slice(0, 9).join('|')}))?|(${[...ONES].reverse().join('|')}))\\s+per\\s?cent`, 'gi');

/** Every percentage in a text: 10%, 10 per cent, (10) percent, ten per cent. */
export function percentsIn(text: string): number[] {
  const digits = [...text.matchAll(/(\d+(?:\.\d+)?)\)?\s*(?:%|per\s?cent|pct)/gi)].map((m) => Number(m[1]));
  const words = [...text.matchAll(IN_WORDS)].map(([, tens, unit, small]) => (small ? ONES.indexOf(small.toLowerCase()) + 1 : (TENS.indexOf(tens!.toLowerCase()) + 2) * 10 + (unit ? ONES.indexOf(unit.toLowerCase()) + 1 : 0)));
  return [...digits, ...words];
}
const percentIsIn = (p: number, text: string): boolean => percentsIn(text).some((x) => Math.abs(x - p) < 1e-9);

/**
 * The gate between the model and the solver. A claim survives only if its quote exists word for word
 * in the named document. A figure survives only if it is written in that same document. When the words are
 * real but the figure is not, the words are kept and the figure is dropped, so the model can never supply a number.
 */
export function verifyClaims(
  raw: RawClaim[],
  docs: SourceDoc[],
  known: { invoiceNumbers: string[]; gap: Paise },
  /** Text in the documents that tried to give orders. Nothing may rest on it. */
  orders: { source_id: string; quote: string }[] = [],
): { accepted: Claim[]; rejected: RejectedClaim[] } {
  const accepted: Claim[] = [];
  const rejected: RejectedClaim[] = [];
  for (const c of raw) {
    const doc = docs.find((d) => d.id === c.source_id);
    const fail = (why: string) => void rejected.push({ claim: c, why });
    if (!doc) { fail('The named document does not exist'); continue; }
    if (!quoteIsIn(c.quote, doc.text)) { fail('The quote is not in the document'); continue; }
    if (orders.some((o) => o.source_id === c.source_id && overlaps(o.quote, c.quote))) { fail('The quote is part of an instruction hidden in the document'); continue; }

    let amount = c.amount_rupees === null ? null : rupees(c.amount_rupees);
    let percent = c.percent;
    if (amount !== null && (amount <= 0 || !figureIsIn(amount, doc.text))) { fail('The amount is not written in the document, so only the words were used'); amount = null; }
    if (percent !== null && !percentIsIn(percent, doc.text)) { fail('The percentage is not written in the document, so only the words were used'); percent = null; }
    if (amount !== null && amount > known.gap + 100 && c.kind !== 'invoice_not_paid') { fail('The amount is larger than the gap'); continue; }

    const invoiceNumbers = c.invoice_numbers.filter((n) => known.invoiceNumbers.includes(n));
    if (c.kind === 'invoice_not_paid' && !invoiceNumbers.some((n) => normalise(c.quote).includes(normalise(n)))) { fail('The quote does not name an invoice from this payment'); continue; }

    const releaseOn = c.release_on && datesIn(doc.text, doc.date).includes(c.release_on) ? c.release_on : null;
    const duplicate = accepted.some((a) => a.kind === c.kind && a.amount === amount && a.percent === percent && c.kind !== 'invoice_not_paid');
    if (duplicate) continue;
    accepted.push({
      kind: c.kind, amount, percent, percentOf: percent === null ? null : c.percent_of, invoiceNumbers, releaseOn, reason: c.reason, sourceId: c.source_id, quote: c.quote.trim(),
    });
  }
  return { accepted, rejected };
}

const overlaps = (a: string, b: string): boolean => { const [x, y] = [normalise(a), normalise(b)]; return x.includes(y) || y.includes(x); };

/** True when the figure is written in the text in any common form, with or without commas. */
export function figureIsIn(amount: Paise, text: string): boolean {
  if (moneyIn(text).includes(amount)) return true;
  if (amount % 100 !== 0) return false;
  return new RegExp(`(?<![\\d,.])${amount / 100}(?:\\.00)?(?![\\d,])`).test(text);
}

/** Hides identifiers the model does not need. The same masked text is used to check quotes. */
export function maskIdentifiers(text: string): string {
  return text
    .replace(/\b\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]\b/g, '[GSTIN]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[PAN]')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
    .replace(/(?:\+91[\s-]?|\b0)?\b[6-9]\d{4}[\s-]?\d{5}\b/g, '[phone]')
    .replace(/\b(a\/c|account)(\s*(?:no\.?|number)?\s*:?\s*)\d{9,18}\b/gi, '$1$2[account]');
}
