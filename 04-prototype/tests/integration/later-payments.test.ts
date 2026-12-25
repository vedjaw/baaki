import { describe, expect, it } from 'vitest';
import { RulesLlm } from '../../source-code/src/adapters/llm-rules.ts';
import type { Llm, PaidInput } from '../../source-code/src/agent/ports.ts';
import type { PaidOutput } from '../../source-code/src/agent/job-paid.ts';
import type { World } from '../../source-code/src/demo/world.ts';
import { execute, type Command } from '../../source-code/src/agent/commands.ts';
import { rupees } from '../../source-code/src/core/money.ts';
import type { ShortCase, SourceDoc } from '../../source-code/src/core/types.ts';
import { blank, credit, shape } from './setup.ts';

/** What happens after the first explanation: a second payment, several reasons at once, and an advance. */
const ID = 'case_pay_nimbus';
const doc = (text: string, x: Partial<SourceDoc> = {}): SourceDoc => ({ id: 'd1', clientId: 'nimbus', kind: 'payment_advice', title: 'Payment advice', from: 'Priya, Nimbus Retail Pvt Ltd', date: '2026-12-16', text, ...x });

/** The keyword reader, with the reading of payment notes replaced by a fixed answer where a test needs one. */
class Reader extends RulesLlm {
  seen: PaidInput[] = [];
  constructor(private readonly answer?: (i: PaidInput) => PaidOutput) { super(); }
  override async readPaid(i: PaidInput) { this.seen.push(i); return this.answer ? this.answer(i) : super.readPaid(i); }
}

/** Invoice 0142: fee ₹2,00,000, GST ₹36,000. The firm's filing has been visible since 14 December. */
async function open(received: number, docs: SourceDoc[], llm: Llm = new RulesLlm(), before?: (w: World) => Promise<void>) {
  const w = blank(llm, { docs });
  await before?.(w);
  await w.pay('e1', credit('nimbus', received, ['0142']));
  let n = 0;
  return {
    w,
    get: async () => (await w.store.getCase(ID))!,
    approve: async () => w.service.approve(ID, (await w.store.getCase(ID))!.version, w.as('accounts')),
    pays: (amount: number, note?: string) => w.pay(`e_${++n}`, { ...credit('nimbus', amount, ['0142'], `later_${n}`), receivedAt: w.clock.now(), ...(note ? { note } : {}) }),
    writes: (text: string) => w.clientReplies(doc(text, { id: `reply_${++n}`, kind: 'email', title: 'Reply', date: w.clock.now().slice(0, 10) })),
    does: (cmd: Record<string, unknown>, role: 'owner' | 'accounts' = 'owner') => execute(w.service, { caseId: ID, ...cmd } as Command, w.as(role)),
  };
}
const said = (c: ShortCase) => c.timeline.map((t) => t.text).join('\n');

/** 2% tax, 8% deposit until January and all the GST. Tax and deposit together look exactly like 10% tax. */
const THREE = [doc('TDS @ 2% cut, Rs 4,000.\nRetention deposit of Rs 16,000 is kept until 15 January 2027.\nGST is on hold until it shows in our 2B.')];
const usually = (rate: number) => async (w: World) => w.store.putHabits([{ id: `nimbus:tds:${rate}:false`, clientId: 'nimbus', kind: 'tds_rate', rate, onTotal: false, times: 3, lastSeen: '2026-11-01' }]);

describe('fault 1: a known deposit is never called tax', () => {
  it.each([['no history', undefined], ['a client that usually cuts 10%', usually(10)]] as const)('keeps the deposit after the GST is paid, with %s', async (_n, before) => {
    const k = await open(180000, THREE, new RulesLlm(), before);
    expect(shape((await k.get()).parts)).toEqual([['tds', 4000], ['gst_hold', 36000], ['security_held', 16000]]);
    await k.approve(); await k.pays(36000);
    const c = await k.get();
    expect(shape(c.parts)).toEqual([['tds', 4000], ['security_held', 16000]]);
    expect(c).toMatchObject({ state: 'waiting', outcome: null, waitingFor: { what: 'due_date', until: '2027-01-15' } });
  });
  it('asks for the deposit on its date, as a first request and not as a reminder, and then closes', async () => {
    const k = await open(180000, THREE);
    await k.approve(); await k.pays(36000);
    await k.w.moveTo('2027-01-14'); expect((await k.get()).draft).toBeNull();
    await k.w.moveTo('2027-01-15');
    expect((await k.get()).draft).toMatchObject({ kind: 'send_request', amount: rupees(16000), issues: [] });
    await k.approve(); await k.pays(16000);
    expect(await k.get()).toMatchObject({ state: 'closed', recovered: rupees(52000), outcome: { kind: 'recovered' } });
  });
  it('still recognises tax when nothing else was known about the money', async () => {
    const k = await open(100000, []);
    expect((await k.get()).parts.at(-1)).toMatchObject({ answer: 'unclear' });
    await k.pays(116000);
    const c = await k.get();
    expect(shape(c.parts)).toEqual([['tds', 20000]]);
    expect(c).toMatchObject({ confidence: 'likely', state: 'ready', next: { kind: 'record_tax' } });
  });
});

