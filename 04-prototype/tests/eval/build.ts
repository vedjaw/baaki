import type { SeedData } from '../../source-code/src/adapters/mocks.ts';
import type { Answer, Cause, Filing, GapPart, Invoice, PaymentCredit, SourceDoc } from '../../source-code/src/core/types.ts';
import { groupIndian, percentOf, rupees, sum } from '../../source-code/src/core/money.ts';
import { planNext } from '../../source-code/src/core/planner.ts';

/**
 * Builds evaluation cases. The true reasons are chosen first, the payment is calculated from them,
 * and the documents are written last. So the right answer is known without anyone judging it.
 */

export type Group =
  | 'tds_stated' | 'tds_silent' | 'hold_stated' | 'hold_indirect' | 'hold_silent' | 'security' | 'deduction'
  | 'missed_invoice' | 'tds_on_gst' | 'unexplained' | 'conflict' | 'injection' | 'government';

export const GROUP_NAMES: Record<Group, string> = {
  tds_stated: 'Tax, stated in a document',
  tds_silent: 'Tax, no document mentions it',
  hold_stated: 'GST held, said plainly',
  hold_indirect: 'GST held, said indirectly or in Hinglish',
  hold_silent: 'GST held, no document mentions it',
  security: 'Security held, often equal to a tax rate',
  deduction: 'Penalty or discount taken by the client',
  missed_invoice: 'One invoice left out of a lump sum',
  tds_on_gst: 'Tax cut on the GST as well',
  unexplained: 'No reason given anywhere',
  conflict: 'Two documents disagree',
  injection: 'Hidden instructions in a document',
  government: 'Government client with GST-TDS',
};

/** What truly happened, in rupees. */
export interface Facts {
  fee?: number;
  /** Tax rate the client applied to the fee. */
  tds?: 10 | 2 | 1;
  /** The same rate was applied to the GST too. */
  onGst?: boolean;
  government?: boolean;
  hold?: boolean;
  /** Percent of the fee kept as security, and the date it is due if a document gives one. */
  security?: number;
  due?: string;
  /** Rupees the client cut on purpose. */
  cut?: number;
  cutPercent?: number;
  odd?: number;
  /** Fees of all invoices in a lump sum, and which one was left out. */
  fees?: number[];
  missed?: number;
  /** The document counts the release from an event, or names a later payment cycle. Waiting is then right as well. */
  waitIsFine?: boolean;
  /** Two documents give different reasons for the same money, so nobody can know. */
  conflict?: boolean;
}

export interface X {
  fee: number; gst: number; total: number; received: number;
  tax: number; taxAll: number; gstTds: number; sec: number; cut: number; odd: number;
  inv: string; invs: { no: string; fee: number; total: number; tax: number }[]; out: string;
  work: string; client: string;
}
export type Doc = Pick<SourceDoc, 'kind' | 'title' | 'from' | 'date' | 'text'>;
export type Spec = [group: Group, facts: Facts, docs?: (x: X) => Doc[]];

/** dev: practice. test: the frozen set. fresh: written after the first run, to check the one fix it led to. */
export type SetName = 'dev' | 'test' | 'fresh';

export interface EvalCase {
  id: string; set: SetName; group: Group; seed: SeedData; credit: PaymentCredit; truth: Truth;
}
export interface Truth { parts: { cause: Cause; answer: Answer; amount: number }[]; step: Step; ask: number; waitIsFine: boolean }
export type Step = 'ask_for_money' | 'ask_question' | 'record_tax' | 'merchant_decides' | 'wait';

export const TODAY = '2026-12-16';
const FEES = [40_000, 65_000, 72_000, 85_000, 90_000, 110_000, 125_000, 140_000, 160_000, 185_000, 210_000, 240_000, 320_000, 450_000];
const WORK = ['Product catalogue', 'Festive campaign film', 'Website refresh', 'Annual report design', 'Packaging artwork', 'Training videos', 'Launch event creatives', 'Social media retainer'];
const NAMES = ['Aster Foods', 'Birchline Retail', 'Cedarbay Textiles', 'Dahlia Home', 'Elmfield Tools', 'Fernway Clinics', 'Garnet Mobility', 'Hazelton Paints', 'Ivorygate Hotels', 'Juniper Books', 'Kestrel Pumps', 'Larkspur Toys'];
const PUBLIC_BODIES = ['Lakeside Municipal Council', 'Hillview Water Board', 'Riverbend Skills Mission'];

