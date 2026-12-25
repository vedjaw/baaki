import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../source-code/src/server/app.ts';
import { mapEvent, signatureIsValid } from '../../source-code/src/server/razorpay-events.ts';
import { readSession, signSession } from '../../source-code/src/server/session.ts';
import { DemoHost } from '../../source-code/src/demo/commands.ts';
import { RecordedLlm } from '../../source-code/src/adapters/llm-recorded.ts';
import { SqliteStore } from '../../source-code/src/adapters/store-sqlite.ts';
import type { Snapshot } from '../../source-code/src/agent/snapshot.ts';
import { arrivals, history, replies, seed } from '../tools/scenarios.ts';
import { NIMBUS, recording } from '../integration/setup.ts';

const HOOK = 'test-webhook-secret';
const SESSION = 'test-session-secret';
const setup = async (demo = true) => {
  const host = await new DemoHost({ seed, history, replies, arrivals }, new RecordedLlm(recording), () => new SqliteStore(':memory:')).start();
  return { host, app: createApp({ host, webhookSecret: HOOK, sessionSecret: SESSION, demo }) };
};
const cookie = (name: string) => `session=${signSession({ name, role: seed.people.find((p) => p.name === name)!.role }, SESSION)}`;
const bankCredit = (over: Record<string, unknown> = {}) => ({
  entity: 'event', account_id: 'acc_test', event: 'virtual_account.credited', contains: ['payment', 'virtual_account', 'bank_transfer'], created_at: 1797000000,
  payload: {
    payment: { entity: { id: 'pay_T1', entity: 'payment', amount: 3600000, currency: 'INR', status: 'captured', method: 'bank_transfer', created_at: 1797000000 } },
    virtual_account: { entity: { id: 'va_T1', name: 'Kaveri Studio', status: 'active', amount_paid: 3600000, notes: { client_id: 'nimbus', invoices: 'KS/26-27/0142' } } },
    bank_transfer: { entity: { id: 'bt_T1', payment_id: 'pay_T1', mode: 'NEFT', bank_reference: 'N3512600001', amount: 3600000 } },
  }, ...over,
});

describe('webhook', () => {
  let s: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => { s = await setup(); });
  const post = (body: unknown, h: Record<string, string> = {}) => {
    const raw = typeof body === 'string' ? body : JSON.stringify(body);
    return s.app.request('/webhooks/razorpay', { method: 'POST', body: raw, headers: { 'content-type': 'application/json', 'x-razorpay-event-id': 'ev_1', 'x-razorpay-signature': createHmac('sha256', HOOK).update(raw).digest('hex'), ...h } });
  };

  it('accepts a signed bank transfer and closes the case', async () => {
    const r = await post(bankCredit());
    expect([r.status, await r.json()]).toEqual([200, { ok: true, status: 'updated' }]);
    expect((await s.host.world.store.getCase(NIMBUS))!.state).toBe('closed');
  });
  it('ignores the same event ID the second time', async () => {
    await post(bankCredit());
    expect(await (await post(bankCredit())).json()).toEqual({ ok: true, status: 'duplicate' });
    expect((await s.host.world.store.getCase(NIMBUS))!.recovered).toBe(3600000);
  });
  it('rejects a wrong, missing or stale signature', async () => {
    expect((await post(bankCredit(), { 'x-razorpay-signature': 'f'.repeat(64) })).status).toBe(401);
    expect((await post(bankCredit(), { 'x-razorpay-signature': '' })).status).toBe(401);
    const signed = createHmac('sha256', HOOK).update(JSON.stringify(bankCredit())).digest('hex');
    expect((await post(bankCredit({ account_id: 'acc_other' }), { 'x-razorpay-signature': signed })).status).toBe(401);
    expect((await s.host.world.store.getCase(NIMBUS))!.state).toBe('ready');
  });
  it('rejects a body without the documented shape, and ignores other events', async () => {
    expect((await post({ event: 'virtual_account.credited', payload: {} })).status).toBe(422);
    expect((await post('not json')).status).toBe(400);
    expect(await (await post({ event: 'refund.created', payload: {} })).json()).toEqual({ ok: true, status: 'ignored' });
  });
  it('maps a paid link to the case that created it', () => {
    const m = mapEvent({ event: 'payment_link.paid', payload: { payment: { entity: { id: 'p', amount: 100, created_at: 1797000000 } }, payment_link: { entity: { id: 'plink_1', reference_id: 'ref1', notes: { client_id: 'nimbus', invoices: 'A, B' } } } } }, 'e');
    expect(m).toMatchObject({ kind: 'payment', event: { credit: { linkReference: 'ref1', invoiceNumbers: ['A', 'B'], receivedAt: expect.stringMatching(/\+05:30$/) } } });
  });
  it('compares signatures of any length safely', () => { expect(signatureIsValid('x', 'short', HOOK)).toBe(false); expect(signatureIsValid('x', undefined, HOOK)).toBe(false); });
});

