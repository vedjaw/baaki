import { describe, expect, it } from 'vitest';
import { rupees } from '../../source-code/src/core/money.ts';
import type { EvidenceInput, Llm } from '../../source-code/src/agent/ports.ts';
import { RulesLlm } from '../../source-code/src/adapters/llm-rules.ts';
import { MemoryStore } from '../../source-code/src/adapters/store-memory.ts';
import { DemoHost } from '../../source-code/src/demo/commands.ts';
import { RecordedLlm } from '../../source-code/src/adapters/llm-recorded.ts';
import type { World } from '../../source-code/src/demo/world.ts';
import { arrivals, arrive, history, idOf, on, SCENARIOS, seed } from '../tools/scenarios.ts';
import { blank, credit, demo, linksOf, NIMBUS, recording, shape } from './setup.ts';
import replyFile from '../../data/demo-replies.json' with { type: 'json' };

const after = async (name: keyof typeof SCENARIOS, client: string) => { const w = await demo(); await SCENARIOS[name]!(w); return { w, c: await on(w, client).get(), n: on(w, client) }; };
const said = (c: { timeline: { text: string }[] }) => c.timeline.map((t) => t.text).join('\n');

describe('what clients do', () => {
  it('pays as promised: closes, learns and leaves no open link', async () => {
    const { w, c } = await after('client promises and pays', 'nimbus');
    expect(c).toMatchObject({ state: 'closed', recovered: rupees(36000), gap: rupees(20000), outcome: { kind: 'recovered' } });
    expect(linksOf(c)[0]!.status).toBe('paid');
    expect(said(c)).toMatch(/released the GST 2 days after it got filing proof/);
    expect((await w.store.getHabits()).find((h) => h.id === 'nimbus:gst_hold')).toMatchObject({ times: 2, daysAfterProof: [2] });
  });
  it('breaks a promise: a follow-up is prepared, not sent', async () => {
    const { w, c } = await after('client promises but does not pay', 'nimbus');
    expect(c).toMatchObject({ state: 'ready', draft: { kind: 'follow_up', amount: rupees(36000), writtenBy: 'claude' } });
    expect(c.draft!.body).toContain('18 Dec 2026');
    expect(w.mail.delivered.filter((m) => m.to.id.startsWith('nimbus'))).toHaveLength(1);
  });
  it('pays only part: asks for the rest with a new link, and the old link stops working', async () => {
    const { w, n, c } = await after('client pays only part', 'nimbus');
    expect(shape(c.parts)).toEqual([['tds', 20000], ['gst_hold', 6000]]);
    expect(c.parts[1]!.title).toBe('Rest of GST held back');
    expect(c.draft).toMatchObject({ kind: 'follow_up', amount: rupees(6000), writtenBy: 'claude' });
    expect(c.draft!.body).toMatch(/₹30,000/);
    expect((await n.approve()).ok).toBe(true);
    expect(linksOf(await n.get()).map((l) => [l.amount / 100, l.status])).toEqual([[36000, 'paid'], [6000, 'open']]);
    await n.pays(6000);
    expect(await n.get()).toMatchObject({ state: 'closed', recovered: rupees(36000) });
    expect(w.razorpay.links.size).toBe(3); // Harbour, and two for Nimbus
  });
  it('sends an automatic reply: nothing changes until the wait is over', async () => {
    const { c } = await after('client never answers', 'nimbus');
    expect(c).toMatchObject({ state: 'ready', draft: { kind: 'follow_up' } });
    expect(c.next!.reason).toMatch(/no answer for five days/);
  });
  it('asks for a document: gets it the same day, because they wrote last', async () => {
    const { w, c } = await after('client asks for the document', 'nimbus');
    expect(c.sent.map((s) => s.kind)).toEqual(['send_proof', 'answer_client']);
    expect(c.sent[1]!.attachments.join()).toMatch(/GSTR-1 filing proof/);
    expect(linksOf(c)[1]!.id).toBe(linksOf(c)[0]!.id); // one balance, one link
    expect(w.mail.delivered.at(-1)!.body).toContain('AA2911260042117');
  });
  it('disputes: the merchant decides, and the reply is quoted', async () => {
    const w = await demo(); const n = on(w, 'nimbus');
    await n.approve(); await n.reply('dispute');
    const c = await n.get();
    expect(c).toMatchObject({ state: 'decide', draft: null });
    expect(c.parts[1]).toMatchObject({ cause: 'deduction', answer: 'your_call', amount: rupees(36000) });
    expect(c.parts[1]!.evidence![0]!.quote).toMatch(/not releasing this/);
    await w.service.decide(n.id, 'contest', w.as('owner'));
    expect((await n.get()).draft).toMatchObject({ kind: 'contest', amount: rupees(36000), writtenBy: 'claude' });
  });
  it('offers half: the agent does not negotiate', async () => {
    const { c } = await after('merchant contests, client offers half', 'quill');
    expect(c).toMatchObject({ state: 'decide', draft: null });
    expect(c.parts.some((p) => p.contested)).toBe(false);
    expect(c.parts.find((p) => p.answer === 'your_call')!.amount).toBe(rupees(15000));
  });
  it('answers our question: the answer is read as evidence', async () => {
    const { c } = await after('question is answered', 'sagar');
    expect(shape(c.parts)).toEqual([['tds', 1800], ['deduction', 6400]]);
    expect(c.parts[1]!.evidence![0]!.quote).toMatch(/damaged covers/);
    expect(c.state).toBe('decide');
  });
  const host = () => new DemoHost({ seed, history, replies: replyFile.replies, arrivals: [] } as never, new RecordedLlm(recording), () => new MemoryStore()).start();
  it('answers our question through the demo bar: Claude reads it, and nothing is asked again', async () => {
    const h = await host(); const s = on(h.world, 'sagar');
    await s.approve();
    expect(await h.run({ type: 'reply', clientId: 'sagar', replyId: 'answer' })).toMatchObject({ ok: true });
    const c = await s.get();
    expect(c).toMatchObject({ state: 'decide', draft: null, readBy: 'claude_recorded' });
    expect(shape(c.parts)).toEqual([['tds', 1800], ['deduction', 6400]]);
  });
  it('answers our question while Claude is down: the merchant reads it, and nothing is asked again', async () => {
    const h = await host(); const s = on(h.world, 'sagar');
    await s.approve();
    await h.run({ type: 'model', down: true });
    await h.run({ type: 'reply', clientId: 'sagar', replyId: 'answer' });
    const c = await s.get();
    expect(c).toMatchObject({ state: 'decide', draft: null, next: { title: 'Read the reply and answer it' } });
    expect(c.next!.reason).toMatch(/will not ask the same question again/);
    expect(c.sent).toHaveLength(1);
    expect((await h.world.service.replyHandled(c.id, h.world.as('accounts'))).ok).toBe(true);
    expect(await s.get()).toMatchObject({ state: 'waiting', draft: null });
  });
  it('sends the same demo reply twice: the second is read as a new one', async () => {
    const h = await host(); await on(h.world, 'sagar').approve();
    for (let i = 0; i < 2; i += 1) expect(await h.run({ type: 'reply', clientId: 'sagar', replyId: 'answer' })).toMatchObject({ ok: true });
    expect(await on(h.world, 'sagar').get()).toMatchObject({ draft: null });
  });
  it('sends two documents that disagree: Baaki picks neither, shows both and asks which is right', async () => {
    const w = await demo(); await arrive(w, 'coral');
    const c = await on(w, 'coral').get();
    expect(c).toMatchObject({ state: 'ready', confidence: 'unclear', draft: { kind: 'ask_question', amount: 0, writtenBy: 'claude', issues: [] } });
    expect(c.parts).toMatchObject([{ answer: 'unclear', amount: rupees(8000), title: 'Two documents disagree' }]);
    expect(c.parts[0]!.evidence!.map((e) => e.sourceId).sort()).toEqual(['coral-advice', 'coral-mail']);
    expect(c.draft!.body).toMatch(/TDS/); expect(c.draft!.body).toMatch(/retention/);
  });
  it('settles the disagreement as a deposit: waits for its date, then asks', async () => {
    const { w, c } = await after('documents disagree, client says deposit', 'coral');
    expect(c.parts).toMatchObject([{ cause: 'security_held', answer: 'yours', amount: rupees(8000), dueOn: '2027-01-14' }]);
    expect(c.confidence).toBe('confirmed');
    expect(c.parts[0]!.evidence!.map((e) => e.sourceId)).toEqual(['coral-deposit']);
    expect(c.notes.join()).toBe('Coral’s answer was used instead of the older documents.');
    expect(c).toMatchObject({ state: 'ready', draft: { kind: 'send_request', amount: rupees(8000), writtenBy: 'claude' } });
    expect(w.mail.delivered.filter((m) => m.to.id.startsWith('coral'))).toHaveLength(1);
  });
  it('settles the disagreement as tax: records it and never asks for it', async () => {
    const { c } = await after('documents disagree, client says tax', 'coral');
    expect(shape(c.parts)).toEqual([['tds', 8000]]);
    expect(c).toMatchObject({ state: 'closed', outcome: { kind: 'tax_only' } });
  });
  it('asks about the two documents while Claude is down, in the plain template', async () => {
    const h = await new DemoHost({ seed, history, replies: replyFile.replies, arrivals } as never, new RecordedLlm(recording), () => new MemoryStore()).start();
    await h.run({ type: 'model', down: true }); await h.run({ type: 'arrive', id: 'coral' });
    const c = await on(h.world, 'coral').get();
    expect(c).toMatchObject({ draft: { kind: 'ask_question', writtenBy: 'template', issues: [] } });
    expect(c.draft!.body).toMatch(/give different reasons for the remaining ₹8,000/);
  });
  it('missed an invoice: the link is for the amount after the tax they will cut', async () => {
    const w = await demo();
    expect((await on(w, 'meridian').get()).draft).toMatchObject({ amount: rupees(63800), writtenBy: 'claude' });
    const { c } = await after('missed invoice is paid without tax', 'meridian');
    expect(c).toMatchObject({ state: 'closed', recovered: rupees(64900) });
  });
  it('pays a missed invoice after cutting tax: the tax is recognised', async () => {
    const { c } = await after('missed invoice is paid', 'meridian');
    expect(shape(c.parts)).toEqual([['tds', 3200]]); // 2% of all three fees
    expect(c).toMatchObject({ state: 'closed', draft: null, recovered: rupees(63800), outcome: { kind: 'recovered' } });
    expect(c.sent).toHaveLength(1);
  });
  it('asks us to stop: messages to that client are switched off at once', async () => {
    const w = await demo(); const n = on(w, 'nimbus');
    await n.approve();
    w.llm.readReply = async (i) => ({ meaning: 'stop_contact', date: null, document: null, quote: i.reply.slice(0, 40), suspicious_text: null });
    await n.reply('promise');
    expect((await w.store.getControls()).blockedClients).toEqual(['nimbus']);
    expect((await n.get()).waitingFor!.until).toBeNull();
  });
});

