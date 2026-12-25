import { describe, expect, it } from 'vitest';
import { planNext, type PlanInput } from '../../source-code/src/core/planner.ts';
import { checkMessage, LINK, template, type DraftFacts } from '../../source-code/src/core/drafts.ts';
import { canGiveUp, DEFAULT_CONTROLS, gate, type GateInput } from '../../source-code/src/core/policy.ts';
import { rupees } from '../../source-code/src/core/money.ts';
import type { Draft, Filing, StepKind } from '../../source-code/src/core/types.ts';
import { client, contact, part } from './helpers.ts';

const filed: Filing = { invoiceNumber: 'KS/26-27/0142', status: 'filed', period: 'November 2026', filedOn: '2026-12-10', reference: 'AA2911260042117' };
const tax = part({ cause: 'tds', answer: 'tax_credit', amount: rupees(20000) });
const hold = part({ cause: 'gst_hold', answer: 'yours', amount: rupees(36000) });
const plan = (p: Partial<PlanInput>) => planNext({ client: 'Nimbus', parts: [tax, hold], confidence: 'confirmed', filings: [filed], today: '2026-12-16', ...p });

describe('choosing the next step', () => {
  it('sends proof once the client can see the filing', () => expect(plan({})).toMatchObject({ kind: 'send_proof', amount: rupees(36000) }));
  it('waits until the 14th when the client cannot see it yet', () => expect(plan({ today: '2026-12-11' })).toMatchObject({ kind: 'wait', until: '2026-12-14', amount: 0 }));
  it('waits another month when the firm filed after the 11th', () => expect(plan({ filings: [{ ...filed, filedOn: '2026-12-13' }] })).toMatchObject({ kind: 'wait', until: '2027-01-14' }));
  it.each(['wrong_gstin', 'not_filed', 'unknown'] as const)('never asks the client when our filing is "%s"', (status) => expect(plan({ filings: [{ ...filed, status }] })).toMatchObject({ kind: 'fix_filing', amount: 0 }));
  it('waits for the next return once a correction is added, then checks that it was filed', () => {
    const fix: Filing = { invoiceNumber: 'KS/26-27/0142', status: 'in_next_return', period: 'December 2026', filedOn: null, reference: null, expectedOn: '2027-01-11' };
    expect(plan({ filings: [fix] })).toMatchObject({ kind: 'wait', until: '2027-01-14' });
    expect(plan({ filings: [fix], today: '2027-01-14' })).toMatchObject({ kind: 'fix_filing', amount: 0 });
  });
  it('follows up instead of repeating the proof', () => expect(plan({ asked: ['gst_hold'] })).toMatchObject({ kind: 'follow_up', amount: rupees(36000) }));
  it('answers a client who asked for a document', () => expect(plan({ asked: ['gst_hold'], clientAsked: true })).toMatchObject({ kind: 'answer_client', amount: rupees(36000) }));
  it('asks for a deduction only after the merchant contests it', () => {
    const parts = [tax, part({ cause: 'deduction', answer: 'your_call', amount: rupees(15000) })];
    expect(plan({ parts: parts.map((p) => ({ ...p, contested: true })) })).toMatchObject({ kind: 'contest', amount: rupees(15000) });
    expect(plan({ parts }).amount).toBe(0);
  });
  it('stops at a commercial deduction', () => expect(plan({ parts: [tax, part({ cause: 'deduction', answer: 'your_call', amount: rupees(15000) })] }).kind).toBe('merchant_decides'));
  it('waits for a security date, then asks', () => {
    const security = part({ cause: 'security_held', answer: 'yours', amount: rupees(20000), dueOn: '2027-01-04' });
    expect(plan({ parts: [tax, security], filings: [] })).toMatchObject({ kind: 'wait', until: '2027-01-04' });
    expect(plan({ parts: [tax, security], filings: [], today: '2027-01-04' })).toMatchObject({ kind: 'send_request', amount: rupees(20000) });
  });
  it('asks a question when part of the gap is unclear', () => expect(plan({ parts: [tax, part({ cause: 'unexplained', answer: 'unclear', amount: rupees(6400) })], filings: [] })).toMatchObject({ kind: 'ask_question', amount: 0 }));
  it('records tax when nothing else is left', () => expect(plan({ parts: [tax], filings: [] }).kind).toBe('record_tax'));
  it('asks for a missed invoice after the tax the client will cut', () => {
    const missed = part({ cause: 'invoice_missed', answer: 'yours', amount: rupees(64900), invoiceNumbers: ['KS/26-27/0137'], expectedTax: rupees(1100) });
    expect(plan({ parts: [tax, missed], filings: [] })).toMatchObject({ kind: 'send_request', amount: rupees(63800) });
  });
  it('never asks for tax money', () => { for (const today of ['2026-12-11', '2026-12-16', '2027-02-01']) expect(plan({ today }).amount).toBeLessThanOrEqual(rupees(36000)); });
});