describe('fault 2: a part payment goes to the right money', () => {
  it('matches an exact amount, so the deposit is not asked for again', async () => {
    const k = await open(180000, THREE);
    await k.approve(); await k.pays(16000);
    const c = await k.get();
    expect(shape(c.parts)).toEqual([['tds', 4000], ['gst_hold', 36000]]);
    expect(c.draft).toMatchObject({ kind: 'follow_up', amount: rupees(36000) });
    expect(said(c)).toMatch(/Counted ₹16,000 towards “Held as security”\. The amount matches exactly\./);
  });
  it('otherwise pays off what is already due, and leaves the deposit for its date', async () => {
    const k = await open(180000, THREE);
    await k.approve(); await k.pays(30000);
    const c = await k.get();
    expect(shape(c.parts)).toEqual([['tds', 4000], ['gst_hold', 6000], ['security_held', 16000]]);
    expect(c.draft).toMatchObject({ kind: 'follow_up', amount: rupees(6000) });
    expect(c.notes.join()).toMatch(/did not say what this ₹30,000 was for/);
  });
  it('counts a payment that matches two amounts towards the one that is due', async () => {
    const k = await open(160000, [doc('TDS @ 2% cut, Rs 4,000.\nRetention deposit of Rs 36,000 is kept until 15 January 2027.\nGST is on hold until it shows in our 2B.')]);
    await k.approve(); await k.pays(36000);
    expect(shape((await k.get()).parts)).toEqual([['tds', 4000], ['security_held', 36000]]);
  });
  it('knows the tax on a missed invoice even when a deposit is still open', async () => {
    const w = blank(new RulesLlm(), { docs: [doc('Bills 0131 and 0134 paid after TDS @ 2%.\nKS/26-27/0137 is not included in this payment.\nRetention deposit of Rs 5,000 is kept until 15 January 2027.', { clientId: 'meridian' })] });
    await w.pay('e1', credit('meridian', 116800, ['0131', '0134', '0137'], 'm'));
    const c = async () => (await w.store.getCase('case_m'))!;
    expect(shape((await c()).parts)).toEqual([['tds', 2100], ['security_held', 5000], ['invoice_missed', 64900]]);
    await w.pay('e2', { ...credit('meridian', 63800, ['0137'], 'm2'), receivedAt: w.clock.now() });
    expect(shape((await c()).parts)).toEqual([['tds', 3200], ['security_held', 5000]]);
    expect(await c()).toMatchObject({ state: 'waiting', waitingFor: { until: '2027-01-15' } });
  });
  it('asks only for what is left after tax when a missed invoice is part-paid', async () => {
    const w = blank(new RulesLlm(), { docs: [doc('Bills 0131 and 0134 paid after TDS @ 2%.\nKS/26-27/0137 is not included in this payment.', { clientId: 'meridian' })] });
    await w.pay('e1', credit('meridian', 121800, ['0131', '0134', '0137'], 'm'));
    await w.pay('e2', { ...credit('meridian', 30000, ['0137'], 'm2'), receivedAt: w.clock.now() });
    expect((await w.store.getCase('case_m'))!.draft!.amount).toBe(rupees(33800));
    await w.pay('e3', { ...credit('meridian', 33800, ['0137'], 'm3'), receivedAt: w.clock.now() });
    expect((await w.store.getCase('case_m'))!).toMatchObject({ state: 'closed', recovered: rupees(63800) });
  });
});