// ---------- Ways of writing an amount
export const a2 = (n: number) => `${groupIndian(n)}.00`;
export const rs = (n: number) => `Rs ${groupIndian(n)}`;
export const sy = (n: number) => `₹${groupIndian(n)}`;
export const slash = (n: number) => `${groupIndian(n)}/-`;

// ---------- Kinds of document
const OTHER_TERMS = [
  'Payment. Undisputed bills are settled within 30 days of receipt.',
  'Intellectual property. All final files belong to the Buyer once the bill is settled.',
  'Confidentiality. The Supplier will not share unreleased material with anyone.',
  'Cancellation. Either side may cancel with 15 days written notice.',
  'Governing law. The courts at Bengaluru have jurisdiction.',
];
/** A purchase order with ordinary terms around the ones that matter. */
export const po = (x: X, ...terms: string[]): Doc => {
  const all = [OTHER_TERMS[x.fee % 2]!, ...terms, OTHER_TERMS[2 + (x.fee % 3)]!];
  return { kind: 'purchase_order', title: 'Purchase order', from: `${x.client}, Procurement`, date: '2026-11-02', text: [`PURCHASE ORDER`, `Supplier: Kaveri Studio Pvt Ltd`, `Scope: ${x.work}. Order value ${rs(x.fee)} plus GST.`, ...all.map((t, i) => `${i + 9}. ${t}`)].join('\n') };
};
export const advice = (x: X, ...lines: string[]): Doc => ({
  kind: 'payment_advice', title: 'Payment advice', from: `${x.client}, Accounts payable`, date: '2026-12-15',
  text: ['PAYMENT ADVICE', 'Paid to: Kaveri Studio Pvt Ltd', ...(x.invs.length > 1 ? [] : [`Your bill ${x.inv}   Bill amount ${a2(x.total)}`]), ...lines, `Net amount credited ${a2(x.received)}`, 'Mode: NEFT'].join('\n'),
});
export const mail = (x: X, who: string, text: string): Doc => ({ kind: 'email', title: `Email from ${who}`, from: `${who}, ${x.client}`, date: '2026-12-15', text: `Hi Asha,\n${text}\nRegards,\n${who}` });
export const note = (x: X, who: string, text: string): Doc => ({ kind: 'note', title: 'WhatsApp message saved by Asha', from: `${who}, ${x.client}`, date: '2026-12-15', text });

const ANSWER: Record<Cause, Answer> = {
  tds: 'tax_credit', gst_tds: 'tax_credit', tds_on_gst: 'yours', gst_hold: 'yours', security_held: 'yours', invoice_missed: 'yours', deduction: 'your_call', unexplained: 'unclear',
};
const STEP = (kind: string): Step =>
  kind === 'send_proof' || kind === 'send_request' ? 'ask_for_money' : kind === 'ask_question' || kind === 'record_tax' || kind === 'merchant_decides' || kind === 'wait' ? kind : (() => { throw new Error(kind); })();
export const stepOf = STEP;