const facts = (step: StepKind, x: Partial<DraftFacts> = {}): DraftFacts => ({
  step, firm: 'Kaveri Studio Pvt Ltd', sender: 'Asha Menon', client: 'Nimbus Retail Pvt Ltd', contact: 'Priya',
  invoices: [{ number: 'KS/26-27/0142', issuedOn: '2026-11-27', fee: rupees(200000), gst: rupees(36000), total: rupees(236000) }],
  received: rupees(180000), receivedOn: '2026-12-11', later: [], clientAsked: null, attachments: [], gap: rupees(56000), ask: rupees(36000), tax: [{ amount: rupees(20000), rate: 10, kind: 'income tax' }],
  proof: { filedOn: '2026-12-10', period: 'November 2026', reference: 'AA2911260042117', visibleOn: '2026-12-14' },
  missed: [], missedTax: null, excessTds: null, agreed: null, deduction: null, security: null, unclear: 0, promisedOn: null, today: '2026-12-16', ...x,
});

describe('message check', () => {
  const variants: [string, DraftFacts][] = [
    ['proof', facts('send_proof')],
    ['missed invoice', facts('send_request', { missed: ['KS/26-27/0137'], missedTax: { amount: rupees(1100), rate: 2 }, ask: rupees(63800), proof: null })],
    ['tax cut on GST', facts('send_request', { excessTds: { amount: rupees(1440), correct: rupees(8000), rate: 10 }, ask: rupees(1440), proof: null })],
    ['security', facts('send_request', { security: { amount: rupees(20000), dueOn: '2027-01-04' }, ask: rupees(20000), proof: null })],
    ['question', facts('ask_question', { unclear: rupees(6400), ask: 0, proof: null })],
    ['contest', facts('contest', { deduction: { amount: rupees(15000), reason: 'late delivery' }, ask: rupees(15000), proof: null })],
    ['follow-up', facts('follow_up', { promisedOn: '2026-12-18', proof: null })],
    ['part payment', facts('follow_up', { later: [{ amount: rupees(30000), on: '2026-12-18' }], ask: rupees(6000), proof: null })],
    ['settlement', facts('send_request', { agreed: { collect: rupees(7500), letGo: rupees(7500) }, ask: rupees(7500), proof: null })],
    ['answer', facts('answer_client', { clientAsked: 'Please send the ARN', attachments: ['GSTR-1 filing proof.pdf'] })],
  ];
  it.each(variants)('the %s template passes its own check', (_n, f) => expect(checkMessage(template(f), f)).toEqual([]));

  const f = facts('send_proof');
  const good = template(f);
  const tamper = (from: string, to: string) => checkMessage({ subject: good.subject, body: good.body.replace(from, to) }, f).map((i) => i.kind);
  it('catches a wrong amount', () => expect(tamper('₹20,000', '₹25,000')).toContain('figure'));
  it('catches a wrong date', () => expect(tamper('14 Dec 2026', '15 Dec 2026')).toContain('date'));
  it('catches an unknown invoice', () => expect(tamper('KS/26-27/0142', 'KS/26-27/0199')).toContain('invoice'));
  it.each(['AA29112600421127', 'AA2911260042118', 'aa2911260042118', 'AB2911260042117', '2911260042117', 'AA291126'])('catches a wrong filing reference: %s', (r) => expect(tamper('AA2911260042117', r)).toContain('reference'));
  it.each(['October 2026', 'December 2026', 'November 2025', 'Oct 2026', 'December'])('catches a wrong filing month: %s', (p) => expect(tamper('November 2026', p)).toContain('period'));
  it.each(['Nov 2026', 'November'])('accepts the right filing month written as %s', (p) => expect(tamper('November 2026', p)).toEqual([]));
  it('catches a filing reference when there is no filing', () => expect(checkMessage({ ...good, body: `${good.body}\nReference AA2911260042117` }, { ...f, proof: null }).map((i) => i.kind)).toContain('reference'));
  it('catches a removed link', () => expect(tamper(LINK, '')).toContain('missing_amount'));
  it.each(['We will take legal action.', 'Interest at 18% will apply.', 'Under MSMED rules you must pay.', 'This hold is illegal.', 'You must reverse the credit.'])('blocks "%s"', (s) => expect(checkMessage({ ...good, body: `${good.body}\n${s}` }, f).some((i) => i.kind === 'phrase')).toBe(true));
});

