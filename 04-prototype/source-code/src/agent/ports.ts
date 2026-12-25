import type { Client, Contact, Filing, Habit, Invoice, PaymentCredit, ShortCase, SourceDoc, StandingRule } from '../core/types.ts';
import type { Controls } from '../core/policy.ts';
import type { LogEntry } from '../core/audit.ts';
import type { DraftFacts, Message } from '../core/drafts.ts';
import type { Day, Instant } from '../core/dates.ts';
import type { Paise } from '../core/money.ts';
import type { EvidenceOutput, ReplyOutput } from './jobs.ts';
import type { PaidOutput } from './job-paid.ts';

/** Everything outside the agent sits behind one of these. Swapping a mock for the real thing changes no agent code. */

export interface Clock { now(): Instant }

/** What the model sees for the reading job. Identifiers are already masked. */
export interface EvidenceInput {
  client: string;
  firm: string;
  payment: { expected: string; received: string; gap: string; received_on: Day };
  invoices: { number: string; issued_on: Day; fee: string; gst: string; total: string }[];
  documents: { id: string; type: string; title: string; from: string; date: Day; text: string }[];
}

export interface ReplyInput {
  client: string;
  asked_for: string;
  about: string;
  reply_date: string;
  reply: string;
}

/** What the model sees when it reads what a payment was for. */
export interface PaidInput {
  client: string;
  firm: string;
  payment: { amount: string; received_on: Day };
  open_amounts: { id: string; type: string; about: string; amount: string }[];
  documents: { id: string; type: string; title: string; from: string; date: Day; text: string }[];
}

export interface Llm {
  readonly label: 'claude' | 'claude_recorded' | 'rules';
  readEvidence(input: EvidenceInput): Promise<EvidenceOutput>;
  writeMessage(facts: DraftFacts): Promise<Message>;
  readReply(input: ReplyInput): Promise<ReplyOutput>;
  readPaid(input: PaidInput): Promise<PaidOutput>;
}

export interface PaymentLink { id: string; url: string; reference: string }
export interface RazorpayPort {
  /** `reference` is the idempotency key. The same reference always returns the same link. */
  createPaymentLink(r: { reference: string; amount: Paise; description: string; expiresOn: Day }): Promise<PaymentLink>;
  /** Used when the money arrives another way, so that a client can never pay twice. */
  cancelPaymentLink(id: string): Promise<void>;
}

export interface MailPort {
  /** `key` is the idempotency key. The same key is delivered once. */
  send(m: { key: string; to: Contact; subject: string; body: string; attachments: string[] }): Promise<{ id: string }>;
}

export interface BooksPort {
  firm(): Promise<{ name: string; sender: string }>;
  clients(): Promise<Client[]>;
  client(id: string): Promise<Client>;
  invoices(numbers: string[]): Promise<Invoice[]>;
  filings(numbers: string[]): Promise<Filing[]>;
  /** The firm says it has put a correction for these invoices in its next GST return. */
  noteCorrection(numbers: string[]): Promise<void>;
  documents(clientId: string, invoiceNumbers: string[]): Promise<SourceDoc[]>;
  /** One document by its ID, for showing the source of a quote. */
  document(id: string): Promise<SourceDoc | null>;
  payment(id: string): Promise<PaymentCredit | null>;
}

export interface Store {
  getCase(id: string): Promise<ShortCase | null>;
  putCase(c: ShortCase): Promise<void>;
  listCases(): Promise<ShortCase[]>;
  /** Event keys are marked only after the work is done, so a crash halfway leads to a retry and not a lost event. */
  isDone(key: string): Promise<boolean>;
  markDone(key: string): Promise<void>;
  getHabits(): Promise<Habit[]>;
  putHabits(h: Habit[]): Promise<void>;
  getRules(): Promise<StandingRule[]>;
  putRules(r: StandingRule[]): Promise<void>;
  getControls(): Promise<Controls>;
  putControls(c: Controls): Promise<void>;
  lastContact(clientId: string): Promise<Instant | null>;
  setLastContact(clientId: string, at: Instant): Promise<void>;
  appendLog(make: (last: LogEntry | null) => LogEntry): Promise<LogEntry>;
  log(): Promise<LogEntry[]>;
}

export interface Ports { store: Store; llm: Llm; fallback: Llm; razorpay: RazorpayPort; mail: MailPort; books: BooksPort; clock: Clock }
