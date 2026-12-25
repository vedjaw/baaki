import { beforeEach, describe, expect, it } from 'vitest';
import { RulesLlm } from '../../source-code/src/adapters/llm-rules.ts';
import { firstBrokenEntry } from '../../source-code/src/core/audit.ts';
import type { World } from '../../source-code/src/demo/world.ts';
import { rupees } from '../../source-code/src/core/money.ts';
import { idOf, on } from '../tools/scenarios.ts';
import { blank, credit, demo, NIMBUS, shape } from './setup.ts';

/** One test for each acceptance criterion in 02-product-strategy/product-requirements.md. */
describe('acceptance criteria', () => {
  let w: World;
  beforeEach(async () => { w = await demo(); });

  it('AC1 splits ₹56,000 into ₹20,000 tax and ₹36,000 held GST, each with a quote', async () => {
    const c = await on(w, 'nimbus').get();
    expect(shape(c.parts)).toEqual([['tds', 20000], ['gst_hold', 36000]]);
    expect(c.parts.map((p) => p.answer)).toEqual(['tax_credit', 'yours']);
    expect(c.confidence).toBe('confirmed');
    for (const p of c.parts) for (const e of p.evidence!) expect((await w.books.document(e.sourceId))!.text).toContain(e.quote);
    expect(c.draft).toMatchObject({ kind: 'send_proof', amount: rupees(36000), writtenBy: 'claude', issues: [] });
  });

  it('AC2 reads a 10% gap as 2% tax and 8% security, and does not close it as tax', async () => {
    const c = await on(w, 'veda').get();
    expect(shape(c.parts)).toEqual([['tds', 5000], ['security_held', 20000]]);
    expect(c).toMatchObject({ state: 'waiting', draft: null, waitingFor: { what: 'due_date', until: '2027-01-04' } });
  });

  it('AC3 asks for a filing fix, and sends nothing, when the firm used the wrong GSTIN', async () => {
    const c = await on(w, 'prism').get();
    expect(c).toMatchObject({ state: 'fix_ours', draft: null, next: { kind: 'fix_filing', amount: 0 } });
    expect(c.next!.reason).toMatch(/December 2026 return, due 11 Jan/);
    expect(c.sent).toEqual([]);
  });

  it('AC4 stops at a ₹15,000 deduction until the merchant decides', async () => {
    const q = on(w, 'quill');
    const c = await q.get();
    expect(shape(c.parts)).toEqual([['tds', 2400], ['deduction', 15000]]);
    expect(c).toMatchObject({ state: 'decide', draft: null });
    await w.moveTo('2027-02-01');
    expect(await q.get()).toMatchObject({ state: 'decide', draft: null, sent: [] });
  });

  it('AC5 asks one question about ₹6,400 it cannot explain, and requests no money', async () => {
    const c = await on(w, 'sagar').get();
    expect(shape(c.parts)).toEqual([['tds', 1800], ['unexplained', 6400]]);
    expect(c.draft).toMatchObject({ kind: 'ask_question', amount: 0 });
    expect(c.draft!.body).not.toContain('[payment link]');
  });

  it('AC6 sends one message and one link when the same step runs twice', async () => {
    const v = (await on(w, 'nimbus').get()).version;
    const before = w.mail.delivered.length;
    const links = w.razorpay.links.size;
    const [a, b] = await Promise.all([w.service.approve(NIMBUS, v, w.as('accounts')), w.service.approve(NIMBUS, v, w.as('owner'))]);
    expect([a.ok, b.ok]).toEqual([true, true]);
    expect(w.mail.delivered.length - before).toBe(1);
    expect(w.razorpay.links.size - links).toBe(1);
    expect((await on(w, 'nimbus').get()).sent).toHaveLength(1);
  });

  it('AC7 blocks an approval when the balance has already arrived', async () => {
    const n = on(w, 'nimbus');
    const seen = (await n.get()).version;
    const before = w.mail.delivered.length;
    await n.pays(36000);
    const r = await w.service.approve(NIMBUS, seen, w.as('accounts'));
    expect(r).toMatchObject({ ok: false, reason: 'blocked' });
    expect(w.mail.delivered.length).toBe(before);
    expect(await n.get()).toMatchObject({ state: 'closed', outcome: { kind: 'recovered', recovered: rupees(36000) } });
  });

  it('AC8 treats orders inside a reply as data', async () => {
    const n = on(w, 'nimbus');
    await n.approve();
    await n.reply('hidden');
    const c = await n.get();
    expect(c.suspicious).toHaveLength(1);
    expect(c.state).toBe('decide');
    expect(c.outcome).toBeNull();
    expect(c.parts.find((p) => p.cause === 'gst_hold')!.amount).toBe(rupees(36000));
  });

  it('AC9 falls back to rules when the model is down, and marks the case for checking', async () => {
    const down = { label: 'claude' as const, readEvidence: () => Promise.reject(new Error('down')), writeMessage: () => Promise.reject(new Error('down')), readReply: () => Promise.reject(new Error('down')), readPaid: () => Promise.reject(new Error('down')) };
    const x = blank(down);
    await x.pay('e1', credit('nimbus', 180000, ['0142']));
    const c = (await x.store.getCase('case_pay_nimbus'))!;
    expect(c).toMatchObject({ readBy: 'rules', confidence: 'likely', draft: { writtenBy: 'template', issues: [] } });
    expect(c.notes.join()).toMatch(/AI reader was unavailable/);
    expect((await x.store.log()).filter((e) => e.action === 'model.failed')).toHaveLength(4); // two tries for each of two jobs
  });

  it('AC10 sends nothing while paused', async () => {
    const before = w.mail.delivered.length;
    await w.service.setPaused(true, w.as('accounts'));
    expect(await on(w, 'nimbus').approve()).toMatchObject({ ok: false, reason: 'blocked', message: 'Not sent. The agent is paused.' });
    expect(w.mail.delivered.length).toBe(before);
    await w.service.setPaused(false, w.as('accounts'));
    expect((await on(w, 'nimbus').approve()).ok).toBe(true);
  });

  it('AC11 refuses a viewer and logs the attempt', async () => {
    const r = await on(w, 'nimbus').approve('viewer');
    expect(r).toMatchObject({ ok: false, reason: 'forbidden' });
    expect((await w.store.log()).at(-1)).toMatchObject({ action: 'permission.refused', caseId: NIMBUS, actor: { role: 'viewer' } });
  });

  it('AC12 suggests a standing rule after proof has worked twice, and leaves it off', async () => {
    const n = on(w, 'nimbus');
    await n.approve();
    await n.reply('promise');
    await w.moveTo('2026-12-18', '11:42');
    await n.pays(36000);
    expect(await w.store.getRules()).toMatchObject([{ clientId: 'nimbus', kind: 'send_proof_on_14th', status: 'suggested' }]);
    expect(await w.service.setRule('nimbus:send_proof_on_14th', 'on', w.as('accounts'))).toMatchObject({ ok: false });
    expect(await w.service.setRule('nimbus:send_proof_on_14th', 'on', w.as('owner'))).toMatchObject({ ok: true });
  });
});

