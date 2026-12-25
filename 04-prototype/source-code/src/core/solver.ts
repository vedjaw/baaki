import type { Claim, Client, Evidence, GapPart, Habit, Invoice } from './types.ts';
import { inr, percentOf, sum, type Paise } from './money.ts';
import { GST_TDS_PERCENT, TDS_RATES, deductsGstTds } from './tax.ts';
import { longDay } from './dates.ts';
import { upperFirst } from './explain.ts';

export interface SolverInput {
  client: Pick<Client, 'kind' | 'short'>;
  invoices: Invoice[];
  received: Paise;
  claims: Claim[];
  habits: Habit[];
}

/** One way to split the gap. `leftover` is what it cannot explain. */
export interface Split {
  parts: GapPart[];
  leftover: Paise;
  /** Verified statements with figures that this split goes against. */
  against: number;
  /** Verified statements this split uses. */
  uses: number;
  /** Parts that rest on arithmetic alone. */
  guesses: number;
}

const ONE_RUPEE = 100;

/**
 * Lists every split of the gap that standard deductions and verified statements allow.
 * Pure arithmetic. No model is involved, and nothing is invented to make the numbers fit.
 */
export function listSplits(input: SolverInput): Split[] {
  const { client, invoices, received, claims, habits } = input;
  const gap = sum(invoices.map((i) => i.total)) - received;
  const splits: Split[] = [];

  for (const missed of missedSets(invoices, claims)) {
    const paid = invoices.filter((i) => !missed.includes(i));
    if (paid.length === 0) continue;
    const gst = sum(paid.map((i) => i.gst));
    const tolerance = ONE_RUPEE * paid.length;
    const missedParts = missed.map((i) => missedPart(i, claims));

    for (const tds of tdsOptions(paid, claims, habits))
      for (const gstTds of deductsGstTds(client) ? [[], [gstTdsPart(paid, claims)]] : [[]])
        for (const hold of holdOptions(paid, gst, claims, client.short))
          for (const named of subsets(sameThing(claims.filter((c) => c.kind === 'security_held' || c.kind === 'deduction'), paid))) {
            const namedParts = named.map((g, k) => namedPart(g, claims, paid, k));
            if (namedParts.some((p) => p === null)) continue;
            const rate = (tds[0]?.rate ?? 0) + (gstTds[0]?.rate ?? 0);
            const parts = [...tds, ...gstTds, ...hold, ...(namedParts as GapPart[]), ...missedParts.map((p, k) => withTax(p, missed[k]!, rate))];
            const leftover = gap - sum(parts.map((p) => p.amount));
            if (leftover < -tolerance) continue;
            const exact = Math.abs(leftover) <= tolerance && parts.length > 0;
            if (exact && leftover !== 0) absorbRounding(parts, leftover);
            splits.push({
              parts,
              leftover: exact ? 0 : leftover,
              against: claims.filter((c) => goesAgainst(c, parts)).length,
              uses: claims.filter((c) => isUsed(c, parts)).length,
              guesses: parts.filter((p) => p.basis === 'arithmetic').length,
            });
          }
  }
  return splits;
}

/** Best first. Documents beat arithmetic, then past behaviour, then the simpler story. */
export function rankSplits(splits: Split[]): Split[] {
  return [...splits].sort(
    (a, b) =>
      Number(a.leftover !== 0) - Number(b.leftover !== 0) ||
      a.against - b.against ||
      a.guesses - b.guesses ||
      b.uses - a.uses ||
      a.parts.length - b.parts.length,
  );
}

// ---------- Building blocks ----------