describe('time', () => {
  it('asks for security on its release date, not before', async () => {
    const w = await demo(); const v = on(w, 'veda');
    await w.moveTo('2027-01-02'); expect((await v.get()).state).toBe('waiting');
    await w.moveTo('2027-01-04'); expect((await v.get()).draft).toMatchObject({ kind: 'send_request', amount: rupees(20000) });
  });
  it('asks for held GST only after the corrected return is visible', async () => {
    const w = await demo(); const p = on(w, 'prism');
    await w.service.filingFixed(p.id, w.as('accounts'));
    expect(await p.get()).toMatchObject({ state: 'waiting', waitingFor: { what: 'credit_visible', until: '2027-01-14' } });
    await w.moveTo('2027-01-13'); expect((await p.get()).state).toBe('waiting');
    await w.moveTo('2027-01-14');
    const c = await p.get();
    expect(c.draft).toMatchObject({ kind: 'send_proof', amount: rupees(19800), writtenBy: 'claude' });
    expect(c.draft!.facts.proof).toMatchObject({ period: 'December 2026', filedOn: '2027-01-08', visibleOn: '2027-01-14' });
  });
  it('holds an evening approval until morning, and it can be taken back', async () => {
    const w = await demo(); const n = on(w, 'nimbus');
    await w.moveTo('2026-12-16', '21:00');
    const before = w.mail.delivered.length;
    expect(await n.approve()).toMatchObject({ ok: true, gate: { result: 'later' } });
    expect(await n.approve()).toMatchObject({ ok: true, note: expect.stringMatching(/Already approved/) });
    expect(w.mail.delivered.length).toBe(before);
    expect((await w.service.withdraw(n.id, w.as('accounts'))).ok).toBe(true);
    await w.moveTo('2026-12-17', '09:05'); expect(w.mail.delivered.length).toBe(before);
    await w.moveTo('2026-12-17', '21:00'); await n.approve();
    await w.moveTo('2026-12-18', '09:05'); expect(w.mail.delivered.length).toBe(before + 1);
  });
  it('checks again before a delayed send, and holds it if the agent was paused', async () => {
    const w = await demo(); const n = on(w, 'nimbus');
    await w.moveTo('2026-12-16', '21:00'); await n.approve();
    await w.service.setPaused(true, w.as('owner'));
    const before = w.mail.delivered.length;
    await w.moveTo('2026-12-17', '09:05');
    expect(w.mail.delivered.length).toBe(before);
    expect(await n.get()).toMatchObject({ state: 'ready', scheduled: null });
    expect((await n.get()).draft).not.toBeNull();
  });
  it('uses a standing rule only after the owner turns it on', async () => {
    const run = async (status: 'suggested' | 'on') => {
      const w = blank(new RulesLlm());
      await w.store.putRules([{ id: 'r', clientId: 'nimbus', kind: 'send_proof_on_14th', status, basis: '', changedBy: 'Rohan Iyer' }]);
      w.clock.set('2026-12-11T14:05:00+05:30');
      await w.pay('e', credit('nimbus', 180000, ['0142']));
      await w.moveTo('2026-12-14', '09:30');
      return (await w.store.getCase('case_pay_nimbus'))!;
    };
    expect(await run('suggested')).toMatchObject({ state: 'ready', sent: [] });
    const c = await run('on');
    expect(c.state).toBe('sent');
    expect(c.sent[0]!.approvedBy).toMatch(/Standing rule \(Rohan Iyer\)/);
  });
});