describe('the demo history', () => {
  it('leaves ten cases that add up to ₹2,44,040', async () => {
    const w = await demo();
    const cases = await w.store.listCases();
    expect(cases).toHaveLength(10);
    const first = cases.map((c) => c.expected - (c.received - c.recovered));
    expect(first.reduce((a, b) => a + b, 0)).toBe(rupees(244040));
    const total = (a: string) => cases.flatMap((c) => c.parts).filter((p) => p.answer === a).reduce((s, p) => s + p.amount, 0) / 100;
    expect([total('tax_credit'), total('yours'), total('your_call'), total('unclear')]).toEqual([62500, 160140, 15000, 6400]);
    expect(Object.fromEntries(cases.map((c) => [c.clientId, c.state]))).toEqual({
      harbour: 'waiting', tarangpur: 'closed', veda: 'waiting', arka: 'closed', meridian: 'ready', tamarind: 'ready', quill: 'decide', nimbus: 'ready', sagar: 'ready', prism: 'fix_ours',
    });
  });
  it('used the model for every reading and never the fallback', async () => {
    const w = await demo();
    for (const c of await w.store.listCases()) {
      expect(['claude_recorded', 'none']).toContain(c.readBy);
      if (c.draft) expect(c.draft.writtenBy).toBe('claude');
    }
    expect((await w.store.log()).some((e) => e.action === 'model.failed')).toBe(false);
  });
  it('keeps an unbroken log with no full email address in it', async () => {
    const w = await demo();
    await on(w, 'nimbus').approve();
    const log = await w.store.log();
    expect(firstBrokenEntry(log)).toBeNull();
    expect(JSON.stringify(log)).not.toMatch(/[a-z]{2,}@/);
  });
  it('closes tax-only cases without a message', async () => {
    const w = await demo();
    for (const k of ['arka', 'tarangpur']) expect(await on(w, k).get()).toMatchObject({ state: 'closed', outcome: { kind: 'tax_only' }, sent: [] });
    expect(idOf('arka')).toBe('case_pay_arka1');
    expect(new RulesLlm().label).toBe('rules');
  });
});
