import type { BooksPort, Clock, MailPort, PaymentLink, RazorpayPort } from '../agent/ports.ts';
import type { Client, Contact, Filing, Invoice, PaymentCredit, SourceDoc } from '../core/types.ts';
import type { Paise } from '../core/money.ts';
import { addDays, nextReturn, type Day, type Instant } from '../core/dates.ts';

/**
 * MOCKS. Nothing here calls Razorpay, sends an email or reads a real ledger.
 * In production each class is replaced by one that implements the same interface.
 */

export class DemoClock implements Clock {
  constructor(private at: Instant) {}
  now() { return this.at; }
  set(at: Instant) { this.at = at; }
}

/** Production: Razorpay Payment Links API, with `reference_id` carrying the idempotency key. */
export class MockRazorpay implements RazorpayPort {
  readonly links = new Map<string, PaymentLink & { amount: Paise; cancelled: boolean }>();
  failNext = false;
  async createPaymentLink(r: { reference: string; amount: Paise; description: string; expiresOn: Day }): Promise<PaymentLink> {
    if (this.failNext) { this.failNext = false; throw new Error('Payment link service is unavailable'); }
    const old = this.links.get(r.reference);
    if (old) return old;
    const id = `plink_demo_${r.reference.slice(0, 10)}`;
    const link = { id, url: `https://pay.example/${r.reference.slice(0, 8)}`, reference: r.reference, amount: r.amount, cancelled: false };
    this.links.set(r.reference, link);
    return link;
  }
  async cancelPaymentLink(id: string): Promise<void> {
    for (const l of this.links.values()) if (l.id === id) l.cancelled = true;
  }
}

/** Production: the merchant's own mailbox, connected with consent. */
export class MockMail implements MailPort {
  readonly delivered: { key: string; to: Contact; subject: string; body: string; attachments: string[] }[] = [];
  failNext = false;
  async send(m: { key: string; to: Contact; subject: string; body: string; attachments: string[] }) {
    if (this.failNext) { this.failNext = false; throw new Error('Mail server refused the connection'); }
    if (!this.delivered.some((d) => d.key === m.key)) this.delivered.push(structuredClone(m));
    return { id: `mail_${m.key.slice(0, 10)}` };
  }
}

export interface SeedData {
  firm: { name: string; sender: string; city: string; note: string };
  people: { name: string; role: 'owner' | 'accounts' | 'viewer'; title: string }[];
  clients: Client[];
  invoices: Invoice[];
  filings: Filing[];
  documents: SourceDoc[];
}

/** Production: a Tally or Zoho Books connector for invoices and filing status, and the mailbox for documents. */
export class MockBooks implements BooksPort {
  private payments = new Map<string, PaymentCredit>();
  private data: SeedData;
  private corrections = new Map<string, Filing>();
  constructor(seed: SeedData, private readonly today: () => Day) { this.data = structuredClone(seed); }
  addPayment(p: PaymentCredit) { this.payments.set(p.id, p); }
  addDocument(d: SourceDoc) { this.data.documents.push(d); }
  /** The firm adds the correction to its next return. */
  async noteCorrection(numbers: string[]) {
    const r = nextReturn(this.today());
    for (const invoiceNumber of numbers) this.corrections.set(invoiceNumber, { invoiceNumber, status: 'in_next_return', period: r.period, filedOn: null, reference: null, expectedOn: r.dueOn });
  }
  async firm() { return this.data.firm; }
  async clients() { return structuredClone(this.data.clients); }
  async client(id: string) { const c = this.data.clients.find((x) => x.id === id); if (!c) throw new Error(`Unknown client ${id}`); return structuredClone(c); }
  async invoices(numbers: string[]) { return structuredClone(this.data.invoices.filter((i) => numbers.includes(i.number))); }
  async filings(numbers: string[]) {
    return numbers.map((n): Filing => {
      const f = this.corrections.get(n) ?? this.data.filings.find((x) => x.invoiceNumber === n);
      if (!f) return { invoiceNumber: n, status: 'unknown', period: '', filedOn: null, reference: null };
      // This invented firm files each return three days before it is due.
      const files = f.status === 'in_next_return' ? addDays(f.expectedOn!, -3) : null;
      return files && this.today() >= files ? { invoiceNumber: n, status: 'filed', period: f.period, filedOn: files, reference: 'AA2912260099001' } : structuredClone(f);
    });
  }
  /** Only documents linked to this client and these invoices are ever read. */
  async documents(clientId: string, invoiceNumbers: string[]) {
    return structuredClone(this.data.documents.filter((d) => d.clientId === clientId && (!d.invoices || d.invoices.some((n) => invoiceNumbers.includes(n)))));
  }
  async document(id: string) { return structuredClone(this.data.documents.find((d) => d.id === id) ?? null); }
  async payment(id: string) { return structuredClone(this.payments.get(id) ?? null); }
}