describe('things that go wrong', () => {
  it('ignores the same webhook sent again', async () => {
    const w = await demo(); const n = on(w, 'nimbus');
    await n.approve();
    await n.pays(36000, 'evt_same');
    expect((await n.pays(36000, 'evt_same')).status).toBe('duplicate');
    expect((await n.get()).recovered).toBe(rupees(36000));
  });
  it('does not count money twice when a crash forces a retry', async () => {
    const store = new MemoryStore();
    const w = blank(new RulesLlm(), { store });
    const mark = store.markDone.bind(store);
    store.markDone = async () => { throw new Error('crash'); };
    await expect(w.pay('e1', credit('nimbus', 180000, ['0142']))).rejects.toThrow('crash');
    store.markDone = mark;
    await w.pay('e1', credit('nimbus', 180000, ['0142']));
    expect(await store.listCases()).toHaveLength(1);
    expect((await store.listCases())[0]).toMatchObject({ received: rupees(180000), credits: [] });
  });
  it('retries a failed email with the same link', async () => {
    const w = await demo(); const n = on(w, 'nimbus');
    w.mail.failNext = true;
    expect(await n.approve()).toMatchObject({ ok: false, reason: 'failed' });
    expect(await n.get()).toMatchObject({ state: 'failed', sent: [] });
    const links = w.razorpay.links.size;
    expect((await n.approve()).ok).toBe(true);
    expect(w.razorpay.links.size).toBe(links);
    expect((await n.get()).sent).toHaveLength(1);
  });
  it('reports a link it could not cancel', async () => {
    const w = await demo(); const n = on(w, 'nimbus');
    await n.approve();
    w.razorpay.cancelPaymentLink = async () => { throw new Error('down'); };
    await w.pay('evt_bank', { ...credit('nimbus', 36000, ['0142'], 'bank'), receivedAt: w.clock.now() }); // bank transfer, not through the link
    expect(said(await n.get())).toMatch(/could not be cancelled/);
  });
  it('cancels the link when the money comes by bank transfer', async () => {
    const w = await demo(); const n = on(w, 'nimbus');
    await n.approve();
    await w.pay('evt_bank', { ...credit('nimbus', 36000, ['0142'], 'bank'), receivedAt: w.clock.now() });
    const c = await n.get();
    expect(c.state).toBe('closed');
    expect(linksOf(c)[0]!.status).toBe('cancelled');
  });
  it('gives up on a slow model after the time limit', async () => {
    const slow: Llm = { label: 'claude', readEvidence: () => new Promise(() => {}), writeMessage: () => new Promise(() => {}), readReply: () => new Promise(() => {}), readPaid: () => new Promise(() => {}) };
    const w = blank(slow, { timeoutMs: 20 });
    await w.pay('e1', credit('nimbus', 180000, ['0142']));
    expect((await w.store.getCase('case_pay_nimbus'))!.readBy).toBe('rules');
  });
  it('throws away an invented quote and an invented figure', async () => {
    const liar = new RulesLlm() as unknown as Llm;
    liar.readEvidence = async (i: EvidenceInput) => ({
      claims: [{ kind: 'deduction', amount_rupees: 36000, percent: null, percent_of: null, invoice_numbers: [], release_on: null, reason: 'poor quality', source_id: i.documents[0]!.id, quote: 'We cut 36,000 for poor quality' }], suspicious_text: [],
    });
    const w = blank(liar);
    await w.pay('e1', credit('nimbus', 180000, ['0142']));
    const c = (await w.store.getCase('case_pay_nimbus'))!;
    expect(c.parts.some((p) => p.cause === 'deduction')).toBe(false);
    expect((await w.store.log()).some((e) => e.action === 'evidence.rejected')).toBe(true);
  });
  it('replaces a draft that contains a wrong figure or a threat', async () => {
    for (const bad of ['Please pay ₹63,000.\n[payment link]', 'Please pay ₹36,000 or we will take legal action.\n[payment link]']) {
      const m = new RulesLlm() as unknown as Llm;
      m.writeMessage = async () => ({ subject: 'KS/26-27/0142', body: bad });
      const w = blank(m);
      await w.pay('e1', credit('nimbus', 180000, ['0142']));
      const c = (await w.store.getCase('case_pay_nimbus'))!;
      expect(c.draft).toMatchObject({ writtenBy: 'template', issues: [] });
      expect((await w.store.log()).some((e) => e.action === 'draft.rejected')).toBe(true);
    }
  });
  it('handles two invoices from one client as two cases', async () => {
    const w = blank(new RulesLlm(), { docs: [] });
    await w.pay('a', credit('meridian', 46400, ['0131'], 'm1'));
    await w.pay('b', credit('meridian', 75400, ['0134'], 'm2'));
    expect((await w.store.listCases()).map((c) => c.id)).toEqual(['case_m1', 'case_m2']);
  });
  it('opens nothing for a full payment', async () => {
    const w = blank(new RulesLlm());
    expect((await w.pay('a', credit('nimbus', 236000, ['0142']))).status).toBe('paid_in_full');
    expect(await w.store.listCases()).toHaveLength(0);
  });
});

