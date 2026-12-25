import { describe, expect, it } from 'vitest';
import { RulesLlm } from '../../source-code/src/adapters/llm-rules.ts';
import { canAskFor, totalOf } from '../../source-code/src/core/explain.ts';
import { payable } from '../../source-code/src/core/planner.ts';
import { rupees, sum, type Paise } from '../../source-code/src/core/money.ts';
import { addDays, dayOf } from '../../source-code/src/core/dates.ts';
import type { ShortCase, SourceDoc } from '../../source-code/src/core/types.ts';
import { blank, credit } from './setup.ts';

/**
 * Cases with several reasons at once, where the true split is known from the start. Payments of any size arrive in any
 * order, sometimes with a note. The true tax never changes, so anything above it that is called tax is a mistake.
 */
const WALKS = 240;
const STEPS = 14;
const ID = 'case_pay_nimbus';

function dice(n: number) {
  let a = n * 7919;
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, pick: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!, chance: (p: number) => next() < p };
}

async function walk(n: number) {
  const d = dice(n);
  // Invoice 0142: fee ₹2,00,000 and GST ₹36,000.
  const rate = d.pick([0, 1, 2, 5, 10]);
  const tax = rate * 2000;
  const deposit = d.pick([0, 0, 10000, 16000, 20000, 36000]);
  const dated = d.chance(0.7);
  const penalty = d.pick([0, 0, 5000, 12000]);
  const gst = d.chance(0.7);
  const advance = d.pick([0, 0, 0, 25000]);
  const say = (x: number) => x.toLocaleString('en-IN');
  const text = [
    rate ? `TDS @ ${rate}% cut, Rs ${say(tax)}.` : '', deposit ? `Retention deposit of Rs ${say(deposit)} is kept${dated ? ' until 15 January 2027' : ''}.` : '',
    penalty ? `Penalty of Rs ${say(penalty)} deducted.` : '', gst ? 'GST is on hold until it shows in our 2B.' : '', advance ? `Less: advance paid Rs ${say(advance)}` : '',
  ].filter(Boolean).join('\n');
  const gap = tax + deposit + penalty + (gst ? 36000 : 0) + advance;
  if (!gap) return null;
  const doc: SourceDoc = { id: 'd1', clientId: 'nimbus', kind: 'payment_advice', title: 'Payment advice', from: 'Priya', date: '2026-12-16', text };
  const w = blank(new RulesLlm(), { docs: [doc] });
  await w.pay('e0', credit('nimbus', 236000 - gap, ['0142']));
  const get = async (): Promise<ShortCase> => (await w.store.getCase(ID))!;
  const trail = [text.replaceAll('\n', ' | ')];
  const explained = !(await get()).parts.some((p) => p.answer === 'unclear');
  let let_go: Paise = 0;

  const check = async () => {
    const c = await get();
    const why = `walk ${n}\n${trail.join('\n')}\n${JSON.stringify(c.parts.map((p) => [p.id, p.answer, p.amount / 100, !!p.contested]))} gap ${c.gap / 100} ${c.state}`;
    if (explained) expect(totalOf(c.parts, 'tax_credit'), `Something that is not tax was called tax. ${why}`).toBeLessThanOrEqual(rupees(tax));
    let_go = totalOf(c.parts, 'accepted');
    if (c.outcome) {
      if (explained && c.outcome.kind !== 'closed_by_merchant') expect(c.gap, `Closed with money still owed. ${why}`).toBeLessThanOrEqual(rupees(tax) + let_go + 100);
      return c;
    }
    expect(sum(c.parts.map((p) => p.amount)), `The reasons do not add up to the gap. ${why}`).toBe(c.gap);
    expect(new Set(c.parts.map((p) => p.id)).size, `Two parts share an id. ${why}`).toBe(c.parts.length);
    if (c.draft) {
      const today = dayOf(w.clock.now());
      const due = c.parts.filter((p) => canAskFor(p) && !(p.dueOn && p.dueOn > today));
      expect(c.draft.issues, why).toEqual([]);
      expect(c.draft.amount, `Asked for money that is not due. ${why}`).toBeLessThanOrEqual(sum(due.map(payable)));
      if (c.draft.facts.items) expect(sum(c.draft.facts.items.map((i) => i.amount)), why).toBe(c.draft.amount);
      if (c.draft.amount) expect(c.gap - c.draft.amount, `Asked for tax. ${why}`).toBeGreaterThanOrEqual(explained ? rupees(tax) : 0);
    }
    for (const p of c.parts) expect(p.title, why).not.toMatch(/rest of rest of/i);
    return c;
  };

  await check();
  for (let i = 0; i < STEPS; i++) {
    const c = await get();
    if (c.outcome) break;
    const today = dayOf(w.clock.now());
    const open = c.parts.filter((p) => p.answer !== 'tax_credit' && p.answer !== 'accepted');
    const cuts = c.parts.filter((p) => p.answer === 'your_call');
    const roll = d.next();
    if (roll < 0.4 && open.length) {
      const one = d.pick(open);
      const amount = d.pick([one.amount, one.amount, Math.round(sum(open.map((p) => p.amount)) * d.next() / 100) * 100, rupees(d.pick([1000, 5000, 20000]))]);
      if (amount < 100) continue;
      const note = d.pick([undefined, undefined, 'Paid towards retention deposit.', 'GST released.', 'Balance payment']);
      trail.push(`pays ${amount / 100} ${note ?? ''}`);
      await w.pay(`e${i + 1}`, { ...credit('nimbus', 0, ['0142'], `p${i + 1}`), amount, receivedAt: w.clock.now(), ...(note ? { note } : {}) });
    } else if (roll < 0.6 && cuts.length) {
      const cut = d.pick(cuts);
      const choice = d.pick(['accept', 'contest', 'settle'] as const);
      trail.push(`${choice} ${cut.id}`);
      if (choice === 'settle') await w.service.settle(ID, Math.round(cut.amount / 200) * 100, w.as('owner'), cut.id);
      else await w.service.decide(ID, choice, w.as('owner'), d.chance(0.7) ? cut.id : undefined);
    } else if (roll < 0.75) { trail.push('approve'); await w.service.approve(ID, c.version, w.as('accounts')); }
    else if (roll < 0.85) {
      const text = d.pick(['The last payment was for the retention deposit.', 'We do not agree. This is not payable.', 'Will pay in the next run.', 'This was deducted as TDS.', 'Please share the ARN.']);
      trail.push(`reply: ${text}`);
      await w.clientReplies({ ...doc, id: `r${i}`, kind: 'email', title: 'Reply', date: today, text });
    } else { const day = addDays(today, d.pick([1, 3, 6, 20])); trail.push(`now ${day}`); await w.moveTo(day); }
    await check();
  }
  return (await get()).outcome?.kind ?? 'open';
}

describe('several reasons and several payments', () => {
  it.each(Array.from({ length: 4 }, (_, i) => i))('never loses, repeats or renames money, part %i', async (part) => {
    const ends: (string | null)[] = [];
    for (let n = part * (WALKS / 4); n < (part + 1) * (WALKS / 4); n++) ends.push(await walk(n + 1));
    expect(ends.filter((e) => e === 'recovered').length).toBeGreaterThan(5); // Otherwise the walks proved nothing.
  }, 60_000);
});
