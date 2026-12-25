import type { Claim, Client, Contact, GapPart, Invoice } from '../../source-code/src/core/types.ts';
import { rupees } from '../../source-code/src/core/money.ts';

export const contact: Contact = { id: 'c1', name: 'Priya Nair', role: 'Accounts payable', email: 'priya@nimbus.example' };
export const client: Client = { id: 'nimbus', name: 'Nimbus Retail Pvt Ltd', short: 'Nimbus', kind: 'company', gstin: '29AAAAA0001A1Z5', contacts: [contact] };
export const government: Client = { ...client, id: 'gov', kind: 'government' };

export const invoice = (fee: number, number = 'KS/26-27/0142'): Invoice => {
  const f = rupees(fee);
  const gst = Math.round((f * 18) / 100);
  return { number, clientId: 'nimbus', issuedOn: '2026-11-27', dueOn: '2026-12-12', fee: f, gst, total: f + gst, work: 'Film' };
};
export const claim = (c: Partial<Claim> & Pick<Claim, 'kind'>): Claim => ({
  amount: null, percent: null, percentOf: null, invoiceNumbers: [], releaseOn: null, reason: null, sourceId: 'd1', quote: `quote for ${c.kind} ${c.amount ?? ''}${c.percent ?? ''}`, ...c,
});
export const part = (p: Partial<GapPart> & Pick<GapPart, 'cause' | 'answer' | 'amount'>): GapPart => ({ id: p.cause, title: p.cause, why: '', basis: 'document', ...p });
export const shape = (parts: GapPart[]) => parts.map((p) => [p.cause, p.amount / 100] as const);