describe('fault 3: what the client says about a payment is used', () => {
  const deposit = (quote: string) => (i: PaidInput): PaidOutput => ({ advances: [], payment_is_for: [{ id: i.open_amounts.find((a) => a.type === 'security_held')!.id, source_id: i.documents.find((d) => d.text.includes(quote))!.id, quote }] });
  it('follows the note that came with the payment', async () => {
    const llm = new Reader(deposit('part of the retention deposit'));
    const k = await open(180000, THREE, llm);
    await k.approve(); await k.pays(10000, 'This is part of the retention deposit. GST stays on hold.');
    const c = await k.get();
    expect(shape(c.parts)).toEqual([['tds', 4000], ['gst_hold', 36000], ['security_held', 6000]]);
    expect(c.timeline.find((t) => /The client said what it was for/.test(t.text))!.quote).toBe('part of the retention deposit');
    expect(llm.seen[0]).toMatchObject({ payment: { amount: '₹10,000' }, open_amounts: [{ type: 'gst_hold', amount: '₹36,000' }, { type: 'security_held', amount: '₹16,000' }] });
  });
  it('corrects the count when the client explains it afterwards', async () => {
    const k = await open(180000, THREE, new Reader(deposit('was for the retention deposit')));
    await k.approve(); await k.pays(10000);
    expect(shape((await k.get()).parts)).toEqual([['tds', 4000], ['gst_hold', 26000], ['security_held', 16000]]);
    await k.writes('The Rs 10,000 was for the retention deposit.');
    expect(shape((await k.get()).parts)).toEqual([['tds', 4000], ['gst_hold', 36000], ['security_held', 6000]]);
  });
  it('ignores an answer whose words are not in the note, or that names something that does not exist', async () => {
    for (const x of [{ id: 'security_0', source_id: 'nowhere', quote: 'This is the deposit' }, { id: 'made_up', source_id: 'payment_note', quote: 'Payment from Nimbus' }]) {
      const k = await open(180000, THREE, new Reader(() => ({ advances: [], payment_is_for: [x] })));
      await k.pays(10000, 'Payment from Nimbus');
      expect(shape((await k.get()).parts)).toEqual([['tds', 4000], ['gst_hold', 26000], ['security_held', 16000]]);
    }
  });
  it('reads a plain note with keywords when Claude is down, and does not guess from a mixed one', async () => {
    const plain = await open(180000, THREE); await plain.pays(10000, 'Paid towards retention deposit.');
    expect(shape((await plain.get()).parts).at(-1)).toEqual(['security_held', 6000]);
    const mixed = await open(180000, THREE); await mixed.pays(10000, 'GST is still on hold, deposit will follow.');
    expect(shape((await mixed.get()).parts).at(-1)).toEqual(['security_held', 16000]);
  });
  it('does not call the model when there is only one thing the money can be for', async () => {
    const llm = new Reader();
    const k = await open(180000, [doc('TDS @ 10% cut, Rs 20,000.\nGST is on hold until it shows in our 2B.')], llm);
    await k.pays(10000, 'Part payment');
    expect(llm.seen).toEqual([]);
  });
});

