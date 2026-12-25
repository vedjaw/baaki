import type { DraftIssue, StepKind } from './types.ts';
import { inr, moneyIn, sum, type Paise } from './money.ts';
import { datesIn, longDay, type Day } from './dates.ts';

/** Replaced with the real link only after approval. */
export const LINK = '[payment link]';

/** The only facts a message may use. The model receives these, and the check below enforces them. */
export interface DraftFacts {
  step: StepKind;
  firm: string;
  sender: string;
  client: string;
  contact: string;
  invoices: { number: string; issuedOn: Day; fee: Paise; gst: Paise; total: Paise }[];
  received: Paise;
  receivedOn: Day;
  /** Money that arrived after the first payment. */
  later: { amount: Paise; on: Day }[];
  gap: Paise;
  ask: Paise;
  tax: { amount: Paise; rate: number; kind: 'income tax' | 'GST' }[];
  proof: { filedOn: Day; period: string; reference: string; visibleOn: Day } | null;
  missed: string[];
  /** Tax the client will cut when it pays the missed invoices. */
  missedTax: { amount: Paise; rate: number } | null;
  excessTds: { amount: Paise; correct: Paise; rate: number } | null;
  /** `reason` is what the client said, in their own or shortened words. */
  deduction: { amount: Paise; reason: string | null } | null;
  /** Set when the merchant agreed to collect only part of a deduction. */
  agreed: { collect: Paise; letGo: Paise } | null;
  security: { amount: Paise; dueOn: Day | null } | null;
  /** Set when one message asks for several amounts. They add up to `ask`, and the message must name each one. */
  items?: { what: string; amount: Paise; dueOn?: Day }[];
  /** An advance that the client says it paid and the merchant cannot find. */
  advance?: { amount: Paise };
  /** Other amounts are open too, or were paid in advance. They are not the subject of this message. */
  others?: boolean;
  unclear: Paise;
  /** Two of the client's own documents that give different reasons for the unclear amount. */
  disagree?: { document: string; says: string }[];
  promisedOn: Day | null;
  /** The client's own words, when the message answers a request. */
  clientAsked: string | null;
  attachments: string[];
  today: Day;
}

export interface Message { subject: string; body: string }