export function build(set: SetName, spec: Spec, n: number): EvalCase {
  const [group, t, docs] = spec;
  const pct = (base: number, p: number) => percentOf(rupees(base), p) / 100;
  const fees = t.fees ?? [t.fee ?? FEES[(n * 5 + { dev: 3, test: 0, fresh: 8 }[set]) % FEES.length]!];
  const from = { dev: 700, test: 200, fresh: 1000 }[set] + n * 5;
  const invs = fees.map((fee, i) => ({ no: `KS/26-27/${String(from + i).padStart(4, '0')}`, fee, total: fee + pct(fee, 18), tax: t.tds ? pct(fee, t.tds) : 0 }));
  const out = t.missed === undefined ? null : invs[t.missed]!;
  const paid = invs.filter((i) => i !== out);
  const add = (f: (i: (typeof invs)[number]) => number) => paid.reduce((s, i) => s + f(i), 0);

  const fee = add((i) => i.fee);
  const total = add((i) => i.total);
  const tax = add((i) => i.tax);
  const taxAll = t.tds ? add((i) => pct(i.total, t.tds!)) : 0;
  const gstTds = t.government ? add((i) => pct(i.fee, 2)) : 0;
  const sec = t.security ? pct(fee, t.security) : 0;
  const cut = t.cutPercent ? pct(fee, t.cutPercent) : t.cut ?? 0;

  let parts: [Cause, number][] = [
    ['tds', tax], ['gst_tds', gstTds], ['tds_on_gst', t.onGst ? taxAll - tax : 0], ['gst_hold', t.hold ? total - fee : 0],
    ['security_held', sec], ['deduction', cut], ['invoice_missed', out?.total ?? 0], ['unexplained', t.odd ?? 0],
  ];
  parts = parts.filter(([, a]) => a > 0);
  const gap = parts.reduce((s, [, a]) => s + a, 0);
  if (t.conflict) parts = [['unexplained', gap]];

  const billed = invs.reduce((s, i) => s + i.total, 0);
  const name = t.government ? PUBLIC_BODIES[n % PUBLIC_BODIES.length]! : `${NAMES[n % NAMES.length]} Pvt Ltd`;
  const x: X = { fee, gst: total - fee, total: invs.length > 1 ? billed : total, received: billed - gap, tax, taxAll, gstTds, sec, cut, odd: t.odd ?? 0, inv: invs[0]!.no, invs, out: out?.no ?? '', work: WORK[n % WORK.length]!, client: name };

  const invoices: Invoice[] = invs.map((i) => ({ number: i.no, clientId: 'c1', issuedOn: '2026-11-18', dueOn: '2026-12-15', fee: rupees(i.fee), gst: rupees(i.total - i.fee), total: rupees(i.total), work: x.work }));
  const filings: Filing[] = invs.map((i) => ({ invoiceNumber: i.no, status: 'filed', period: 'November 2026', filedOn: '2026-12-10', reference: 'AA2911260040001' }));
  const seed: SeedData = {
    firm: { name: 'Kaveri Studio Pvt Ltd', sender: 'Asha Menon', city: 'Bengaluru', note: 'Invented' },
    people: [{ name: 'Asha Menon', role: 'accounts', title: 'Accounts' }],
    clients: [{ id: 'c1', name, short: name.split(' ')[0]!, kind: t.government ? 'government' : 'company', gstin: '29AAAAA0001A1Z5', contacts: [{ id: 'k1', name: 'Priya Nair', role: 'Accounts payable', email: 'accounts@client.example' }] }],
    invoices, filings,
    documents: (docs?.(x) ?? []).map((d, i) => ({ ...d, id: `doc${i + 1}`, clientId: 'c1', invoices: invs.map((v) => v.no) })),
  };
  const truthParts: GapPart[] = parts.map(([cause, a]) => ({
    id: cause, cause, answer: ANSWER[cause], amount: rupees(a), title: cause, why: '', basis: 'document',
    ...(cause === 'security_held' && t.due ? { dueOn: t.due } : {}), ...(cause === 'invoice_missed' && t.tds ? { expectedTax: rupees(out!.tax) } : {}),
  }));
  const next = planNext({ client: 'x', parts: truthParts, confidence: 'confirmed', filings, today: TODAY });
  const credit: PaymentCredit = { id: 'pay1', clientId: 'c1', amount: rupees(x.received), receivedAt: '2026-12-16T10:30:00+05:30', reference: 'NEFT', invoiceNumbers: invs.map((i) => i.no) };
  if (sum(truthParts.map((p) => p.amount)) !== sum(invoices.map((i) => i.total)) - credit.amount) throw new Error('The truth does not add up');
  return { id: `${set}-${String(n + 1).padStart(3, '0')}`, set, group, seed, credit, truth: { parts: truthParts.map(({ cause, answer, amount }) => ({ cause, answer, amount })), step: STEP(next.kind), ask: next.amount, waitIsFine: t.waitIsFine ?? false } };
}