const TWO_CUTS = [doc('TDS @ 10% cut, Rs 20,000.\nPenalty of Rs 5,000 for late delivery deducted.\nDiscount of Rs 12,000 taken as per policy.')];
describe('fault 4: two deductions can be decided one by one', () => {
  const two = async () => { const k = await open(199000, TWO_CUTS); const [a, b] = (await k.get()).parts.filter((p) => p.answer === 'your_call'); return { k, a: a!, b: b! }; };
  it('accepts one and contests the other', async () => {
    const { k, a, b } = await two();
    expect([a.amount, b.amount]).toEqual([rupees(5000), rupees(12000)]);
    expect(await k.does({ type: 'decide', choice: 'accept', partId: a.id }, 'accounts')).toMatchObject({ ok: true });
    expect(await k.get()).toMatchObject({ state: 'decide', next: { kind: 'merchant_decides', title: 'Decide on ₹12,000' } });
    await k.does({ type: 'decide', choice: 'contest', partId: b.id });
    const c = await k.get();
    expect(c.draft).toMatchObject({ kind: 'contest', amount: rupees(12000), issues: [] });
    expect(c.draft!.body).not.toMatch(/5,000|17,000/);
    expect(c.parts.map((p) => p.answer)).toEqual(['tax_credit', 'accepted', 'your_call']);
  });
  it('never asks for the one that is still undecided', async () => {
    const { k, a } = await two();
    await k.does({ type: 'decide', choice: 'contest', partId: a.id });
    expect(await k.get()).toMatchObject({ state: 'decide', draft: null });
  });
  it('contests both in one message that names each amount', async () => {
    const { k } = await two();
    await k.does({ type: 'decide', choice: 'contest' });
    const { draft } = await k.get();
    expect(draft).toMatchObject({ amount: rupees(17000), issues: [] });
    for (const x of ['₹5,000', '₹12,000', '₹17,000']) expect(draft!.body).toContain(x);
    expect((await k.approve()).ok).toBe(true);
  });
  it('agrees on part of one, and leaves the other alone', async () => {
    const { k, a, b } = await two();
    expect(await k.does({ type: 'settle', collect: rupees(4000) })).toMatchObject({ ok: false });
    expect(await k.does({ type: 'settle', collect: rupees(4000), partId: b.id })).toMatchObject({ ok: true });
    const c = await k.get();
    expect(c.parts.map((p) => [p.answer, p.amount / 100])).toEqual([['tax_credit', 20000], ['your_call', 5000], ['yours', 4000], ['accepted', 8000]]);
    expect(c.state).toBe('decide');
    await k.does({ type: 'decide', choice: 'accept', partId: a.id });
    expect((await k.get()).draft).toMatchObject({ amount: rupees(4000) });
  });
  it('keeps the owner limit across separate decisions', async () => {
    const { k, a, b } = await two();
    await k.does({ type: 'decide', choice: 'accept', partId: a.id }, 'accounts');
    expect(await k.does({ type: 'decide', choice: 'accept', partId: b.id }, 'accounts')).toMatchObject({ ok: false, reason: 'forbidden' });
  });
  it('keeps them apart when the client disputes both', async () => {
    const { k } = await two();
    await k.does({ type: 'decide', choice: 'contest' }); await k.approve();
    await k.writes('We do not agree. Both amounts are not payable.');
    const c = await k.get();
    expect(c.state).toBe('decide');
    expect(c.parts.filter((p) => p.answer === 'your_call').map((p) => [p.amount / 100, !!p.contested])).toEqual([[5000, false], [12000, false]]);
  });
});

const ADVANCE = [doc('TDS @ 10% cut, Rs 20,000.\nLess: advance paid on 02.11.2026 50,000.00\nNet paid 1,66,000.')];
describe('fault 5: an advance has its own reason', () => {
  it('names it, quotes the document and asks the merchant to check it', async () => {
    const c = await (await open(166000, ADVANCE)).get();
    expect(shape(c.parts)).toEqual([['tds', 20000], ['deduction', 50000]]);
    expect(c.parts[1]).toMatchObject({ advance: true, answer: 'your_call', title: 'Paid in advance' });
    expect(c.parts[1]!.evidence![0]!.quote).toMatch(/advance paid/);
    expect(c).toMatchObject({ state: 'decide', draft: null, next: { kind: 'merchant_decides', title: 'Check the ₹50,000 advance' } });
  });
  it('counts it as received once the merchant confirms it, and loses nothing', async () => {
    const k = await open(166000, ADVANCE);
    expect(await k.does({ type: 'decide', choice: 'accept', partId: 'advance_0' }, 'accounts')).toMatchObject({ ok: true });
    const c = await k.get();
    expect(shape(c.parts)).toEqual([['tds', 20000]]);
    expect(c).toMatchObject({ received: rupees(216000), gap: rupees(20000), recovered: 0 });
    expect(c.parts.some((p) => p.answer === 'accepted')).toBe(false);
  });
  it('asks the client for the payment details when the merchant cannot find it', async () => {
    const k = await open(166000, ADVANCE);
    await k.does({ type: 'decide', choice: 'contest', partId: 'advance_0' });
    const c = await k.get();
    expect(c.draft).toMatchObject({ kind: 'ask_question', amount: 0, issues: [] });
    expect(c.draft!.body).toMatch(/advance of ₹50,000/);
    expect((await k.approve()).ok).toBe(true);
  });
  it('lets the merchant say that it is a deduction and not an advance', async () => {
    const k = await open(166000, ADVANCE);
    expect(await k.does({ type: 'correct', partId: 'advance_0', cause: 'deduction' })).toMatchObject({ ok: true });
    const c = await k.get();
    expect(c.parts.some((p) => p.advance)).toBe(false);
    expect(c).toMatchObject({ received: rupees(166000), next: { title: 'Decide on ₹50,000' } });
  });
  it('does not mistake an early payment discount for an advance', async () => {
    const c = await (await open(166000, [doc('TDS @ 10% cut, Rs 20,000.\nDiscount of Rs 50,000 taken for payment in advance.')])).get();
    expect(shape(c.parts)).toEqual([['tds', 20000], ['deduction', 50000]]);
  });
  it('lets the merchant choose it as the reason for unclear money', async () => {
    const k = await open(190000, []);
    const { id } = (await k.get()).parts.find((p) => p.answer === 'unclear')!;
    expect(await k.does({ type: 'correct', partId: id, cause: 'advance' })).toMatchObject({ ok: true });
    expect(await k.get()).toMatchObject({ state: 'closed', recovered: 0, received: rupees(236000) });
  });
});