/** Plain messages that always work. Used when the model is unavailable or its draft fails a check. */
export function template(f: DraftFacts): Message {
  const inv = f.invoices.map((i) => i.number).join(', ');
  const one = f.invoices.length === 1;
  const thanks = `Thank you for the payment of ${inr(f.received)} against ${one ? 'invoice' : 'invoices'} ${inv}.`;
  const tax = f.tax.length ? `We have recorded ${f.tax.map((t) => `${inr(t.amount)} as ${t.kind === 'GST' ? 'GST-TDS' : 'TDS'}`).join(' and ')}.` : '';
  const pay = `You can use the same bank account as before, or this link for the exact amount:\n${LINK}`;
  const wrap = (subject: string, paras: string[]): Message => ({
    subject,
    body: [`Hi ${f.contact},`, ...paras.filter(Boolean), `Regards,\n${f.sender}\n${f.firm}`].join('\n\n'),
  });

  const proof = f.proof ? `We filed ${one ? 'the invoice' : 'the invoices'} in our GSTR-1 for ${f.proof.period} on ${longDay(f.proof.filedOn)}, reference ${f.proof.reference}. ${one ? 'It has' : 'They have'} been available in your GSTR-2B since ${longDay(f.proof.visibleOn)}. The filing proof is attached.` : '';

  if (f.items && f.ask > 0)
    return wrap(`${inv}: ${inr(f.ask)} still to be paid`, [
      f.clientAsked ? `Thank you for your reply. ${f.attachments.length > 1 ? 'The documents are' : 'The document is'} attached.` : f.later.length ? `Thank you for the payment of ${inr(f.later.at(-1)!.amount)} on ${longDay(f.later.at(-1)!.on)}.` : thanks,
      `${f.promisedOn ? `You mentioned a payment by ${longDay(f.promisedOn)}. ` : ''}${inr(f.ask)} is still open. It is made up of:\n${f.items.map((i) => `${i.what}: ${inr(i.amount)}${i.dueOn ? `, due since ${longDay(i.dueOn)}` : ''}`).join('\n')}`,
      proof,
      f.step === 'contest' ? 'We see the deduction differently and would like to go through it with you. Could we speak this week?' : '',
      `Could you include ${inr(f.ask)} in your next payment run? ${pay}`,
      'If you pay only some of these, please tell us which ones.',
    ]);

  switch (f.step) {
    case 'send_proof':
      return wrap(`${inv}: GST of ${inr(f.ask)} is now visible in your GSTR-2B`, [
        thanks,
        `${tax} The remaining ${inr(f.ask)} is ${f.later.length ? 'part of ' : ''}the GST on ${one ? 'this invoice' : 'these invoices'}.`.trim(),
        proof,
        `Could you include ${inr(f.ask)} in your next payment run? ${pay}`,
        'If anything looks different on your side, tell me and I will sort it out.',
      ]);
    case 'send_request':
      if (f.missed.length)
        return wrap(`${f.missed.join(', ')}: not included in your last payment`, [
          thanks,
          `Invoice ${f.missed.join(' and ')} for ${inr(f.ask + (f.missedTax?.amount ?? 0))} was not part of this payment. It is attached again.${f.missedTax ? ` After TDS of ${inr(f.missedTax.amount)}, the amount to pay is ${inr(f.ask)}.` : ''}`,
          `Could you add it to your next payment run, or tell me if something is missing? ${pay}`,
        ]);
      if (f.excessTds)
        return wrap(`${inv}: TDS was cut on the GST as well`, [
          thanks,
          `TDS at ${f.excessTds.rate}% was cut on the full invoice, including GST. On the fee alone it comes to ${inr(f.excessTds.correct)}. The difference is ${inr(f.excessTds.amount)}.`,
          `If the tax is not deposited yet, could you correct it and release ${inr(f.excessTds.amount)}? ${pay}`,
        ]);
      if (f.agreed)
        return wrap(`${inv}: ${inr(f.agreed.collect)} as agreed`, [
          `Thank you for working this out with us. As agreed, we will accept ${inr(f.agreed.letGo)} of the deduction and ${inr(f.agreed.collect)} remains to be paid.`,
          `Could you include it in your next payment run? ${pay}`,
        ]);
      return wrap(`${inv}: balance of ${inr(f.ask)}`, [
        thanks, tax,
        f.security ? `The security of ${inr(f.security.amount)} is now due for release${f.security.dueOn ? `, as agreed for ${longDay(f.security.dueOn)}` : ''}.` : `A balance of ${inr(f.ask)} is still open.`,
        `Could you include it in your next payment run? ${pay}`,
      ]);
    case 'contest':
      return wrap(`${inv}: about the ${inr(f.deduction?.amount ?? f.ask)} deduction`, [
        thanks,
        `We noticed ${inr(f.deduction?.amount ?? f.ask)} was deducted${shortReason(f)}. We see this differently and would like to go through it with you.`,
        `Could we speak this week? If you agree with our view, the balance can be paid here:\n${LINK}`,
      ]);
    case 'follow_up':
      return wrap(`${inv}: ${inr(f.ask)} still open`, [
        f.later.length ? `Thank you for the second payment of ${f.later.map((x) => `${inr(x.amount)} on ${longDay(x.on)}`).join(' and ')}. ${inr(f.ask)} is still open.`
          : f.promisedOn ? `You mentioned that ${inr(f.ask)} would be paid by ${longDay(f.promisedOn)}. We have not received it yet.` : `The balance of ${inr(f.ask)} is still open.`,
        `Has it moved to a later payment run? ${pay}`,
      ]);
    case 'answer_client':
      return wrap(`${inv}: the document you asked for`, [
        `Thank you for your reply. ${f.attachments.length > 1 ? 'The documents are' : 'The document is'} attached.`,
        f.proof ? `We filed this invoice in our GSTR-1 for ${f.proof.period} on ${longDay(f.proof.filedOn)}, reference ${f.proof.reference}. It has been available in your GSTR-2B since ${longDay(f.proof.visibleOn)}.` : '',
        `Could you now include ${inr(f.ask)} in your next payment run? ${pay}`,
      ]);
    default:
      return wrap(`${inv}: a question about your payment`, [
        thanks,
        f.advance ? `Your documents mention an advance of ${inr(f.advance.amount)}. We cannot find it in our records. Could you share the date and the bank reference of that payment?`
          : f.disagree ? `Your ${f.disagree.map((d) => d.document).join(' and your ')} give different reasons for the remaining ${inr(f.unclear)}. Could you tell us which one is right?`
          : f.security && !f.security.dueOn ? `${inr(f.security.amount)} is being held as security. Could you confirm the release date?`
          : `${tax} That leaves ${inr(f.unclear)} we cannot explain. Could you tell us what it is for?`.trim(),
        f.disagree || f.advance ? 'We will update our records from there.' : 'A copy of your payment advice would be enough. We will update our records from there.',
      ]);
  }
}