describe('what the merchant can change', () => {
  const start = async () => { const w = await demo(); return { w, n: on(w, 'nimbus') }; };

  it('cannot send an edited message with a wrong amount', async () => {
    const { w, n } = await start();
    const d = (await n.get()).draft!;
    await w.service.editDraft(n.id, { subject: d.subject, body: d.body.replaceAll('₹36,000', '₹39,000') }, w.as('accounts'));
    expect(await n.approve()).toMatchObject({ ok: false, reason: 'blocked', message: expect.stringMatching(/₹39,000 is not in the approved facts/) });
    await w.service.editDraft(n.id, { subject: d.subject, body: d.body.replace('Regards', 'Many thanks') }, w.as('accounts'));
    expect((await n.approve()).ok).toBe(true);
    expect(w.mail.delivered.at(-1)!.body).toContain('Many thanks');
  });
  it('can only choose saved contacts, and the greeting follows', async () => {
    const { w, n } = await start();
    expect((await w.service.setRecipient(n.id, 'arka_1', w.as('accounts'))).ok).toBe(false);
    expect((await w.service.setRecipient(n.id, 'nimbus_2', w.as('accounts'))).ok).toBe(true);
    expect((await n.get()).draft).toMatchObject({ to: { name: 'Dev Shah' }, body: expect.stringMatching(/^Hi Dev/) });
    expect((await n.approve()).ok).toBe(true);
  });
  it('can correct a reason, and the correction is remembered', async () => {
    const { w } = await start(); const s = on(w, 'sagar');
    await w.service.correct(s.id, 'unexplained', 'deduction', w.as('accounts'));
    expect(await s.get()).toMatchObject({ state: 'decide', draft: null });
    expect((await w.store.getHabits()).find((h) => h.kind === 'reason_correction')).toMatchObject({ clientId: 'sagar', from: 'unexplained', to: 'deduction' });
  });
  it('can accept a deduction, and reopen it', async () => {
    const { w } = await start(); const q = on(w, 'quill');
    expect(await w.service.decide(q.id, 'accept', w.as('accounts'))).toMatchObject({ ok: false, reason: 'forbidden' });
    await w.service.decide(q.id, 'accept', w.as('owner'));
    expect(await q.get()).toMatchObject({ state: 'closed', outcome: { kind: 'deduction_accepted', recovered: 0 } });
    await w.service.reopen(q.id, w.as('owner'));
    expect(await q.get()).toMatchObject({ state: 'decide', outcome: null });
  });
  it('can settle for a different amount, and the case closes when it arrives', async () => {
    const w = await demo(); const q = on(w, 'quill');
    await w.service.decide(q.id, 'contest', w.as('owner')); await q.approve(); await q.reply('counter');
    expect((await w.service.settle(q.id, rupees(15000), w.as('owner'))).ok).toBe(false);
    await w.service.settle(q.id, rupees(7500), w.as('owner'));
    const c = await q.get();
    expect(c.parts.map((p) => [p.answer, p.amount / 100])).toEqual([['tax_credit', 2400], ['yours', 7500], ['accepted', 7500]]);
    expect(c.draft).toMatchObject({ kind: 'send_request', amount: rupees(7500), writtenBy: 'claude' });
    await q.approve(); await q.pays(7500);
    expect(await q.get()).toMatchObject({ state: 'closed', recovered: rupees(7500), outcome: { kind: 'recovered' } });
  });
  it('accepts one part and still collects the other', async () => {
    const docs = [{ id: 'd1', clientId: 'nimbus', kind: 'email' as const, title: 'Mail', from: 'Priya', date: '2026-12-16', text: 'TDS @ 10% cut. Penalty of Rs 5,000 for late delivery deducted. GST on hold until it shows in 2B.' }];
    const w = blank(new RulesLlm(), { docs });
    await w.pay('e', credit('nimbus', 175000, ['0142']));
    const id = 'case_pay_nimbus';
    expect((await w.store.getCase(id))!.state).toBe('decide');
    await w.service.decide(id, 'accept', w.as('accounts'));
    const c = (await w.store.getCase(id))!;
    expect(c.draft).toMatchObject({ amount: rupees(36000) });
    await w.service.approve(id, c.version, w.as('accounts'));
    await w.clientPays(id, rupees(36000));
    expect(await w.store.getCase(id)).toMatchObject({ state: 'closed', outcome: { kind: 'recovered' }, recovered: rupees(36000) });
  });
  it('can set a case aside or close it', async () => {
    const { w, n } = await start();
    expect((await w.service.snooze(n.id, '2026-12-16', w.as('accounts'))).ok).toBe(false);
    await w.service.snooze(n.id, '2026-12-20', w.as('accounts'));
    expect(await n.get()).toMatchObject({ state: 'waiting', draft: null });
    await w.moveTo('2026-12-20'); expect((await n.get()).state).toBe('ready');
    expect(await w.service.closeByMerchant(n.id, 'Settled by phone', w.as('accounts'))).toMatchObject({ ok: false, reason: 'forbidden', message: 'Letting go of ₹36,000 needs the owner.' });
    await w.service.closeByMerchant(n.id, 'Settled by phone', w.as('owner'));
    expect(await n.get()).toMatchObject({ state: 'closed', outcome: { kind: 'closed_by_merchant' } });
  });
  it('refuses every change from a viewer', async () => {
    const { w, n } = await start(); const v = w.as('viewer');
    const s = w.service;
    const tries = [s.approve(n.id, 1, v), s.editDraft(n.id, { subject: '', body: '' }, v), s.setRecipient(n.id, 'nimbus_2', v), s.correct(n.id, 'tds', 'deduction', v), s.decide(idOf('quill'), 'accept', v), s.snooze(n.id, '2027-01-01', v), s.closeByMerchant(n.id, '', v), s.filingFixed(idOf('prism'), v), s.reopen(n.id, v), s.withdraw(n.id, v), s.confirmTax(n.id, v), s.replyHandled(n.id, v), s.settle(idOf('quill'), 100, v)];
    for (const r of await Promise.all(tries)) expect(r).toMatchObject({ ok: false, reason: 'forbidden' });
    expect((await s.setPaused(true, v)).ok).toBe(false);
    expect((await s.updateControls({ maxMessagesPerCase: 9 }, w.as('accounts'))).ok).toBe(false);
  });
  it('never lets an amount above what is owed through, whatever the path', async () => {
    let sends = 0;
    for (const run of Object.values(SCENARIOS)) {
      const w: World = await demo();
      const send = w.mail.send.bind(w.mail);
      let checked = 0;
      // Look at the case at the moment each message leaves.
      w.mail.send = async (m) => {
        const c = (await w.store.listCases()).find((x) => x.draft?.body.slice(0, 40) === m.body.slice(0, 40))!;
        const owed = c.parts.filter((p) => p.answer === 'yours' || (p.contested && p.answer === 'your_call')).reduce((s, p) => s + p.amount, 0);
        expect(c.draft!.amount).toBeLessThanOrEqual(owed);
        checked++;
        return send(m);
      };
      await run(w);
      sends += checked;
    }
    expect(sends).toBeGreaterThan(10);
  });
});