const draft: Draft = { version: 3, kind: 'send_proof', to: contact, subject: 's', body: 'b', amount: rupees(36000), attachments: [], writtenBy: 'claude', facts: facts('send_proof'), issues: [] };
const input = (x: Partial<GateInput> = {}): GateInput => ({
  controls: DEFAULT_CONTROLS, role: 'accounts', draft, approvedVersion: 3, client, lastContactAt: null, now: '2026-12-16T10:30:00+05:30',
  case: { version: 3, parts: [tax, hold], state: 'ready', sent: [], clientId: 'nimbus', lastReplyAt: null }, ...x,
});
const failed = (x: Partial<GateInput>) => gate(input(x)).checks.filter((c) => !c.ok).map((c) => c.id);

describe('who may give up money', () => {
  it.each([['owner', 50000, true], ['accounts', 10000, true], ['accounts', 10001, false], ['viewer', 1, false]] as const)('%s, ₹%i: %s', (role, amount, ok) => expect(canGiveUp(role, [], rupees(amount), DEFAULT_CONTROLS)).toBe(ok));
  it('counts what was already let go, so the limit cannot be passed in small steps', () => {
    const before = [{ ...hold, answer: 'accepted' as const, amount: rupees(9999) }];
    expect(canGiveUp('accounts', before, rupees(1), DEFAULT_CONTROLS)).toBe(true);
    expect(canGiveUp('accounts', before, rupees(2), DEFAULT_CONTROLS)).toBe(false);
    expect(canGiveUp('owner', before, rupees(50000), DEFAULT_CONTROLS)).toBe(true);
  });
});

describe('policy gate', () => {
  it('passes a clean message', () => expect(gate(input()).result).toBe('pass'));
  it('blocks when paused', () => expect(failed({ controls: { ...DEFAULT_CONTROLS, paused: true } })).toEqual(['paused']));
  it('blocks a viewer', () => expect(failed({ role: 'viewer' })).toEqual(['role']));
  it('blocks an out-of-date approval', () => expect(failed({ approvedVersion: 2 })).toEqual(['fresh']));
  it('blocks asking for more than is owed', () => expect(failed({ draft: { ...draft, amount: rupees(56000) } })).toEqual(['amount']));
  it('blocks the old amount after a part payment', () => expect(failed({ case: { ...input().case, parts: [tax, { ...hold, amount: rupees(6000) }] } })).toEqual(['amount']));
  it('never asks for a deduction the merchant has not contested', () => {
    const parts = [tax, part({ cause: 'deduction', answer: 'your_call', amount: rupees(36000) })];
    expect(failed({ case: { ...input().case, parts } })).toEqual(['amount']);
    expect(failed({ case: { ...input().case, parts: parts.map((p) => ({ ...p, contested: true })) } })).toEqual([]);
  });
  it('blocks an address that is not saved', () => expect(failed({ draft: { ...draft, to: { ...contact, email: 'someone@else.example' } } })).toEqual(['recipient']));
  it('blocks a client who asked not to be contacted', () => expect(failed({ controls: { ...DEFAULT_CONTROLS, blockedClients: ['nimbus'] } })).toEqual(['blocked']));
  it('blocks a message with a wrong figure', () => expect(failed({ draft: { ...draft, issues: [{ kind: 'figure', text: 'x' }] } })).toEqual(['facts']));
  it('delays a second message within 72 hours', () => expect(gate(input({ lastContactAt: '2026-12-15T10:30:00+05:30' }))).toMatchObject({ result: 'later' }));
  it('answers a client who wrote last without waiting', () => expect(gate(input({ lastContactAt: '2026-12-16T09:30:00+05:30', case: { ...input().case, lastReplyAt: '2026-12-16T10:00:00+05:30' } })).result).toBe('pass'));
  it('delays messages outside working hours', () => {
    const g = gate(input({ now: '2026-12-16T22:00:00+05:30' }));
    expect(g).toMatchObject({ result: 'later', sendAt: '2026-12-17T09:00:00+05:30' });
  });
});
