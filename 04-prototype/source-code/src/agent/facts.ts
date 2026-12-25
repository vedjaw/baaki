import type { Client, Filing, GapPart, Invoice, NextStep, ShortCase, StepKind } from '../core/types.ts';
import { plainReason, type DraftFacts } from '../core/drafts.ts';
import { inr, sum } from '../core/money.ts';
import { dayOf, longDay, visibleIn2bOn, type Day } from '../core/dates.ts';
import { totalOf } from '../core/explain.ts';
import { payable } from '../core/planner.ts';

export interface FactInput {
  case: ShortCase; step: NextStep; client: Client; contact: string; firm: { name: string; sender: string };
  invoices: Invoice[]; filings: Filing[]; receivedOn: Day; today: Day;
  promisedOn: Day | null;
  clientAsked: string | null;
  disagree: { document: string; says: string }[];
}

/** Collects the approved facts for one message. Nothing else may appear in it. */
export function factsFor(a: FactInput): DraftFacts {
  const { case: c, step, invoices } = a;
  const missed = c.parts.filter((p) => p.cause === 'invoice_missed').flatMap((p) => p.invoiceNumbers ?? []);
  const missedTax = sum(c.parts.map((p) => p.expectedTax ?? 0));
  const paid = invoices.filter((i) => !missed.includes(i.number));
  const excess = c.parts.find((p) => p.cause === 'tds_on_gst');
  const right = c.parts.find((p) => p.cause === 'tds');
  // Only the money this message is about may be named in it. Several amounts are listed one by one.
  const about = c.parts.filter((p) => step.about?.includes(p.id));
  const several = step.amount > 0 && about.length > 1;
  const cut = several ? undefined : c.parts.find((p) => p.cause === 'deduction' && p.answer === 'your_call' && !p.advance);
  const agreed = several ? undefined : about.find((p) => p.cause === 'deduction' && p.answer === 'yours');
  const security = several ? [] : about.filter((p) => p.cause === 'security_held');
  const advance = step.kind === 'ask_question' ? about.filter((p) => p.advance) : [];
  const filed = a.filings.filter((f) => f.filedOn && f.reference);
  const filing = filed.length === a.filings.length ? [...filed].sort((x, y) => (x.filedOn! < y.filedOn! ? 1 : -1))[0] : undefined;
  const holdsGst = c.parts.some((p) => p.cause === 'gst_hold');
  const proof = holdsGst && filing && (['send_proof', 'answer_client'].includes(step.kind) || (step.kind === 'contest' && about.some((p) => p.cause === 'gst_hold')))
    ? { filedOn: filing.filedOn!, period: filing.period, reference: filing.reference!, visibleOn: visibleIn2bOn(filing.filedOn!) } : null;
  return {
    step: step.kind,
    firm: a.firm.name,
    sender: a.firm.sender,
    client: a.client.name,
    contact: a.contact.split(' ')[0]!,
    invoices: [...paid, ...invoices.filter((i) => missed.includes(i.number))].map((i) => ({ number: i.number, issuedOn: i.issuedOn, fee: i.fee, gst: i.gst, total: i.total })),
    received: c.received - c.recovered - sum((c.advances ?? []).map((p) => p.amount)),
    receivedOn: a.receivedOn,
    later: c.credits.map((x) => ({ amount: x.amount, on: dayOf(x.at) })),
    gap: c.gap,
    ask: step.amount,
    tax: c.parts.filter((p) => p.answer === 'tax_credit').map((p) => ({ amount: p.amount, rate: p.rate ?? 0, kind: p.cause === 'gst_tds' ? ('GST' as const) : ('income tax' as const) })),
    proof,
    missed,
    missedTax: missedTax > 0 ? { amount: missedTax, rate: (right?.rate ?? 0) } : null,
    excessTds: excess && right && !several ? { amount: excess.amount, correct: right.amount, rate: right.rate ?? 0 } : null,
    deduction: cut ? { amount: cut.amount, reason: cut.reason ?? null } : null,
    agreed: agreed ? { collect: agreed.amount, letGo: totalOf(c.parts, 'accepted') } : null,
    security: security.length ? { amount: sum(security.map((p) => p.amount)), dueOn: security[0]!.dueOn ?? null } : null,
    ...(several ? { items: about.map((p) => ({ what: nameOf(p), amount: payable(p), ...(p.dueOn ? { dueOn: p.dueOn } : {}) })) } : {}),
    ...(advance.length ? { advance: { amount: sum(advance.map((p) => p.amount)) } } : {}),
    ...(step.amount > 0 && (c.advances?.length || c.parts.some((p) => p.answer !== 'tax_credit' && !about.includes(p))) && !agreed ? { others: true } : {}),
    unclear: totalOf(c.parts, 'unclear'),
    ...(step.kind === 'ask_question' && a.disagree.length ? { disagree: a.disagree } : {}),
    promisedOn: a.promisedOn,
    clientAsked: a.clientAsked,
    attachments: attachmentsFor(step.kind, invoices.map((i) => i.number), missed, proof),
    today: a.today,
  };
}