describe('api', () => {
  let s: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => { s = await setup(); });
  const call = (path: string, body: unknown, who?: string, h: Record<string, string> = {}) =>
    s.app.request(path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...(who ? { cookie: cookie(who) } : {}), ...h } });
  const state = async (who = 'Asha Menon') => (await (await s.app.request('/api/state', { headers: { cookie: cookie(who) } })).json()) as Snapshot;

  it('needs a session', async () => {
    expect((await s.app.request('/api/state')).status).toBe(401);
    expect((await call('/api/commands', { type: 'pause', paused: true })).status).toBe(401);
  });
  it('rejects a changed or expired session', async () => {
    const good = signSession({ name: 'Meera Pai', role: 'viewer' }, SESSION);
    const forged = `${Buffer.from(JSON.stringify({ name: 'Meera Pai', role: 'owner', exp: Date.now() + 1e6 })).toString('base64url')}.${good.split('.')[1]}`;
    expect(readSession(good, SESSION)).toEqual({ name: 'Meera Pai', role: 'viewer' });
    expect(readSession(forged, SESSION)).toBeNull();
    expect(readSession(signSession({ name: 'x', role: 'owner' }, SESSION, -1), SESSION)).toBeNull();
  });
  it('returns cases in order of need, with the checks for this user', async () => {
    const v = await state();
    expect(v.cases).toHaveLength(10);
    expect(['ready', 'decide', 'fix_ours']).toContain(v.cases[0]!.case.state);
    expect(v.cases.at(-1)!.case.state).toBe('closed');
    expect(v.cases.find((c) => c.case.id === NIMBUS)!.gate).toMatchObject({ result: 'pass' });
    expect((await state('Meera Pai')).cases.find((c) => c.case.id === NIMBUS)!.gate).toMatchObject({ result: 'block' });
    expect(v.logIntact).toBe(true);
  });
  it('approves once through the command endpoint', async () => {
    const version = (await state()).cases.find((c) => c.case.id === NIMBUS)!.case.version;
    const rs = await Promise.all([1, 2, 3].map(() => call('/api/commands', { type: 'approve', caseId: NIMBUS, version }, 'Asha Menon')));
    expect(rs.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(s.host.world.mail.delivered.filter((m) => m.to.id === 'nimbus_1')).toHaveLength(1);
  });
  it('refuses a viewer with 403', async () => expect((await call('/api/commands', { type: 'approve', caseId: NIMBUS, version: 1 }, 'Meera Pai')).status).toBe(403));
  it('rejects unknown commands, extra fields and out-of-range settings', async () => {
    for (const bad of [{ type: 'delete_everything' }, { type: 'approve', caseId: NIMBUS, version: 1, role: 'owner' }, { type: 'controls', patch: { hoursBetweenMessages: 0 } }, { type: 'controls', patch: { paused: false } }, { type: 'settle', caseId: NIMBUS, collect: -5 }, null])
      expect((await call('/api/commands', bad, 'Rohan Iyer')).status).toBe(400);
  });
  it('changes one setting without touching the others', async () => {
    await call('/api/commands', { type: 'controls', patch: { maxMessagesPerCase: 2 } }, 'Rohan Iyer');
    expect((await state()).controls).toMatchObject({ maxMessagesPerCase: 2, hoursBetweenMessages: 72, recordTaxAutomatically: true });
  });
  it('blocks requests from another site and non-JSON bodies', async () => {
    expect((await call('/api/commands', { type: 'pause', paused: true }, 'Asha Menon', { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect((await call('/api/commands', { type: 'pause', paused: true }, 'Asha Menon', { 'content-type': 'text/plain' })).status).toBe(415);
  });
  it('switches demo controls and demo sign-in off outside demo mode', async () => {
    s = await setup(false);
    expect((await call('/api/demo', { type: 'reset' }, 'Rohan Iyer')).status).toBe(404);
    expect((await call('/api/session', { name: 'Rohan Iyer' })).status).toBe(404);
  });
  it('sends security headers', async () => {
    const h = (await s.app.request('/api/state')).headers;
    expect(h.get('content-security-policy')).toMatch(/default-src 'self'/);
    expect(h.get('x-content-type-options')).toBe('nosniff');
  });
});
