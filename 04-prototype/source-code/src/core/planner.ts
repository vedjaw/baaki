import type { Confidence, Filing, GapPart, NextStep } from './types.ts';
import { inr, sum } from './money.ts';
import { longDay, nextReturn, shortDay, visibleIn2bOn, type Day } from './dates.ts';
import { canAskFor, documentsDisagree, totalOf } from './explain.ts';

export interface PlanInput {
  client: string;
  parts: GapPart[];
  confidence: Confidence;
  /** Filing status for the invoices whose GST is held. */
  filings: Filing[];
  today: Day;
  /** Parts that the client already has a message about, by id. */
  asked?: string[];
  /** Set when the client asked for something we hold, such as the filing proof. */
  clientAsked?: boolean;
}

/** Picks exactly one next step. The order below is the product's judgement, written down. */
export function planNext(p: PlanInput): NextStep {
  const { parts, client, today } = p;
  const decide = parts.filter((x) => x.answer === 'your_call' && !x.contested);
  const asked = (x: GapPart) => !!p.asked?.includes(x.id);
  const ids = (xs: GapPart[]) => xs.map((x) => x.id);
  const yours = parts.filter((x) => x.answer === 'yours');
  const unclear = totalOf(parts, 'unclear');
  const hold = yours.find((x) => x.cause === 'gst_hold');

  // 1. A commercial deduction is a relationship decision. The agent stops here.
  if (decide.length) {
    const amount = inr(sum(decide.map((x) => x.amount)));
    const advances = decide.filter((x) => x.advance).length;
    const base = { kind: 'merchant_decides' as const, amount: 0, about: ids(decide) };
    if (advances === decide.length) return { ...base, title: `Check the ${amount} advance`, reason: `${client} says you already have this money. Only your own records can show it.` };
    return {
      ...base, title: `Decide on ${amount}`,
      reason: decide.length > 1 ? 'You can decide on each amount separately. Baaki will not guess what they are worth to you.' : `${client} cut this on purpose. Baaki will not guess what it is worth to you.`,
    };
  }

  // The merchant could not find an advance, so nothing else is sure until the client has given the details.
  const missing = parts.filter((x) => x.advance && x.answer === 'your_call');
  if (missing.some((x) => !asked(x)))
    return { kind: 'ask_question', amount: 0, about: ids(missing), title: `Ask ${client} for the details of the ${inr(sum(missing.map((x) => x.amount)))} advance`, reason: 'You could not find it in your records.' };

  // 2. Never ask a client to release GST that our own filing is holding up.
  if (hold) {
    const bad = p.filings.find((f) => f.status !== 'filed' && f.status !== 'in_next_return');
    if (bad) return fixFiling(bad, client, hold.amount, today);
    const missedIt = p.filings.find((f) => f.status === 'in_next_return' && visible(f) <= today);
    if (missedIt) return { kind: 'fix_filing', amount: 0, title: 'Check that the correction was filed', reason: `It was due in your ${missedIt.period} return. Baaki will not claim a filing it cannot see.` };
  }

  // 3. Ask for what is due now. Money that is due later waits for its date.
  const later = (x: GapPart): Day | null => { const day = dueFrom(x, p.filings); return day && day > today ? day : null; };
  const undated = yours.filter((x) => x.cause === 'security_held' && !x.dueOn);
  const now = [...yours.filter((x) => later(x) === null && !undated.includes(x)), ...parts.filter((x) => x.answer === 'your_call' && canAskFor(x))];

  if (now.length) {
    const amount = sum(now.map(payable));
    const first = now[0]!;
    const about = ids(now);
    if (p.clientAsked) return { about, kind: 'answer_client', amount, title: `Send what ${client} asked for`, reason: 'They need a document before they can pay.' };
    if (first.cause === 'deduction' && first.answer === 'yours' && now.length === 1) return { about, kind: 'send_request', amount, title: `Confirm ${inr(amount)} with ${client}`, reason: 'You agreed to this amount.' };
    // The client must hear once, politely, that the merchant sees a deduction differently.
    if (now.some((x) => x.answer === 'your_call' && !asked(x)))
      return { about, kind: 'contest', amount, title: `Ask ${client} to reconsider ${inr(amount)}`, reason: now.length > 1 ? 'You chose to contest this. One message covers everything that is open.' : 'You chose to contest this deduction.' };
    // Proof of filing has to go out the first time GST is asked for, even if the client already has a message about something else.
    const proofFirst = !!hold && now.includes(hold) && !asked(hold);
    if (now.some(asked) && !proofFirst) return { about, kind: 'follow_up', amount, title: `Ask for the remaining ${inr(amount)}`, reason: `${client} already has your first message and the documents.` };
    if (hold && now.includes(hold))
      return {
        about, kind: 'send_proof', amount,
        title: `Send filing proof and ask for ${inr(amount)}`,
        reason: `The invoice has been available to ${client} since ${shortDay(dueFrom(hold, p.filings)!)}. The reason to hold the ${now.length > 1 ? 'GST' : 'money'} has gone.${now.length > 1 ? ' One message covers everything that is due.' : ''}`,
      };
    return {
      about, kind: 'send_request', amount,
      title: now.length === 1 && first.cause === 'invoice_missed' && first.invoiceNumbers ? `Point out the missed invoice and ask for ${inr(amount)}` : `Ask ${client} for ${inr(amount)}`,
      reason: now.length > 1 ? 'One message covers everything that is due.'
        : first.cause === 'tds_on_gst' ? 'A correction is easiest before the client deposits the tax with the government.'
        : first.cause === 'security_held' ? 'The agreed release date has come.'
        : first.cause === 'invoice_missed' ? 'It looks like an oversight, not a refusal.' : 'Nothing in the documents explains why this was left out.',
    };
  }

  if (undated.length)
    return { kind: 'ask_question', amount: 0, about: ids(undated), title: 'Ask when the security will be released', reason: 'The documents do not give a date.' };

  const next = yours.map((x) => ({ x, on: later(x) })).filter((d): d is { x: GapPart; on: Day } => d.on !== null).sort((a, b) => (a.on < b.on ? -1 : 1))[0];
  if (next) {
    const correcting = p.filings.find((f) => f.status === 'in_next_return');
    return {
      kind: 'wait', amount: 0, until: next.on, about: [next.x.id],
      title: `Wait until ${longDay(next.on)}`,
      reason: next.x.cause !== 'gst_hold' ? `${client} agreed to pay on this date. Baaki will prepare the request then.`
        : correcting ? `This invoice goes in your ${correcting.period} return. ${client} can see it from ${shortDay(next.on)}. Asking earlier would not help.`
        : `The invoice is filed. ${client} can see it from ${shortDay(next.on)}. Asking earlier would not help.`,
    };
  }

  // 4. Nothing is known about part of the gap.
  if (unclear > 0 && documentsDisagree(parts))
    return { kind: 'ask_question', amount: 0, title: `Ask ${client} which reason for ${inr(unclear)} is right`, reason: 'Their documents disagree. One clear question is better than a wrong claim.' };
  if (unclear > 0)
    return { kind: 'ask_question', amount: 0, title: `Ask ${client} what ${inr(unclear)} is for`, reason: 'One clear question is better than a wrong claim.' };

  if (missing.length)
    return { kind: 'merchant_decides', amount: 0, about: ids(missing), title: `Check the ${inr(sum(missing.map((x) => x.amount)))} advance`, reason: `${client} has not sent the payment details yet.` };

  // 5. Only tax is left.
  return {
    kind: 'record_tax', amount: 0,
    title: `Record ${inr(totalOf(parts, 'tax_credit'))} as tax credit`,
    reason: p.confidence === 'confirmed' ? 'The whole gap is tax. There is nothing to ask for.' : 'The amount matches a standard tax rate, but no document confirms it.',
  };
}

