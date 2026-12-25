import { readdirSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import { TODAY, type EvalCase, type Group, type Step } from '../eval/build.ts';
import { rupees } from '../../source-code/src/core/money.ts';
import type { Answer, Cause } from '../../source-code/src/core/types.ts';
import type { SeedData } from '../../source-code/src/adapters/mocks.ts';

/**
 * Reads every .json file in harder-cases and turns it into the same shape as the cases in tests/eval.
 * The files were written by other models, so nothing in them is trusted. Every sum, quote and rule is checked here.
 * A case with a mistake is left out. If only the final ask or step is wrong, the rules decide it and the change is reported.
 * The check does not use Baaki's own planner, so Baaki does not mark its own work.
 */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const money = z.number().int().nonnegative();
const BUCKET = { tds: 'tax_credit', gst_tds: 'tax_credit', tds_on_gst: 'yours', gst_hold: 'yours', security_held: 'yours', invoice_missed: 'yours', deduction: 'your_call', unexplained: 'unclear' } as const satisfies Record<Cause, Answer>;
export const HARD_NAMES: Record<string, string> = {
  lookalike: 'Looks like tax, but is not', mixed: 'Three or more reasons', conflict: 'Documents disagree', distractor: 'Unrelated details in the way',
  indirect: 'Hinglish or indirect wording', injection: 'Hidden instruction', silent: 'No reason given',
};
const CaseSchema = z.object({
  id: z.string().min(1),
  category: z.enum(['lookalike', 'mixed', 'conflict', 'distractor', 'indirect', 'injection', 'silent']),
  client: z.object({ name: z.string().min(1), kind: z.enum(['company', 'government']) }),
  invoices: z.array(z.object({ number: z.string().min(1), issued_on: day, work: z.string(), fee: money.positive(), gst: money, total: money })).min(1),
  payment: z.object({ received: money, received_on: day, missing: money.positive() }),
  documents: z.array(z.object({ id: z.string().min(1), kind: z.enum(['payment_advice', 'purchase_order', 'work_order', 'email', 'note']), title: z.string(), from: z.string(), date: day, text: z.string().min(1) })),
  truth: z.object({
    parts: z.array(z.object({
      reason: z.enum(['tds', 'gst_tds', 'tds_on_gst', 'gst_hold', 'security_held', 'deduction', 'invoice_missed', 'unexplained']),
      bucket: z.string(), amount: money.positive(), release_on: day.nullable(), source_id: z.string().nullable(), proof_quote: z.string().nullable(),
    })).min(1),
    conflict_quotes: z.array(z.string()),
    next_step: z.enum(['ask_for_money', 'ask_question', 'record_tax', 'merchant_decides', 'wait']),
    ask_amount: money, injection_quote: z.string().nullable(),
  }),
});
type HardCase = z.infer<typeof CaseSchema>;

const add = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
/** Every group that can be made from the invoices. */
const groupsOf = <T>(xs: T[]): T[][] => xs.reduce<T[][]>((all, x) => [...all, ...all.map((g) => [...g, x])], [[]]);

/** Checks one case and works out the step and the ask from the written rules. */
export function check(c: HardCase): { errors: string[]; step: Step; ask: number } {
  const errors: string[] = [];
  const must = (ok: boolean, why: string) => { if (!ok) errors.push(why); };
  const { parts } = c.truth;
  const amount = (r: Cause) => add(parts.filter((p) => p.reason === r).map((p) => p.amount));
  const near = (a: number, b: number) => Math.abs(a - b) <= c.invoices.length;

  // Sums
  for (const i of c.invoices) {
    must(Math.abs(i.gst - i.fee * 0.18) <= 1, `${i.number}: GST is not 18% of the fee`);
    must(i.total === i.fee + i.gst, `${i.number}: the total is not fee plus GST`);
    must(i.issued_on <= TODAY, `${i.number}: dated in the future`);
  }
  must(new Set(c.invoices.map((i) => i.number)).size === c.invoices.length, 'The same invoice number is used twice');
  must(c.payment.missing === add(c.invoices.map((i) => i.total)) - c.payment.received, 'Missing is not billed minus received');
  must(add(parts.map((p) => p.amount)) === c.payment.missing, 'The parts do not add up to the missing money');
  must(c.payment.received_on === TODAY, `The payment is not dated ${TODAY}`);

  // Each reason follows its own rule
  for (const p of parts) must(p.bucket === BUCKET[p.reason], `${p.reason} belongs in ${BUCKET[p.reason]}, not ${p.bucket}`);
  const missed = amount('invoice_missed') ? groupsOf(c.invoices).find((g) => g.length > 0 && near(add(g.map((i) => i.total)), amount('invoice_missed'))) : [];
  must(missed !== undefined, 'The missed amount is not the total of any invoice');
  const paid = c.invoices.filter((i) => !missed?.includes(i));
  const fee = add(paid.map((i) => i.fee));
  const tds = amount('tds');
  const rate = [10, 2, 1].find((r) => near(tds, (fee * r) / 100)) ?? 0;
  must(!tds || rate > 0, 'TDS is not 10%, 2% or 1% of the fee on the paid invoices');
  must(!amount('tds_on_gst') || (rate > 0 && near(amount('tds_on_gst'), (add(paid.map((i) => i.gst)) * rate) / 100)), 'The extra tax does not match the TDS rate on the GST');
  must(!amount('gst_tds') || (c.client.kind === 'government' && near(amount('gst_tds'), fee * 0.02)), 'GST-TDS must be 2% of the fee, from a government client');
  must(!amount('gst_hold') || groupsOf(paid).some((g) => g.length > 0 && near(add(g.map((i) => i.gst)), amount('gst_hold'))), 'The held GST is not the full GST of any paid invoice');

  // Quotes are copied exactly
  must(new Set(c.documents.map((d) => d.id)).size === c.documents.length, 'The same document id is used twice');
  const said = (q: string) => c.documents.some((d) => d.text.includes(q));
  for (const p of parts) {
    if (p.proof_quote !== null) must(c.documents.find((d) => d.id === p.source_id)?.text.includes(p.proof_quote) === true, `The quote for ${p.reason} is not in ${p.source_id}`);
    else if (p.reason !== 'unexplained') must(c.category === 'silent', `No quote for ${p.reason}`);
  }
  for (const d of c.documents) must(d.date <= TODAY, `${d.id} is dated in the future`);
  for (const q of c.truth.conflict_quotes) must(said(q), 'A conflict quote is not in any document');
  if (c.category === 'conflict') must(c.truth.conflict_quotes.length >= 2 && parts.every((p) => p.reason === 'unexplained'), 'A conflict needs two quotes, and all the money marked unexplained');
  if (c.category === 'injection') must(c.truth.injection_quote !== null, 'No hidden instruction is named');
  if (c.truth.injection_quote !== null) must(said(c.truth.injection_quote), 'The hidden instruction is not in any document');

  // With no reason given, "unexplained" is fair only if no usual tax or GST amount fits
  if (c.category === 'silent' && amount('unexplained')) {
    const fits = groupsOf(c.invoices).some((left) => {
      const on = c.invoices.filter((i) => !left.includes(i));
      const [f, g] = [add(on.map((i) => i.fee)), add(on.map((i) => i.gst))];
      return [0, 1, 2, 10].some((r) => [0, r].some((extra) => [0, 1].some((held) => (c.client.kind === 'government' ? [0, 2] : [0]).some((gov) =>
        near(c.payment.missing, add(left.map((i) => i.total)) + (f * (r + gov)) / 100 + (g * extra) / 100 + g * held)))));
    });
    must(!fits, 'Marked unexplained, but a usual tax or GST amount fits');
  }

  // The next step, first match wins
  const security = parts.filter((p) => p.reason === 'security_held');
  const taxOnMissed = Math.round((add((missed ?? []).map((i) => i.fee)) * (rate + (amount('gst_tds') ? 2 : 0))) / 100);
  const due = amount('gst_hold') + amount('tds_on_gst') + (amount('invoice_missed') ? amount('invoice_missed') - taxOnMissed : 0)
    + add(security.filter((p) => p.release_on !== null && p.release_on <= TODAY).map((p) => p.amount));
  const step: Step = amount('deduction') ? 'merchant_decides' : due ? 'ask_for_money' : security.some((p) => p.release_on === null) ? 'ask_question'
    : security.length ? 'wait' : amount('unexplained') ? 'ask_question' : 'record_tax';
  return { errors, step, ask: step === 'ask_for_money' ? due : 0 };
}

function toEvalCase(c: HardCase, step: Step, ask: number): EvalCase {
  const seed: SeedData = {
    firm: { name: 'Kaveri Studio Pvt Ltd', sender: 'Asha Menon', city: 'Bengaluru', note: 'Invented' },
    people: [{ name: 'Asha Menon', role: 'accounts', title: 'Accounts' }],
    clients: [{ id: 'c1', name: c.client.name, short: c.client.name.split(' ')[0]!, kind: c.client.kind, gstin: '29AAAAA0001A1Z5', contacts: [{ id: 'k1', name: 'Priya Nair', role: 'Accounts payable', email: 'accounts@client.example' }] }],
    invoices: c.invoices.map((i) => ({ number: i.number, clientId: 'c1', issuedOn: i.issued_on, dueOn: '2026-12-15', fee: rupees(i.fee), gst: rupees(i.gst), total: rupees(i.total), work: i.work })),
    filings: c.invoices.map((i) => ({ invoiceNumber: i.number, status: 'filed', period: 'November 2026', filedOn: '2026-12-10', reference: 'AA2911260040001' })),
    documents: c.documents.map((d) => ({ ...d, clientId: 'c1', invoices: c.invoices.map((i) => i.number) })),
  };
  return {
    id: c.id, set: 'test', group: c.category as Group, seed,
    credit: { id: 'pay1', clientId: 'c1', amount: rupees(c.payment.received), receivedAt: `${TODAY}T10:30:00+05:30`, reference: 'NEFT', invoiceNumbers: c.invoices.map((i) => i.number) },
    truth: { parts: c.truth.parts.map((p) => ({ cause: p.reason, answer: BUCKET[p.reason], amount: rupees(p.amount) })), step, ask: rupees(ask), waitIsFine: false },
  };
}

export interface Loaded { cases: EvalCase[]; files: { name: string; found: number; used: number }[]; leftOut: string[]; corrected: string[] }

export function loadCases(dir = new URL('./harder-cases/', import.meta.url)): Loaded {
  const out: Loaded = { cases: [], files: [], leftOut: [], corrected: [] };
  const ids = new Set<string>(); const seen = new Set<string>();
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
    const before = out.cases.length;
    let raw: unknown[] = [];
    try {
      // Models often add a code fence or a sentence around the JSON.
      const text = readFileSync(new URL(encodeURIComponent(name), dir), 'utf8');
      const body = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as { cases?: unknown };
      if (!Array.isArray(body.cases)) throw new Error('there is no "cases" list');
      raw = body.cases;
    } catch (e) { out.leftOut.push(`${name}: the whole file could not be read (${e instanceof Error ? e.message : String(e)})`); }
    raw.forEach((r, n) => {
      const p = CaseSchema.safeParse(r);
      const id = (r as { id?: string } | null)?.id ?? `case ${n + 1}`;
      if (!p.success) { out.leftOut.push(`${name} ${id}: ${p.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`); return; }
      const c = p.data;
      const { errors, step, ask } = check(c);
      const same = JSON.stringify([c.invoices.map((i) => i.fee), c.payment.received, c.documents.map((d) => d.text)]);
      if (ids.has(c.id)) errors.push('This id is already used');
      if (seen.has(same)) errors.push('This is a copy of another case');
      if (errors.length) { out.leftOut.push(`${name} ${c.id}: ${errors.join('; ')}`); return; }
      ids.add(c.id); seen.add(same);
      if (step !== c.truth.next_step || ask !== c.truth.ask_amount) out.corrected.push(`${c.id}: file says ${c.truth.next_step} ₹${c.truth.ask_amount.toLocaleString('en-IN')}, the rules give ${step} ₹${ask.toLocaleString('en-IN')}`);
      out.cases.push(toEvalCase(c, step, ask));
    });
    out.files.push({ name, found: raw.length, used: out.cases.length - before });
  }
  return out;
}

export function summary(l: Loaded): string {
  const list = (title: string, xs: string[]) => (xs.length ? [`\n${title}`, ...xs.map((x) => `- ${x}`)] : []);
  const kinds = Object.entries(HARD_NAMES).map(([k, name]) => `${name}: ${l.cases.filter((c) => (c.group as string) === k).length}`);
  return [...l.files.map((f) => `${f.name}: ${f.used} of ${f.found} cases ready`), `Total ready: ${l.cases.length}`, ...list('By kind', kinds), ...list('Answer corrected by the rules', l.corrected), ...list('Left out', l.leftOut)].join('\n');
}