describe('found by the random walk', () => {
  it('keeps the link of a message that failed, reuses it, and cancels it if the case is closed', async () => {
    const w = await demo(); const n = on(w, 'nimbus');
    w.mail.failNext = true;
    expect((await n.approve()).ok).toBe(false);
    const [link] = (await n.get()).links;
    expect(link).toMatchObject({ amount: rupees(36000), status: 'open' });
    expect((await n.approve()).ok).toBe(true);
    expect((await n.get()).links.map((l) => l.id)).toEqual([link!.id]);

    const again = await demo(); const m = on(again, 'nimbus');
    again.mail.failNext = true;
    await m.approve();
    await again.service.closeByMerchant(m.id, 'settled by phone', again.as('owner'));
    expect((await m.get()).links[0]!.status).toBe('cancelled');
    expect([...again.razorpay.links.values()].filter((l) => !l.cancelled && l.amount === rupees(36000))).toEqual([]);
  });

  it('matches a payment by its link alone, even when the invoice number is missing', async () => {
    const w = await demo(); const n = on(w, 'nimbus');
    await n.approve();
    const linkReference = (await n.get()).links[0]!.reference;
    await w.pay('evt_by_link', { ...credit('nimbus', 36000, [], 'pay_by_link'), linkReference });
    expect(await n.get()).toMatchObject({ state: 'closed', recovered: rupees(36000) });
  });

  it('does not let accounts pass the owner limit in two steps', async () => {
    const w = await demo(); const q = on(w, 'quill');
    expect((await w.service.settle(q.id, rupees(5001), w.as('accounts'))).ok).toBe(true); // lets ₹9,999 go
    const r = await w.service.closeByMerchant(q.id, '', w.as('accounts')); // would let the other ₹5,001 go
    expect(r).toMatchObject({ ok: false, reason: 'forbidden' });
    expect((await w.service.closeByMerchant(q.id, '', w.as('owner'))).ok).toBe(true);
  });

  it('counts money with no known reason when a case is closed', async () => {
    const w = await demo(); const g = on(w, 'sagar');
    await w.service.updateControls({ ownerDecidesAbove: rupees(5000) }, w.as('owner'));
    expect((await w.service.closeByMerchant(g.id, '', w.as('accounts'))).ok).toBe(false); // ₹6,400 is still unclear
  });
});