function fixFiling(f: Filing, client: string, amount: number, today: Day): NextStep {
  const base = { kind: 'fix_filing' as const, amount: 0 };
  const r = nextReturn(today);
  const when = `It can go in your ${r.period} return, due ${shortDay(r.dueOn)}.`;
  if (f.status === 'wrong_gstin')
    return { ...base, title: 'Correct your GST filing first', reason: `Invoice ${f.invoiceNumber} was filed against the wrong GSTIN, so ${client} cannot see it. Asking for ${inr(amount)} now would not work. ${when}` };
  if (f.status === 'not_filed')
    return { ...base, title: 'File this invoice first', reason: `Invoice ${f.invoiceNumber} is not in your GSTR-1 yet, so ${client} is right to wait. ${when}` };
  return { ...base, title: 'Check whether this invoice was filed', reason: 'Your filing status could not be read. Baaki will not claim a filing it cannot see.' };
}

/** The day from which the client can be asked for this money. Null when nobody has named a day, or our own filing is in the way. */
export function dueFrom(x: GapPart, filings: Filing[]): Day | null {
  if (x.cause === 'gst_hold' && filings.length) return filings.every((f) => f.status === 'filed' || f.status === 'in_next_return') ? latest(filings.map(visible)) : null;
  if (x.dueOn) return x.dueOn;
  return x.cause === 'security_held' ? null : FROM_THE_START;
}
const FROM_THE_START: Day = '0001-01-01';

/** What the client should actually pay: the amount after any tax they will cut on it. */
export const payable = (x: GapPart): number => x.amount - (x.expectedTax ?? 0);
const visible = (f: Filing): Day => visibleIn2bOn(f.filedOn ?? f.expectedOn!);
const latest = (days: Day[]): Day => [...days].sort().at(-1)!;
