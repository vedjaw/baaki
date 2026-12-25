import type { Paise } from './money.ts';
import type { Day, Instant } from './dates.ts';
import type { DraftFacts } from './drafts.ts';

// ---------- Records that come from other systems ----------

export interface Contact { id: string; name: string; role: string; email: string }

export interface Client {
  id: string;
  name: string;
  short: string;
  kind: 'company' | 'government';
  gstin: string;
  contacts: Contact[];
}

export interface Invoice {
  number: string;
  clientId: string;
  issuedOn: Day;
  dueOn: Day;
  fee: Paise;
  gst: Paise;
  total: Paise;
  work: string;
}

/** What the firm's own books say about its GST filing for one invoice. */
export interface Filing {
  invoiceNumber: string;
  status: 'filed' | 'not_filed' | 'wrong_gstin' | 'in_next_return' | 'unknown';
  period: string;
  filedOn: Day | null;
  reference: string | null;
  /** Filled when the status is wrong_gstin. */
  gstinUsed?: string;
  /** Filled when the status is in_next_return: the day that return is due. */
  expectedOn?: Day;
}

export interface PaymentCredit {
  id: string;
  clientId: string;
  amount: Paise;
  receivedAt: Instant;
  reference: string;
  invoiceNumbers: string[];
  /** Set when the money came through a link this agent created. */
  linkReference?: string;
  /** What the payer wrote with the payment, such as a bank narration or the note on a payment link. */
  note?: string;
}

export interface SourceDoc {
  id: string;
  clientId: string;
  kind: 'payment_advice' | 'purchase_order' | 'work_order' | 'email' | 'note';
  title: string;
  from: string;
  date: Day;
  text: string;
  /** Invoices this document belongs to. A contract without this applies to all of the client's invoices. */
  invoices?: string[];
}

// ---------- The explanation ----------

export type Cause =
  | 'tds'
  | 'tds_on_gst'
  | 'gst_tds'
  | 'gst_hold'
  | 'security_held'
  | 'deduction'
  | 'invoice_missed'
  | 'unexplained';

/** The words a merchant sees. An advance is a kind of deduction, but nobody gives anything up by accepting it. */
export type Reason = Cause | 'advance';

/** `accepted` is never chosen by the agent. It marks money the merchant decided to let go. */
export type Answer = 'tax_credit' | 'yours' | 'your_call' | 'unclear' | 'accepted';
export type Confidence = 'confirmed' | 'likely' | 'unclear';
/** What a part rests on, strongest first. */
export type Basis = 'document' | 'history' | 'merchant' | 'arithmetic' | 'none';

export type ClaimKind = 'tds' | 'gst_tds' | 'gst_hold' | 'security_held' | 'deduction' | 'invoice_not_paid';

/** One statement found in a document. The quote has been checked against the source. */
export interface Claim {
  kind: ClaimKind;
  amount: Paise | null;
  percent: number | null;
  percentOf: 'fee' | 'invoice_total' | null;
  invoiceNumbers: string[];
  releaseOn: Day | null;
  reason: string | null;
  sourceId: string;
  quote: string;
}

export interface Evidence { sourceId: string; quote: string }

export interface GapPart {
  id: string;
  cause: Cause;
  answer: Answer;
  amount: Paise;
  title: string;
  why: string;
  basis: Basis;
  evidence?: Evidence[];
  /** For a deduction: why the client says it was made. */
  reason?: string;
  /** For money that is owed, but not yet. */
  dueOn?: Day;
  invoiceNumbers?: string[];
  rate?: number;
  /** For a missed invoice: the tax this client will cut when it pays. The payment link is for the amount after it. */
  expectedTax?: Paise;
  /** Tax that a document states but that matches no standard rate. The merchant has to confirm it. */
  unusual?: boolean;
  /** For your_call: true once the merchant has chosen to contest this amount. Only then may it be asked for. */
  contested?: boolean;
  /** The client says it paid this money earlier. The merchant checks that in their own records. */
  advance?: boolean;
  /** Money that has come in for this reason so far. */
  arrived?: Paise;
}

export interface Explanation {
  parts: GapPart[];
  confidence: Confidence;
  notes: string[];
}

// ---------- What the agent remembers about one client ----------

export interface Habit {
  id: string;
  clientId: string;
  kind: 'tds_rate' | 'gst_hold' | 'reason_correction';
  /** For tds_rate: the percentage. */
  rate?: number;
  onTotal?: boolean;
  times: number;
  lastSeen: Day;
  /** Days between sending proof and getting paid, one per outcome. */
  daysAfterProof?: number[];
  daysWithoutProof?: number[];
  /** For reason_correction: what the agent said, and what the merchant changed it to. */
  from?: Reason;
  to?: Reason;
}