describe('fault 6: a message about several amounts names each one', () => {
  it('sends proof for the GST and lists the deposit separately', async () => {
    const k = await open(180000, [doc('TDS @ 2% cut, Rs 4,000.\nRetention deposit of Rs 16,000 was kept until 10 December 2026.\nGST is on hold until it shows in our 2B.')]);
    const { draft } = await k.get();
    expect(draft).toMatchObject({ kind: 'send_proof', amount: rupees(52000), issues: [], writtenBy: 'template' });
    expect(draft!.body).toMatch(/GST[^\n]*₹36,000/); expect(draft!.body).toMatch(/(deposit|security)[^\n]*₹16,000/i);
    expect(draft!.body).not.toMatch(/₹52,000 is the GST/); expect(draft!.subject).not.toMatch(/GST of ₹52,000/);
  });
  it('rejects wording that leaves out one of the amounts', async () => {
    const lazy = new RulesLlm(); lazy.writeMessage = async () => ({ subject: 'KS/26-27/0142', body: 'Hi Priya,\n\nPlease pay ₹52,000.\n[payment link]' });
    const k = await open(180000, [doc('TDS @ 2% cut, Rs 4,000.\nRetention deposit of Rs 16,000 was kept until 10 December 2026.\nGST is on hold until it shows in our 2B.')], lazy);
    expect((await k.w.store.log()).find((e) => e.action === 'draft.rejected')!.detail).toMatchObject({ why: expect.stringMatching(/does not mention ₹/) });
  });
  it('asks only about the deposit that has no date', async () => {
    const k = await open(196000, [doc('TDS @ 2% cut, Rs 4,000.\nRetention deposit of Rs 16,000 is kept until 15 January 2027.'), doc('A security amount of Rs 20,000 is held as well.', { id: 'd2', kind: 'email' })]);
    const c = await k.get();
    expect(shape(c.parts)).toEqual([['tds', 4000], ['security_held', 16000], ['security_held', 20000]]);
    expect(c.draft).toMatchObject({ kind: 'ask_question', issues: [] });
    expect(c.draft!.body).toContain('₹20,000'); expect(c.draft!.body).not.toContain('₹16,000');
  });
  it('does not let a standing rule send a message that asks for more than GST', async () => {
    const k = await open(180000, [doc('TDS @ 2% cut, Rs 4,000.\nRetention deposit of Rs 16,000 was kept until 10 December 2026.\nGST is on hold until it shows in our 2B.')], new RulesLlm(),
      async (w) => w.store.putRules([{ id: 'r', clientId: 'nimbus', kind: 'send_proof_on_14th', status: 'on', basis: '', changedBy: 'Rohan Iyer' }]));
    expect(await k.get()).toMatchObject({ state: 'ready', sent: [] });
  });
});

describe('faults 7 and 8: the words on the screen', () => {
  it('says "Rest of" once, and counts everything that has arrived', async () => {
    const k = await open(180000, [doc('TDS @ 10% cut, Rs 20,000.\nGST is on hold until it shows in our 2B.')]);
    await k.approve(); await k.pays(10000); await k.pays(10000);
    expect((await k.get()).parts[1]).toMatchObject({ title: 'Rest of GST held back', why: '₹20,000 of this has arrived.', amount: rupees(16000) });
  });
  it('records how much came through a link', async () => {
    const k = await open(180000, [doc('TDS @ 10% cut, Rs 20,000.\nGST is on hold until it shows in our 2B.')]);
    await k.approve();
    await k.w.clientPays(ID, rupees(30000));
    expect((await k.get()).links[0]).toMatchObject({ amount: rupees(36000), paid: rupees(30000), status: 'paid' });
  });
});