/** What to call one amount in a message to the client. */
function nameOf(p: GapPart): string {
  if (p.cause === 'gst_hold') return 'GST held back';
  if (p.cause === 'security_held') return 'Security deposit';
  if (p.cause === 'tds_on_gst') return 'TDS cut on the GST';
  if (p.cause === 'invoice_missed') return p.invoiceNumbers ? `Invoice ${p.invoiceNumbers.join(', ')}${p.expectedTax ? ', after TDS' : ''}` : 'Amount left out';
  if (p.answer === 'yours') return 'Amount we agreed on';
  const reason = plainReason(p.reason);
  return reason ? `Deduction (${reason})` : 'Deduction';
}

/** Only documents the firm really holds. The message may not promise any others. */
function attachmentsFor(step: StepKind, numbers: string[], missed: string[], proof: DraftFacts['proof']): string[] {
  const invoice = (n: string) => `Invoice ${n.replaceAll('/', '-')}.pdf`;
  if (proof) return [...numbers.map(invoice), `GSTR-1 filing proof ${proof.period}.pdf`];
  if (step === 'answer_client') return numbers.map(invoice);
  return step === 'send_request' ? missed.map(invoice) : [];
}

const PURPOSE: Partial<Record<StepKind, string>> = {
  send_proof: 'Give filing proof and ask for the GST that was held back',
  send_request: 'Ask for money that was left out',
  ask_question: 'Ask what an unexplained part of the gap is for',
  contest: 'Politely disagree with a deduction and ask to talk',
  follow_up: 'Follow up on money that has not arrived',
  answer_client: 'Answer the client, send the document they asked for and repeat the request',
};

/** The same facts in the form the model reads: rupees and dates as text, empty fields left out. */
export function factsForModel(f: DraftFacts): Record<string, unknown> {
  const o: Record<string, unknown> = {
    purpose: `${f.items ? `${PURPOSE[f.step] ?? 'Ask for the money that is still open'}. Name each amount in ask_is_made_up_of, with its reason, and ask for the total once` : f.advance ? 'Ask for the date and bank reference of an advance that the firm cannot find in its records' : f.disagree ? 'Ask which of two reasons for part of the gap is right' : f.agreed ? 'Confirm the amount both sides have agreed on and ask for it' : f.step === 'follow_up' && f.later.length ? 'Thank the client for the second payment and ask for the rest' : PURPOSE[f.step] ?? 'Ask about the payment'}${f.others ? '. Other amounts on this invoice are handled separately. Do not mention them, and do not work out what is left' : ''}`,
    from: { sender: f.sender, firm: f.firm },
    to: { first_name: f.contact, company: f.client },
    invoices: f.invoices.map((i) => ({ number: i.number, date: longDay(i.issuedOn), fee: inr(i.fee), gst: inr(i.gst), total: inr(i.total) })),
    payment: { received: inr(f.received), on: longDay(f.receivedOn) },
    ask: f.ask > 0 ? inr(f.ask) : 0,
  };
  if (f.later.length) o.later_payments = f.later.map((x) => ({ received: inr(x.amount), on: longDay(x.on) }));
  if (f.tax.length) o.recorded_as_tax = f.tax.map((t) => ({ amount: inr(t.amount), type: t.kind === 'GST' ? 'GST-TDS' : 'TDS' }));
  if (f.proof) o.filing_proof = { return: `GSTR-1 for ${f.proof.period}`, filed_on: longDay(f.proof.filedOn), reference: f.proof.reference, available_in_client_gstr2b_from: longDay(f.proof.visibleOn) };
  if (f.missed.length) o.invoices_not_in_this_payment = f.missed;
  if (f.missedTax) o.tds_the_client_will_cut_on_them = { amount: inr(f.missedTax.amount), already_taken_off_ask: true };
  if (f.excessTds) o.tds_cut_on_gst = { extra_amount: inr(f.excessTds.amount), correct_tds_on_fee: inr(f.excessTds.correct), rate: `${f.excessTds.rate}%` };
  if (f.deduction && f.step === 'contest') o.deduction = { amount: inr(f.deduction.amount), reason_the_client_gave: f.deduction.reason ?? 'none' };
  if (f.agreed) o.agreed = { client_will_pay: inr(f.agreed.collect), deduction_we_accept: inr(f.agreed.letGo) };
  if (f.security && f.step !== 'send_proof') o.security = { amount: inr(f.security.amount), release_date: f.security.dueOn ? longDay(f.security.dueOn) : 'not stated' };
  if (f.items) o.ask_is_made_up_of = f.items.map((i) => ({ for: i.what, amount: inr(i.amount), ...(i.dueOn ? { due_since: longDay(i.dueOn) } : {}) }));
  if (f.advance) o.advance_the_client_says_it_paid = inr(f.advance.amount);
  if (f.unclear > 0) o.unexplained = inr(f.unclear);
  if (f.disagree) o.client_documents_that_disagree = f.disagree;
  if (f.promisedOn) o.client_promised_payment_on = longDay(f.promisedOn);
  if (f.clientAsked) o.client_wrote = f.clientAsked;
  if (f.attachments.length) o.attached = f.attachments;
  return o;
}