const BANNED: [RegExp, string][] = [
  [/legal (?:notice|action|proceedings)|\bcourt\b|\blawyer\b|\bsue\b|\barbitration\b/i, 'a legal threat'],
  [/\binterest (?:at|of|will|charges?)\b|\bpenalt(?:y|ies)\b|\blate fee\b/i, 'interest or a penalty'],
  [/\bMSMED\b|\bsamadhaan\b|\b43B\b|\b180[- ]day/i, 'statutory pressure'],
  [/\billegal\b|\bunlawful\b|\bviolat/i, 'an accusation'],
  [/\byou (?:must|should|need to) (?:deduct|file|reverse|deposit)\b/i, 'tax advice'],
];

/** Letters followed by a long number, such as AA2911260042117, or whatever is written after "reference" or "ARN". */
const referencesIn = (text: string): string[] => [
  ...(text.match(/\b[A-Z]{1,4}\d{6,}[A-Z0-9]*\b/gi) ?? []),
  ...[...text.matchAll(/\b(?:reference|ARN)(?:\s+(?:number|no\.?|is))*\s*[:#]?\s*(?=[A-Z]*\d)([A-Z0-9]{6,})\b/gi)].map((m) => m[1]!),
].map((r) => r.toUpperCase());

const MONTH = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
/** The month a message says the GSTR-1 was filed for: "GSTR-1 for November 2026" or "November 2026 GSTR-1". */
const filingMonthsIn = (text: string): string[] => [
  ...[...text.matchAll(new RegExp(`GSTR-1(?: return)? (?:for|of) (${MONTH}\\b(?: \\d{4}\\b)?)`, 'gi'))].map((m) => m[1]!),
  ...[...text.matchAll(new RegExp(`(?<!\\d(?:st|nd|rd|th)? )\\b(${MONTH} \\d{4}) GSTR-1`, 'gi'))].map((m) => m[1]!),
];
const sameMonth = (written: string, period: string): boolean => {
  const [m, y] = written.toLowerCase().split(' ') as [string, string?];
  const [pm, py] = period.toLowerCase().split(' ') as [string, string?];
  return pm.startsWith(m.slice(0, 3)) && (!y || y === py);
};

/** Compares every figure, date, invoice number, filing reference and filing month in a message with the approved facts. */
export function checkMessage(m: Message, f: DraftFacts): DraftIssue[] {
  const text = `${m.subject}\n${m.body}`;
  const issues: DraftIssue[] = [];
  const amounts = new Set<Paise>([
    f.received, f.gap, f.ask, f.unclear, f.received + sum(f.later.map((x) => x.amount)), ...f.later.map((x) => x.amount),
    ...f.invoices.flatMap((i) => [i.fee, i.gst, i.total]),
    ...f.tax.map((t) => t.amount),
    ...(f.excessTds ? [f.excessTds.amount, f.excessTds.correct, f.excessTds.amount + f.excessTds.correct] : []),
    ...(f.deduction ? [f.deduction.amount] : []),
    ...(f.agreed ? [f.agreed.collect, f.agreed.letGo, f.agreed.collect + f.agreed.letGo] : []),
    ...(f.missedTax ? [f.missedTax.amount, f.ask + f.missedTax.amount] : []),
    ...(f.security ? [f.security.amount] : []),
    ...(f.advance ? [f.advance.amount] : []),
    ...(f.items ?? []).map((i) => i.amount),
  ].filter((n) => n > 0));
  for (const a of moneyIn(text)) if (!amounts.has(a)) issues.push({ kind: 'figure', text: `${inr(a)} is not in the approved facts` });

  const days = new Set<Day>([
    f.receivedOn, f.today, ...f.later.map((x) => x.on), ...f.invoices.map((i) => i.issuedOn),
    ...(f.proof ? [f.proof.filedOn, f.proof.visibleOn] : []),
    ...(f.promisedOn ? [f.promisedOn] : []), ...(f.security?.dueOn ? [f.security.dueOn] : []), ...(f.items ?? []).flatMap((i) => (i.dueOn ? [i.dueOn] : [])),
  ]);
  for (const d of datesIn(text, f.today)) if (!days.has(d)) issues.push({ kind: 'date', text: `${longDay(d)} is not in the approved facts` });

  const numbers = new Set([...f.invoices.map((i) => i.number), ...f.missed]);
  for (const n of text.match(/\b[A-Z]{2,4}\/\d{2}-\d{2}\/\d{3,5}\b/g) ?? []) if (!numbers.has(n)) issues.push({ kind: 'invoice', text: `Invoice ${n} is not part of this case` });

  for (const r of referencesIn(text)) if (r !== f.proof?.reference.toUpperCase()) issues.push({ kind: 'reference', text: `Reference ${r} is not in the approved facts` });
  for (const p of filingMonthsIn(text)) if (!f.proof || !sameMonth(p, f.proof.period)) issues.push({ kind: 'period', text: `GSTR-1 for ${p} is not in the approved facts` });

  for (const [re, name] of BANNED) {
    const hit = text.match(re);
    if (hit) issues.push({ kind: 'phrase', text: `“${hit[0]}” reads as ${name}` });
  }
  if (f.ask > 0 && !moneyIn(text).includes(f.ask)) issues.push({ kind: 'missing_amount', text: `The message does not mention ${inr(f.ask)}` });
  for (const i of f.items ?? []) if (!moneyIn(m.body).includes(i.amount)) issues.push({ kind: 'missing_amount', text: `The message does not mention ${inr(i.amount)} (${i.what})` });
  if (f.ask > 0 && !m.body.includes(LINK)) issues.push({ kind: 'missing_amount', text: 'The payment link was removed' });
  if (m.body.length > 1500) issues.push({ kind: 'length', text: 'The message is longer than 1,500 characters' });
  return dedupe(issues);
}

const dedupe = (xs: DraftIssue[]): DraftIssue[] => xs.filter((x, i) => xs.findIndex((y) => y.text === x.text) === i);
/** Long reasons, reasons with figures and words that a message may not use stay out of the plain template. */
export const plainReason = (r: string | null | undefined): string | null => (r && r.length <= 60 && !/\d/.test(r) && !BANNED.some(([re]) => re.test(r)) ? r.replace(/\.$/, '') : null);
const shortReason = (f: DraftFacts): string => { const r = plainReason(f.deduction?.reason); return r ? ` for this reason: ${r}` : ''; };