export interface StandingRule {
  id: string;
  clientId: string;
  kind: 'send_proof_on_14th';
  status: 'suggested' | 'on' | 'off';
  basis: string;
  changedBy?: string;
  changedAt?: Instant;
}

// ---------- The case ----------

export type CaseState = 'reading' | 'ready' | 'decide' | 'fix_ours' | 'waiting' | 'sent' | 'closed' | 'failed';

export type StepKind =
  | 'record_tax'
  | 'send_proof'
  | 'send_request'
  | 'ask_question'
  | 'contest'
  | 'follow_up'
  | 'answer_client'
  | 'merchant_decides'
  | 'fix_filing'
  | 'wait';

export interface NextStep {
  kind: StepKind;
  title: string;
  reason: string;
  /** Money the message asks for. Never more than the part marked "yours". */
  amount: Paise;
  until?: Day;
  /** The parts this step is about, by id. */
  about?: string[];
}

export interface Draft {
  version: number;
  kind: StepKind;
  to: Contact;
  subject: string;
  body: string;
  amount: Paise;
  attachments: string[];
  writtenBy: 'claude' | 'template' | 'merchant';
  /** Exactly what the writer was given. Edits are checked against the same facts. */
  facts: DraftFacts;
  issues: DraftIssue[];
}

export interface DraftIssue { kind: 'figure' | 'date' | 'invoice' | 'reference' | 'period' | 'phrase' | 'missing_amount' | 'length'; text: string }

export type Actor = { type: 'agent' | 'system' | 'client' } | { type: 'user'; name: string; role: Role };
export type Role = 'owner' | 'accounts' | 'viewer';

export interface TimelineItem { at: Instant; actor: Actor; text: string; kind?: 'money' | 'message' | 'reply' | 'warning' | 'learned'; quote?: string }

/** One payment link. The case keeps every link it ever made, even when the message with it could not be sent. */
export interface PayLink { id: string; url: string; reference: string; amount: Paise; expiresOn: Day; status: 'open' | 'paid' | 'cancelled'; /** What really came in. It can differ from the amount asked for. */ paid?: Paise }

export interface SentMessage {
  at: Instant;
  /** The draft version that was approved. A second approval of the same version does nothing. */
  version: number;
  to: Contact;
  subject: string;
  body: string;
  amount: Paise;
  attachments: string[];
  linkId: string | null;
  approvedBy: string;
  kind: StepKind;
  /** The parts the message was about, by id. */
  about: string[];
}

export interface Outcome {
  kind: 'recovered' | 'tax_only' | 'already_paid' | 'deduction_accepted' | 'closed_by_merchant';
  recovered: Paise;
  closedAt: Instant;
}

export interface ShortCase {
  id: string;
  clientId: string;
  paymentId: string;
  invoiceNumbers: string[];
  expected: Paise;
  received: Paise;
  gap: Paise;
  openedAt: Instant;
  state: CaseState;
  /** Goes up whenever something changes that a pending approval depends on. */
  version: number;
  parts: GapPart[];
  confidence: Confidence;
  notes: string[];
  readBy: 'claude' | 'claude_recorded' | 'rules' | 'none';
  /** Text in a document that tried to give the agent orders. */
  suspicious: { sourceId: string; quote: string }[];
  docIds: string[];
  next: NextStep | null;
  draft: Draft | null;
  sent: SentMessage[];
  links: PayLink[];
  /** Money that arrived after the case was opened. `said` holds the reasons the client named for it. */
  credits: { id: string; amount: Paise; at: Instant; said?: string[] }[];
  /** Advances the merchant has confirmed. They are part of `received`, but not of `recovered`. */
  advances?: GapPart[];
  /** How the last payment was divided. It is divided again if the client explains it afterwards. */
  counted?: { creditId: string; before: GapPart[]; after: GapPart[]; how: 'only' | 'said' | 'exact' | 'oldest' };
  recovered: Paise;
  lastReplyAt: Instant | null;
  /** The client's last reply, until a payment has been matched with it. */
  lastReplyId?: string | null;
  waitingFor: { what: 'credit_visible' | 'due_date' | 'client_promise' | 'client_reply' | 'opening_hours' | 'snooze'; until: Day | null } | null;
  scheduled: { at: Instant; version: number; approvedBy: string } | null;
  error: string | null;
  outcome: Outcome | null;
  timeline: TimelineItem[];
}