function tdsOptions(paid: Invoice[], claims: Claim[], habits: Habit[]): GapPart[][] {
  const options: GapPart[][] = [[]];
  const fee = sum(paid.map((i) => i.fee));
  const said = claims.filter((c) => c.kind === 'tds');
  const onFee = (c: Claim, percent: number) => sum(scopeOf(c, paid).map((i) => percentOf(i.fee, percent)));
  const onAll = (c: Claim, percent: number) => sum(scopeOf(c, paid).map((i) => percentOf(i.total, percent)));
  const saysFee = (c: Claim, percent: number) => (c.amount !== null ? near(c.amount, onFee(c, percent)) : c.percent === null || (c.percent === percent && c.percentOf !== 'invoice_total'));
  const saysAll = (c: Claim, percent: number) => (c.amount !== null ? near(c.amount, onAll(c, percent)) : c.percent === percent && c.percentOf === 'invoice_total');

  for (const r of TDS_RATES) {
    const right = sum(paid.map((i) => percentOf(i.fee, r.percent)));
    const onTotal = sum(paid.map((i) => percentOf(i.total, r.percent)));
    const proof = quotes(said.filter((c) => saysFee(c, r.percent)));
    const habit = habits.find((h) => h.kind === 'tds_rate' && h.rate === r.percent && !h.onTotal);
    const tax: GapPart = {
      id: 'tds', cause: 'tds', answer: 'tax_credit', amount: right, rate: r.percent,
      title: `${r.label} of the fee`,
      why: `${r.percent}% of ${inr(fee)}, usual for ${r.note}. The client pays it as tax in your name.`,
      basis: proof ? 'document' : habit ? 'history' : 'arithmetic',
      ...(proof ? { evidence: proof } : {}),
    };
    options.push([tax]);

    const wide = quotes(said.filter((c) => saysAll(c, r.percent)));
    const { evidence: _drop, ...bare } = tax;
    options.push([
      { ...bare, basis: wide ? 'document' : 'arithmetic', ...(wide ? { evidence: wide } : {}) },
      {
        id: 'tds_on_gst', cause: 'tds_on_gst', answer: 'yours', amount: onTotal - right, rate: r.percent,
        title: 'TDS also cut on the GST',
        why: `Tax should be cut on the fee only when GST is shown separately. The client used ${inr(sum(paid.map((i) => i.total)))} instead of ${inr(fee)}.`,
        basis: wide ? 'document' : 'arithmetic',
        ...(wide ? { evidence: wide } : {}),
      },
    ]);
  }

  // A stated figure at an unusual rate is kept, but never closed without the merchant.
  for (const c of said) {
    if (TDS_RATES.some((r) => saysFee(c, r.percent) || saysAll(c, r.percent))) continue;
    const amount = c.amount ?? onFee(c, c.percent!);
    options.push([{
      id: 'tds', cause: 'tds', answer: 'tax_credit', amount, unusual: true,
      title: 'Tax deducted at an unusual rate', why: 'The client states this tax, but it matches no standard rate.', basis: 'document', evidence: quotes([c])!,
    }]);
  }
  return options;
}

function gstTdsPart(paid: Invoice[], claims: Claim[]): GapPart {
  const proof = quotes(claims.filter((c) => c.kind === 'gst_tds'));
  return {
    id: 'gst_tds', cause: 'gst_tds', answer: 'tax_credit', rate: GST_TDS_PERCENT,
    amount: sum(paid.map((i) => percentOf(i.fee, GST_TDS_PERCENT))),
    title: 'GST-TDS at 2% of the fee',
    why: 'Government bodies deduct this. It appears in your GST cash ledger, not in your income-tax credit.',
    basis: proof ? 'document' : 'arithmetic',
    ...(proof ? { evidence: proof } : {}),
  };
}

/** Usually the whole GST is held. A smaller amount counts only when a document states it. */
function holdOptions(paid: Invoice[], gst: Paise, claims: Claim[], client: string): GapPart[][] {
  if (gst === 0) return [[]];
  const said = claims.filter((c) => c.kind === 'gst_hold');
  const part = (amount: Paise, support: Claim[]): GapPart => {
    const proof = quotes(support);
    return {
      id: 'gst_hold', cause: 'gst_hold', answer: 'yours', amount,
      title: paid.length > 1 ? 'GST held back on these invoices' : amount === gst ? 'GST held back' : 'Part of the GST held back',
      why: `${amount === gst ? 'Equal to the full GST on the invoice.' : 'The client named this amount.'} ${proof ? `${client} releases it once your filing shows in their GST statement.` : 'No document confirms it yet.'}`,
      basis: proof ? 'document' : 'arithmetic',
      ...(proof ? { evidence: proof } : {}),
    };
  };
  const fits = (a: Paise) => said.filter((c) => c.amount === null || near(c.amount, a) || (a === gst && near(c.amount, sum(scopeOf(c, paid).map((i) => i.gst)))));
  const smaller = [...new Set(said.map((c) => c.amount).filter((a): a is Paise => a !== null && a < gst && !near(a, gst)))];
  return [[], [part(gst, fits(gst))], ...smaller.map((a) => [part(a, fits(a))])];
}

/** The money a statement about security or a deduction stands for. */
function amountOf(c: Claim, paid: Invoice[]): Paise | null {
  if (c.amount !== null) return c.amount;
  return c.percent === null ? null : percentOf(sum(scopeOf(c, paid).map((i) => (c.percentOf === 'invoice_total' ? i.total : i.fee))), c.percent);
}

/** The advice may give the amount and the order the percentage. Together they are one deduction, not two. */
function sameThing(claims: Claim[], paid: Invoice[]): Claim[][] {
  const groups: Claim[][] = [];
  for (const c of claims) {
    const amount = amountOf(c, paid);
    const match = amount === null ? undefined : groups.find(([g]) => g!.kind === c.kind && near(amountOf(g!, paid) ?? -1e9, amount));
    if (match) match.push(c);
    else groups.push([c]);
  }
  return groups;
}

function namedPart(group: Claim[], all: Claim[], paid: Invoice[], k: number): GapPart | null {
  const amount = group.find((c) => c.amount !== null)?.amount ?? amountOf(group[0]!, paid);
  if (amount === null || amount <= 0) return null;
  // A second document may mention the same thing without a figure. It is shown as support, and may give the date.
  const kind = group[0]!.kind;
  const about = [...group, ...all.filter((x) => !group.includes(x) && x.kind === kind && x.amount === null && x.percent === null)];
  const evidence = quotes(about)!;
  const first = <K extends 'percent' | 'releaseOn' | 'reason'>(key: K): Claim[K] => about.find((c) => c[key] !== null)?.[key] ?? (null as Claim[K]);
  const [percent, releaseOn, reason] = [first('percent'), first('releaseOn'), first('reason')];
  if (kind === 'security_held')
    return {
      id: `security_${k}`, cause: 'security_held', answer: 'yours', amount, basis: 'document', evidence,
      title: percent ? `${percent}% held as security` : 'Held as security',
      why: releaseOn ? `Still yours. The client agreed to pay it on ${longDay(releaseOn)}.` : 'Still yours. The documents do not give a release date.',
      ...(releaseOn ? { dueOn: releaseOn } : {}),
    };
  return {
    id: `deduction_${k}`, cause: 'deduction', answer: 'your_call', amount, basis: 'document', evidence,
    title: reason ? upperFirst(reason) : 'Deduction by the client',
    why: 'The client cut this on purpose. Only you can say whether it is fair.',
    ...(reason ? { reason } : {}),
  };
}

function missedPart(i: Invoice, claims: Claim[]): GapPart {
  const proof = quotes(claims.filter((c) => c.kind === 'invoice_not_paid' && c.invoiceNumbers.includes(i.number)));
  return {
    id: `missed_${i.number}`, cause: 'invoice_missed', answer: 'yours', amount: i.total, invoiceNumbers: [i.number],
    title: `Invoice ${i.number} was not in this payment`,
    why: 'The other invoices add up without it.',
    basis: proof ? 'document' : 'arithmetic',
    ...(proof ? { evidence: proof } : {}),
  };
}

/** A client that cuts tax on its other invoices will cut it on this one too. */
function withTax(p: GapPart, i: Invoice, rate: number): GapPart {
  if (!rate) return p;
  const expectedTax = percentOf(i.fee, rate);
  return { ...p, expectedTax, why: `${p.why} After their usual ${rate}% tax, expect ${inr(p.amount - expectedTax)}.` };
}

/** For a payment that covers several invoices, tries leaving out up to two of them. */
function missedSets(invoices: Invoice[], claims: Claim[]): Invoice[][] {
  if (invoices.length === 1) return [[]];
  const named = invoices.filter((i) => claims.some((c) => c.kind === 'invoice_not_paid' && c.invoiceNumbers.includes(i.number)));
  const sets: Invoice[][] = [[]];
  invoices.forEach((a, x) => {
    sets.push([a]);
    invoices.slice(x + 1).forEach((b) => sets.push([a, b]));
  });
  if (named.length > 2) sets.push(named);
  return sets;
}

// ---------- Comparing a split with what the documents say ----------

const quotes = (cs: Claim[]): Evidence[] | null => (cs.length ? cs.map((c) => ({ sourceId: c.sourceId, quote: c.quote })) : null);
const near = (a: Paise, b: Paise): boolean => Math.abs(a - b) <= ONE_RUPEE;

/** A line in a payment advice is often about one invoice. Without a named invoice it covers all of them. */
function scopeOf(c: Claim, paid: Invoice[]): Invoice[] {
  const named = paid.filter((i) => c.invoiceNumbers.includes(i.number));
  return named.length ? named : paid;
}

const CAUSES: Record<Claim['kind'], GapPart['cause'][]> = {
  tds: ['tds', 'tds_on_gst'], gst_tds: ['gst_tds'], gst_hold: ['gst_hold'], security_held: ['security_held'], deduction: ['deduction'], invoice_not_paid: ['invoice_missed'],
};

function isUsed(c: Claim, parts: GapPart[]): boolean {
  return parts.some((p) => CAUSES[c.kind].includes(p.cause) && p.evidence?.some((e) => e.sourceId === c.sourceId && e.quote === c.quote));
}

/** A statement with a figure is about this payment, so ignoring it counts against a split. A clause without figures is only a right. */
function goesAgainst(c: Claim, parts: GapPart[]): boolean {
  if (isUsed(c, parts)) return false;
  if (c.kind === 'gst_hold') return false;
  if (c.kind === 'invoice_not_paid') return true;
  return c.amount !== null || c.percent !== null;
}

function absorbRounding(parts: GapPart[], diff: Paise): void {
  const tax = parts.find((p) => p.answer === 'tax_credit') ?? parts[0];
  if (tax) tax.amount += diff;
}

function subsets<T>(xs: T[]): T[][] {
  const capped = xs.slice(0, 4);
  return Array.from({ length: 1 << capped.length }, (_, mask) => capped.filter((_, i) => mask & (1 << i)));
}

