import type { Actor, Answer, CaseState, Client, Draft, GapPart, NextStep, Outcome, PaymentCredit, PayLink, Reason, Role, ShortCase, SourceDoc, TimelineItem } from '../core/types.ts';
import { inr, rupees, sum, type Paise } from '../core/money.ts';
import { addDays, dayName, dayOf, daysBetween, longDay, shortDay, type Day, type Instant } from '../core/dates.ts';
import { figureIsIn, maskIdentifiers, quoteIsIn, verifyClaims } from '../core/evidence.ts';
import { atStake, canAskFor, CAUSE_WORDS, documentsDisagree, explain, lowerFirst, order, reasonOf, toDecide, totalOf } from '../core/explain.ts';
import { dueFrom, planNext } from '../core/planner.ts';
import { countPayment, type Counted } from '../core/count.ts';
import { checkMessage, LINK, template, type Message } from '../core/drafts.ts';
import { canApprove, canChangeControls, canGiveUp, canReopen, gate, type Controls, type GateResult } from '../core/policy.ts';
import { learnFrom } from '../core/memory.ts';
import { maskEmail, nextEntry, type LogEntry } from '../core/audit.ts';
import { sha256, stable } from '../core/hash.ts';
import { EvidenceSchema, MessageSchema, ReplySchema, type EvidenceOutput, type ReplyOutput } from './jobs.ts';
import { PaidSchema, type PaidOutput } from './job-paid.ts';
import { factsFor } from './facts.ts';
import type { EvidenceInput, Llm, Ports } from './ports.ts';

export interface User { name: string; role: Role }
export interface PaymentEvent { eventId: string; credit: PaymentCredit }
export type ActionResult =
  | { ok: true; case: ShortCase; note: string; gate?: GateResult }
  | { ok: false; reason: 'forbidden' | 'blocked' | 'not_found' | 'failed' | 'invalid'; message: string; case?: ShortCase; gate?: GateResult };
export type ControlResult = { ok: boolean; message: string };
/** `answered` is set when the client has just answered our question. */
type PlanContext = { promisedOn?: Day | null; clientAsked?: string | null; answered?: boolean };

const MODEL_TIMEOUT_MS = 20_000;
const LINK_DAYS = 30;
const REPLY_DAYS = 5;
const AGENT: Actor = { type: 'agent' };
const SYSTEM: Actor = { type: 'system' };

/**
 * Runs one short payment from the first event to the outcome.
 * The steps are fixed. The model fills in four of them, and code checks each answer.
 */
export class AgentService {
  private locks = new Map<string, Promise<unknown>>();
  constructor(readonly p: Ports, private readonly timeoutMs = MODEL_TIMEOUT_MS) {}

  // ===================================================================== Trigger

  /** A payment arrived. Opens a case, updates one, or does nothing if it was paid in full. */
  onPayment(ev: PaymentEvent): Promise<{ status: 'duplicate' | 'paid_in_full' | 'opened' | 'updated'; caseId: string | null }> {
    const key = `event:${ev.eventId}`;
    return this.lock(`client:${ev.credit.clientId}`, async () => {
      if (await this.p.store.isDone(key)) {
        await this.log(SYSTEM, 'event.duplicate_ignored', null, { event: ev.eventId });
        return { status: 'duplicate', caseId: null };
      }
      const r = await this.receive(ev.credit);
      await this.p.store.markDone(key);
      return r;
    });
  }

  private async receive(credit: PaymentCredit): Promise<{ status: 'paid_in_full' | 'opened' | 'updated'; caseId: string | null }> {
    const { store, books } = this.p;
    const cases = (await store.listCases()).filter((c) => c.clientId === credit.clientId);

    // A retry after a crash finds the work already started, and must not count the money twice.
    const started = cases.find((c) => c.paymentId === credit.id || c.credits.some((x) => x.id === credit.id));
    if (started) {
      if (started.state === 'reading') await this.lock(started.id, async () => this.investigate(await this.mustGet(started.id)));
      return { status: 'updated', caseId: started.id };
    }
    await this.log(SYSTEM, 'payment.received', null, { payment: credit.id, paise: credit.amount });

    const sameInvoice = (c: ShortCase) => credit.invoiceNumbers.some((n) => c.invoiceNumbers.includes(n));
    const match = cases.find((c) => credit.linkReference && c.links.some((l) => l.reference === credit.linkReference))
      ?? cases.find((c) => c.state !== 'closed' && sameInvoice(c)) ?? cases.find(sameInvoice);
    if (match) {
      await this.lock(match.id, async () => this.applyPayment(await this.mustGet(match.id), credit));
      return { status: 'updated', caseId: match.id };
    }

    const invoices = await books.invoices(credit.invoiceNumbers);
    const expected = sum(invoices.map((i) => i.total));
    const gap = expected - credit.amount;
    if (gap <= 100 * invoices.length) return { status: 'paid_in_full', caseId: null };

    const c: ShortCase = {
      id: `case_${credit.id}`, clientId: credit.clientId, paymentId: credit.id, invoiceNumbers: invoices.map((i) => i.number),
      expected, received: credit.amount, gap, openedAt: this.now(), state: 'reading', version: 1,
      parts: [], confidence: 'unclear', notes: [], readBy: 'none', suspicious: [], docIds: [], next: null, draft: null, sent: [], links: [], credits: [], recovered: 0,
      lastReplyAt: null, waitingFor: null, scheduled: null, error: null, outcome: null,
      timeline: [{ at: this.now(), actor: SYSTEM, kind: 'money', text: `${inr(credit.amount)} arrived. ${inr(expected)} was billed.` }],
    };
    await store.putCase(c);
    await this.log(AGENT, 'case.opened', c.id, { gap });
    await this.lock(c.id, () => this.investigate(c));
    return { status: 'opened', caseId: c.id };
  }

  // ===================================================================== Explain

  /**
   * Reads the evidence, splits the gap and picks one next step. The documents describe the first payment, so later
   * payments are counted afterwards. `whole` explains what is missing today in one go, when counting alone cannot.
   */
  private async investigate(c: ShortCase, extraDocs: SourceDoc[] = [], ctx: PlanContext & { whole?: boolean } = {}): Promise<ShortCase> {
    const { books, store } = this.p;
    const [client, firm, invoices, linked, habits, payment] = await Promise.all([
      books.client(c.clientId), books.firm(), books.invoices(c.invoiceNumbers), books.documents(c.clientId, c.invoiceNumbers), store.getHabits(), books.payment(c.paymentId),
    ]);
    const docs = [...linked, ...extraDocs].map((d) => ({ ...d, text: maskIdentifiers(d.text) }));

    const received = ctx.whole ? c.received : c.received - c.recovered;
    const left = c.expected - received;
    let read: EvidenceOutput = { claims: [], suspicious_text: [] };
    c.readBy = 'none';
    if (docs.length) {
      const input: EvidenceInput = {
        client: client.name, firm: firm.name,
        payment: { expected: inr(c.expected), received: inr(received), gap: inr(left), received_on: dayOf(payment?.receivedAt ?? c.openedAt) },
        invoices: invoices.map((i) => ({ number: i.number, issued_on: i.issuedOn, fee: inr(i.fee), gst: inr(i.gst), total: inr(i.total) })),
        documents: docs.map((d) => ({ id: d.id, type: d.kind.replace('_', ' '), title: d.title, from: d.from, date: d.date, text: d.text })),
      };
      const r = await this.ask('evidence', (m) => m.readEvidence(input), (x) => EvidenceSchema.parse(x), c.id);
      read = r.value;
      c.readBy = r.by;
    }

    const orders = read.suspicious_text.filter((s) => docs.some((d) => d.id === s.source_id && quoteIsIn(s.quote, d.text)));
    const { accepted, rejected } = verifyClaims(read.claims, docs, { invoiceNumbers: c.invoiceNumbers, gap: left }, orders);
    for (const x of rejected) await this.log(AGENT, 'evidence.rejected', c.id, { kind: x.claim.kind, why: x.why });
    if (orders.length) {
      c.suspicious = orders.map((s) => ({ sourceId: s.source_id, quote: s.quote }));
      this.say(c, SYSTEM, 'A document contained instructions aimed at this system. They were ignored.', 'warning');
      await this.log(AGENT, 'document.instructions_ignored', c.id, { count: orders.length });
    }

    const facts = { client, invoices, received, habits: habits.filter((h) => h.clientId === client.id) };
    let ex = explain({ ...facts, claims: accepted });
    // An advance is not a deduction, so nothing above can find it. Without this step it could pass for tax by chance.
    // Two documents that disagree already explain the whole amount. The question there is which one is right.
    if (ex.confidence !== 'confirmed' && docs.length && !documentsDisagree(ex.parts)) {
      const advance = await this.findAdvance(c, client, firm.name, docs, left, orders, dayOf(payment?.receivedAt ?? c.openedAt));
      if (advance) {
        const rest = left - advance.amount;
        const other = rest <= 100 * c.invoiceNumbers.length ? { parts: [], confidence: 'confirmed' as const, notes: [] } : explain({ ...facts, received: received + advance.amount, claims: accepted });
        if (!other.parts.length) advance.amount = left;
        if (totalOf(other.parts, 'unclear') < Math.max(1, totalOf(ex.parts, 'unclear'))) ex = { ...other, parts: order([...other.parts, advance]) };
      }
    }
    if (ctx.answered && ex.confidence !== 'confirmed') {
      // The client was asked to settle this, so their answer counts over older documents. It must explain the whole gap without a guess.
      const answer = verifyClaims(read.claims.filter((x) => extraDocs.some((d) => d.id === x.source_id)), docs, { invoiceNumbers: c.invoiceNumbers, gap: left }, orders).accepted;
      const settled = answer.length ? explain({ ...facts, claims: answer }) : null;
      if (settled?.confidence === 'confirmed') ex = { ...settled, notes: [...settled.notes, `${client.short}’s answer was used instead of the older documents.`] };
    }
    const decided = c.parts;
    c.parts = ex.parts;
    // What the merchant has already decided about the same amount still stands.
    c.parts = c.parts.map((p): GapPart => {
      const d = decided.find((x) => x.id === p.id && x.amount + (x.arrived ?? 0) === p.amount && (x.answer === 'accepted' || x.contested));
      return d && p.answer === 'your_call' && !p.advance ? { ...p, answer: d.answer, contested: !!d.contested, ...(d.answer === 'accepted' ? { why: d.why } : {}) } : p;
    });
    let missing = left;
    if (!ctx.whole) for (const x of c.credits) {
      const r = await this.countAgain(c.parts, x.amount, c, x.said);
      missing -= x.amount;
      c.parts = this.addUp(r, missing);
      if (r.over > 100 * c.invoiceNumbers.length) Object.assign(ex, { confidence: 'likely', notes: [TOO_MUCH] });
    }
    c.notes = ex.notes;
    c.confidence = c.readBy === 'rules' && ex.confidence === 'confirmed' ? 'likely' : ex.confidence;
    if (c.readBy === 'rules') c.notes.push('The AI reader was unavailable. Simple rules read the documents, so please check the reasons.');
    c.docIds = [...new Set([...c.docIds, ...docs.map((d) => d.id)])];
    this.say(c, AGENT, `Explained the gap: ${(Object.keys(ANSWER_WORDS) as Answer[]).filter((a) => totalOf(c.parts, a) > 0).map((a) => `${inr(totalOf(c.parts, a))} ${ANSWER_WORDS[a]}`).join(', ')}.`);
    await this.log(AGENT, 'case.explained', c.id, { confidence: c.confidence, read_by: c.readBy, parts: c.parts.map((p) => `${p.cause}:${p.amount}`).join(' ') });
    return this.plan(c, ctx);
  }

  /** Looks for money the client had already paid. The quote and the figure must both be in the same document. */
  private async findAdvance(c: ShortCase, client: Client, firm: string, docs: SourceDoc[], gap: Paise, orders: { source_id: string; quote: string }[], on: Day): Promise<GapPart | null> {
    const read = await this.readPaid(c, client, firm, { amount: c.received - c.recovered, on }, [], docs, gap);
    const seen = new Set((c.advances ?? []).map((p) => p.amount));
    const found: { amount: Paise; sourceId: string; quote: string }[] = [];
    for (const x of read.advances) {
      const doc = docs.find((d) => d.id === x.source_id);
      const amount = rupees(x.amount_rupees);
      const why = !doc || !quoteIsIn(x.quote, doc.text) ? 'The quote is not in the document'
        : orders.some((o) => o.source_id === doc.id && (o.quote.includes(x.quote) || x.quote.includes(o.quote))) ? 'The quote is part of an instruction hidden in the document'
        : amount <= 0 || !figureIsIn(amount, doc.text) ? 'The amount is not written in the document' : amount > gap + 100 ? 'The amount is larger than the gap' : null;
      if (why) { await this.log(AGENT, 'evidence.rejected', c.id, { kind: 'advance', why }); continue; }
      if (!seen.has(amount)) found.push({ amount, sourceId: x.source_id, quote: x.quote.trim() });
    }
    const amounts = [...new Set(found.map((x) => x.amount))]; // The same advance is often mentioned in two documents.
    const amount = sum(amounts);
    if (!amount || amount > gap + 100) return null;
    return {
      id: 'advance_0', cause: 'deduction', advance: true, answer: 'your_call', amount, title: 'Paid in advance', basis: 'document',
      why: `${client.short} says you already have this money. Check it in your records.`, evidence: found.map(({ sourceId, quote }) => ({ sourceId, quote })),
    };
  }

  private async readPaid(c: ShortCase, client: Client, firm: string, payment: { amount: Paise; on: Day }, open: GapPart[], docs: SourceDoc[], unexplained = 0): Promise<PaidOutput> {
    const r = await this.ask('paid', (m) => m.readPaid({
      client: client.name, firm, payment: { amount: inr(payment.amount), received_on: payment.on },
      open_amounts: open.length ? open.map((p) => ({ id: p.id, type: reasonOf(p), about: p.title, amount: inr(p.amount) })) : [{ id: 'missing', type: 'unexplained', about: 'Missing from this payment', amount: inr(unexplained) }],
      documents: docs.map((d) => ({ id: d.id, type: d.kind.replace('_', ' '), title: d.title, from: d.from, date: d.date, text: d.text })),
    }), (x) => PaidSchema.parse(x), c.id);
    return r.value;
  }

  private async step(c: ShortCase, ctx: PlanContext = {}): Promise<NextStep> {
    const client = await this.p.books.client(c.clientId);
    return planNext({
      client: client.short, parts: c.parts, confidence: c.confidence, today: this.today(), filings: await this.filings(c), clientAsked: !!ctx.clientAsked,
      asked: c.parts.filter((p) => c.sent.some((s) => s.about?.includes(p.id) && (p.advance ? s.kind === 'ask_question' : p.contested ? s.kind === 'contest' : s.amount > 0))).map((p) => p.id),
    });
  }
  private async filings(c: ShortCase) { return c.parts.some((x) => x.cause === 'gst_hold') ? this.p.books.filings(paidInvoices(c)) : []; }

  /** Chooses the next step and prepares whatever it needs. */
  private async plan(c: ShortCase, ctx: PlanContext = {}): Promise<ShortCase> {
    const client = await this.p.books.client(c.clientId);
    const step = await this.step(c, ctx);
    Object.assign(c, { next: step, draft: null, scheduled: null, error: null, waitingFor: null });
    c.version += 1;
    // Never put the same question to a client who has just answered it.
    if (step.kind === 'ask_question' && ctx.answered) return this.merchantReads(c, `${client.short} answered, but Baaki could not work out the reason. It will not ask the same question again.`);

    switch (step.kind) {
      case 'record_tax': {
        const controls = await this.p.store.getControls();
        if (c.confidence === 'confirmed' && controls.recordTaxAutomatically && !controls.paused)
          return this.close(c, 'tax_only', AGENT, `Recorded ${inr(totalOf(c.parts, 'tax_credit'))} as tax credit. Nothing to chase.`);
        c.state = 'ready';
        break;
      }
      case 'merchant_decides': c.state = 'decide'; break;
      case 'fix_filing': c.state = 'fix_ours'; break;
      case 'wait':
        c.state = 'waiting';
        c.waitingFor = { what: c.parts.some((p) => p.cause === 'gst_hold' && step.about?.includes(p.id)) ? 'credit_visible' : 'due_date', until: step.until ?? null };
        this.say(c, AGENT, `${step.title}. ${step.reason}`);
        break;
      default:
        return this.prepare(c, step, ctx);
    }
    return this.save(c);
  }

  /** Writes the message for a step and puts the case in front of the merchant. */
  private async prepare(c: ShortCase, step: NextStep, ctx: PlanContext): Promise<ShortCase> {
    c.next = step;
    c.draft = await this.write(c, step, ctx);
    c.state = 'ready';
    c.waitingFor = null;
    this.say(c, AGENT, 'Prepared a message for your approval.');
    await this.save(c);
    return this.useRule(c);
  }

  private async write(c: ShortCase, step: NextStep, ctx: PlanContext): Promise<Draft> {
    const { books } = this.p;
    const [client, firm, invoices, filings, payment] = await Promise.all([books.client(c.clientId), books.firm(), books.invoices(c.invoiceNumbers), books.filings(paidInvoices(c)), books.payment(c.paymentId)]);
    const to = client.contacts.find((k) => /account|payable|finance/i.test(k.role)) ?? client.contacts[0]!;
    // Name the client's own documents when they contradict each other, so the message asks which one is right.
    const quotes = c.parts.find((p) => p.cause === 'unexplained')?.evidence ?? [];
    const disagree = await Promise.all(quotes.map(async (q) => {
      const d = await books.document(q.sourceId);
      return { document: !d ? 'document' : d.kind === 'email' ? `email from ${d.from.split(',')[0]}` : d.kind.replace('_', ' '), says: q.quote };
    }));
    const facts = factsFor({
      case: c, step, client, contact: to.name, firm, invoices, filings, receivedOn: dayOf(payment?.receivedAt ?? c.openedAt), today: this.today(),
      promisedOn: ctx.promisedOn ?? null, clientAsked: ctx.clientAsked ?? null, disagree,
    });
    const r = await this.ask('message', (m) => m.writeMessage(facts), (x) => MessageSchema.parse(x), c.id);
    let message: Message = r.value;
    let writtenBy: Draft['writtenBy'] = r.by === 'rules' ? 'template' : 'claude';
    const issues = checkMessage(message, facts);
    if (issues.length) {
      await this.log(AGENT, 'draft.rejected', c.id, { why: issues[0]!.text });
      message = template(facts);
      writtenBy = 'template';
    }
    return { version: c.version, kind: step.kind, to, ...message, amount: step.amount, attachments: facts.attachments, writtenBy, facts, issues: checkMessage(message, facts) };
  }

  // ===================================================================== Merchant control

  /** Approves the message on screen. Every check runs here, and again if it goes out later. */
  approve(id: string, version: number, user: User): Promise<ActionResult> {
    return this.lock(id, async () => {
      const c = await this.p.store.getCase(id);
      if (!c) return missing;
      if (!canApprove(user.role)) return this.refuse(c, user, 'approve');
      if (c.sent.some((s) => s.version === version)) return { ok: true, case: c, note: 'Already sent. Nothing was sent twice.' };
      if (c.scheduled?.version === version) return { ok: true, case: c, note: `Already approved. It will go out on ${dayName(dayOf(c.scheduled.at))}.` };
      if (!c.draft) return { ok: false, reason: 'blocked', message: c.state === 'closed' ? 'Not sent. This case is already closed.' : 'Not sent. This case changed while the message was waiting.', case: c };

      const g = await this.check(c, version, user.role);
      if (g.result === 'block') {
        await this.log(userActor(user), 'send.blocked', c.id, { why: g.firstFailure ?? '' });
        return { ok: false, reason: 'blocked', message: `Not sent. ${g.firstFailure}.`, case: c, gate: g };
      }
      await this.log(userActor(user), 'message.approved', c.id, { version, kind: c.draft.kind, paise: c.draft.amount });
      this.say(c, userActor(user), 'Approved the message.');
      return g.result === 'later' ? this.schedule(c, user.name, g) : this.send(c, user.name, g);
    });
  }

  /** Runs the policy checks without sending, so the screen can show them before the merchant decides. */
  async preview(id: string, role: Role): Promise<GateResult | null> {
    const c = await this.p.store.getCase(id);
    return c?.draft && c.state !== 'closed' ? this.check(c, c.version, role) : null;
  }

  private async check(c: ShortCase, version: number, role: Role): Promise<GateResult> {
    const [controls, client, last] = await Promise.all([this.p.store.getControls(), this.p.books.client(c.clientId), this.p.store.lastContact(c.clientId)]);
    return gate({ controls, role, case: c, draft: c.draft!, approvedVersion: version, client, lastContactAt: last, now: this.now() });
  }

  private async schedule(c: ShortCase, by: string, g: GateResult): Promise<ActionResult> {
    c.scheduled = { at: g.sendAt!, version: c.version, approvedBy: by };
    c.state = 'waiting';
    c.waitingFor = { what: 'opening_hours', until: dayOf(g.sendAt!) };
    this.say(c, AGENT, `It will go out on ${dayName(dayOf(g.sendAt!))}. The checks run again before it does.`);
    return { ok: true, case: await this.save(c), note: `Approved. It will go out on ${dayName(dayOf(g.sendAt!))}.`, gate: g };
  }

  /** Creates the link, then sends the message. Each has its own key, so a retry repeats neither. */
  private async send(c: ShortCase, approvedBy: string, g?: GateResult): Promise<ActionResult> {
    const d = c.draft!;
    const key = sha256(`${c.id}|message|${d.version}`).slice(0, 24);
    try {
      const link = d.amount > 0 ? await this.linkFor(c, d.amount) : null;
      const body = link ? d.body.replace(LINK, link.url) : d.body;
      await this.p.mail.send({ key, to: d.to, subject: d.subject, body, attachments: d.attachments });
      const client = await this.p.books.client(c.clientId);
      const until = addDays(this.today(), REPLY_DAYS);
      c.sent.push({ at: this.now(), version: d.version, to: d.to, subject: d.subject, body, amount: d.amount, attachments: d.attachments, linkId: link?.id ?? null, approvedBy, kind: d.kind, about: c.next?.about ?? [] });
      Object.assign(c, { state: 'sent', scheduled: null, error: null, draft: null, waitingFor: { what: 'client_reply', until } });
      c.next = { kind: 'wait', amount: 0, until, title: `Waiting for ${client.short}`, reason: `If nothing arrives, Baaki will come back to this on ${shortDay(addDays(until, 1))}.` };
      c.version += 1;
      this.say(c, AGENT, `Sent to ${d.to.name}${d.amount ? ` with a link for ${inr(d.amount)}` : ''}.`, 'message');
      await this.p.store.setLastContact(c.clientId, this.now());
      await this.log(AGENT, 'message.sent', c.id, { key, to: maskEmail(d.to.email), paise: d.amount, link: link?.id ?? null });
      return { ok: true, case: await this.save(c), note: `Sent to ${d.to.name}.`, ...(g ? { gate: g } : {}) };
    } catch (e) {
      Object.assign(c, { state: 'failed', scheduled: null, waitingFor: null });
      c.error = 'The message could not be sent. Nothing reached the client. You can try again, and the same payment link will be used.';
      this.say(c, SYSTEM, 'Sending failed. Nothing reached the client.', 'warning');
      await this.log(SYSTEM, 'message.failed', c.id, { key, error: e instanceof Error ? e.message : 'unknown' });
      return { ok: false, reason: 'failed', message: c.error, case: await this.save(c) };
    }
  }

  /** One balance has one live link. It is reused for reminders and replaced when the amount changes. */
  private async linkFor(c: ShortCase, amount: Paise): Promise<PayLink> {
    const open = c.links.find((l) => l.status === 'open');
    if (open && open.amount === amount && open.expiresOn > this.today()) return open;
    if (open) await this.settleLinks(c);
    const reference = sha256(`${c.id}|link|${amount}|${c.links.length}`).slice(0, 24);
    const expiresOn = addDays(this.today(), LINK_DAYS);
    const made = await this.p.razorpay.createPaymentLink({ reference, amount, description: `Balance for ${c.invoiceNumbers.join(', ')}`, expiresOn });
    // Kept on the case before the message goes out. If sending fails, the link can still be reused or cancelled.
    const link: PayLink = { ...made, amount, expiresOn, status: 'open' };
    c.links.push(link);
    return link;
  }

  /** Marks the link that was used as paid and cancels any other, so a client cannot pay twice. */
  private async settleLinks(c: ShortCase, paid?: PaymentCredit): Promise<void> {
    for (const l of c.links.filter((x) => x.status === 'open')) {
      let status: PayLink['status'] = 'paid';
      if (l.reference !== paid?.linkReference) {
        try { await this.p.razorpay.cancelPaymentLink(l.id); status = 'cancelled'; } catch {
          this.say(c, SYSTEM, `The payment link for ${inr(l.amount)} could not be cancelled. Please cancel it in Razorpay.`, 'warning');
          await this.log(SYSTEM, 'link.cancel_failed', c.id, { link: l.id });
          continue;
        }
      }
      l.status = status;
      if (status === 'paid') l.paid = paid!.amount;
      await this.log(AGENT, `link.${status}`, c.id, { link: l.id });
    }
  }

  /** Takes back an approval for a message that has not gone out yet. */
  withdraw(id: string, user: User): Promise<ActionResult> {
    return this.withCase(id, user, 'withdraw', async (c) => {
      if (!c.scheduled) return invalid('There is no message waiting to go out.', c);
      Object.assign(c, { scheduled: null, waitingFor: null, state: 'ready' });
      this.say(c, userActor(user), 'Took back the approval.');
      await this.log(userActor(user), 'message.withdrawn', c.id, {});
      return { ok: true, case: await this.save(c), note: 'Taken back. Nothing will be sent.' };
    });
  }

  /** Saves the merchant's own wording. The same figure check applies to people and to the model. */
  editDraft(id: string, m: Message, user: User): Promise<ActionResult> {
    return this.withDraft(id, user, 'edit', async (c, d) => {
      const issues = checkMessage(m, d.facts);
      c.version += 1;
      c.draft = { ...d, subject: m.subject, body: m.body, version: c.version, writtenBy: 'merchant', issues };
      await this.log(userActor(user), 'draft.edited', c.id, { issues: issues.length });
      return { ok: true, case: await this.save(c), note: issues.length ? 'Saved, but it cannot be sent yet.' : 'Saved.' };
    });
  }

  /** Changes who gets the message. Only saved contacts can be chosen. */
  setRecipient(id: string, contactId: string, user: User): Promise<ActionResult> {
    return this.withDraft(id, user, 'change recipient', async (c, d) => {
      const to = (await this.p.books.client(c.clientId)).contacts.find((k) => k.id === contactId);
      if (!to) return invalid('That person is not a saved contact for this client.', c);
      const [before, after] = [firstName(d.to.name), firstName(to.name)];
      c.version += 1;
      c.draft = { ...d, to, version: c.version, body: d.body.replace(new RegExp(`^((?:Hi|Hello|Dear) )${before}\\b`), `$1${after}`), facts: { ...d.facts, contact: after } };
      await this.log(userActor(user), 'draft.recipient_changed', c.id, { to: maskEmail(to.email) });
      return { ok: true, case: await this.save(c), note: `This will go to ${to.name}.` };
    });
  }

  /** The merchant says the reason is wrong. Their answer replaces the agent's, and is remembered. */
  correct(id: string, partId: string, cause: Correction, user: User): Promise<ActionResult> {
    return this.withCase(id, user, 'correct', async (c) => {
      const part = c.parts.find((p) => p.id === partId);
      if (!part || reasonOf(part) === cause) return invalid('Choose a different reason.', c);
      if (cause === 'advance') {
        this.say(c, userActor(user), `Said that ${inr(part.amount)} was paid in advance.`);
        await this.remember(c, part, cause, user);
        return { ok: true, case: await this.countAdvance(c, [part], user), note: 'Counted as received.' };
      }
      const { answer, title } = CORRECTIONS[cause];
      c.parts = c.parts.map((p): GapPart => (p.id !== partId ? p : { id: p.id, amount: p.amount, cause, answer, title, why: `You told Baaki this on ${shortDay(this.today())}.`, basis: 'merchant' }));
      c.confidence = c.parts.every((p) => p.basis !== 'arithmetic' && p.basis !== 'none') ? 'confirmed' : 'likely';
      c.notes = [];
      this.say(c, userActor(user), `Changed the reason for ${inr(part.amount)} to “${lowerFirst(title)}”.`);
      await this.remember(c, part, cause, user);
      return { ok: true, case: await this.plan(c), note: 'Thanks. The next step has been updated.' };
    });
  }

  private async remember(c: ShortCase, part: GapPart, to: Correction, user: User): Promise<void> {
    await this.log(userActor(user), 'reason.corrected', c.id, { from: reasonOf(part), to });
    const id = `${c.id}:${part.id}`;
    const habits = (await this.p.store.getHabits()).filter((h) => h.id !== id);
    await this.p.store.putHabits([...habits, { id, clientId: c.clientId, kind: 'reason_correction', times: 1, lastSeen: this.today(), from: reasonOf(part), to }]);
  }

  /**
   * The merchant accepts or contests what the client cut. The agent never does this alone.
   * Each amount can be decided on its own. Without a part, the decision covers everything still undecided.
   */
  decide(id: string, choice: 'accept' | 'contest', user: User, partId?: string): Promise<ActionResult> {
    return this.withCase(id, user, 'decide', async (c) => {
      const cuts = partId ? c.parts.filter((p) => p.id === partId && p.answer === 'your_call') : toDecide(c.parts);
      if (c.state !== 'decide' || !cuts.length) return invalid('There is no deduction to decide on.', c);
      const advances = cuts.filter((p) => p.advance);
      const others = cuts.filter((p) => !p.advance);
      const cut = sum(others.map((p) => p.amount));
      const early = sum(advances.map((p) => p.amount));
      if (choice === 'accept' && cut > 0 && !(await this.mayGiveUp(c, user, cut))) return this.needsOwner(c, user, cut);

      if (choice === 'contest') {
        if (cut) { await this.log(userActor(user), 'deduction.contested', c.id, { paise: cut }); this.say(c, userActor(user), `Chose to contest ${inr(cut)}.`); }
        if (early) { await this.log(userActor(user), 'advance.questioned', c.id, { paise: early }); this.say(c, userActor(user), `Could not find the ${inr(early)} advance.`); }
        c.parts = c.parts.map((p): GapPart => (cuts.includes(p) ? { ...p, contested: true } : p));
        const after = await this.plan(c);
        return { ok: true, case: after, note: after.draft ? 'A message is ready for you to check.' : 'Noted. Now decide on the rest.' };
      }
      if (cut) {
        await this.log(userActor(user), 'deduction.accepted', c.id, { paise: cut });
        this.say(c, userActor(user), `Accepted the ${inr(cut)} deduction.`);
        c.parts = c.parts.map((p): GapPart => (others.includes(p) ? { ...p, answer: 'accepted', contested: false, why: `You accepted this on ${shortDay(this.today())}.` } : p));
      }
      if (early) return { ok: true, case: await this.countAdvance(c, advances, user), note: 'Counted as received.' };
      if (stillOpen(c)) return { ok: true, case: await this.plan(c), note: 'Accepted. The rest is still open.' };
      return { ok: true, case: await this.acceptedAll(c, user), note: 'Accepted and closed.' };
    });
  }

  private acceptedAll(c: ShortCase, user: User): Promise<ShortCase> {
    return this.close(c, 'deduction_accepted', userActor(user), `Ask your accountant about a credit note for ${inr(totalOf(c.parts, 'accepted'))}.`);
  }

  /** The merchant found the advance in their records. It counts as received, but not as money Baaki brought back. */
  private async countAdvance(c: ShortCase, found: GapPart[], user: User): Promise<ShortCase> {
    const amount = sum(found.map((p) => p.amount));
    c.advances = [...(c.advances ?? []), ...found.map((p): GapPart => ({ ...p, cause: 'deduction', advance: true, answer: 'your_call', title: 'Paid in advance', contested: false }))];
    c.parts = c.parts.filter((p) => !found.some((f) => f.id === p.id));
    c.received += amount;
    c.gap -= amount;
    c.notes = [];
    this.say(c, userActor(user), `Confirmed the ${inr(amount)} advance. It is counted as received.`, 'money');
    await this.log(userActor(user), 'advance.confirmed', c.id, { paise: amount });
    if (stillOpen(c)) return this.plan(c);
    if (totalOf(c.parts, 'accepted') > 0) return this.acceptedAll(c, user);
    if (c.parts.length) return c.recovered > 0 ? this.close(c, 'recovered', AGENT, `Nothing else is open. ${inr(c.recovered)} came back.`) : this.plan(c);
    return this.close(c, c.recovered > 0 ? 'recovered' : 'already_paid', AGENT, 'The invoice is paid in full. There is nothing to ask for.');
  }

  /** The merchant agrees to collect part of a deduction and let the rest go. */
  settle(id: string, collect: Paise, user: User, partId?: string): Promise<ActionResult> {
    return this.withCase(id, user, 'settle', async (c) => {
      const cuts = toDecide(c.parts).filter((p) => !p.advance);
      const cut = partId ? c.parts.find((p) => p.id === partId && p.answer === 'your_call' && !p.advance) : cuts[0];
      if (c.state !== 'decide' || !cut) return invalid('There is no deduction to settle.', c);
      if (!partId && cuts.length > 1) return invalid('Choose which deduction you agreed on.', c);
      if (!Number.isSafeInteger(collect) || collect <= 0 || collect >= cut.amount) return invalid(`Enter an amount between ₹1 and ${inr(cut.amount - 100)}.`, c);
      const letGo = cut.amount - collect;
      if (!(await this.mayGiveUp(c, user, letGo))) return this.needsOwner(c, user, letGo);
      const why = `You agreed to this on ${shortDay(this.today())}.`;
      const { evidence: _quote, contested: _contested, ...rest } = cut;
      const again = c.parts.some((p) => p.id === 'agreed' || p.id === 'let_go') ? `_${cut.id}` : '';
      c.parts = c.parts.flatMap((p): GapPart[] => (p !== cut ? [p] : [
        { ...rest, id: `agreed${again}`, answer: 'yours', amount: collect, title: 'Amount you agreed on', why, basis: 'merchant' },
        { ...cut, id: `let_go${again}`, answer: 'accepted', contested: false, amount: letGo, why },
      ]));
      this.say(c, userActor(user), `Agreed to collect ${inr(collect)} and accept ${inr(letGo)}.`);
      await this.log(userActor(user), 'deduction.settled', c.id, { collect, let_go: letGo });
      const after = await this.plan(c);
      return { ok: true, case: after, note: after.draft ? 'A message is ready for you to check.' : 'Noted. Now decide on the rest.' };
    });
  }

  confirmTax(id: string, user: User): Promise<ActionResult> {
    return this.withCase(id, user, 'confirm tax', async (c) => {
      if (c.next?.kind !== 'record_tax') return invalid('This case is not only tax.', c);
      return { ok: true, case: await this.close(c, 'tax_only', userActor(user), `Confirmed ${inr(totalOf(c.parts, 'tax_credit'))} as tax credit.`), note: 'Recorded. Baaki will recognise this next time.' };
    });
  }

  /** The firm has put the correction in its next GST return. The client can see it only after that return. */
  filingFixed(id: string, user: User): Promise<ActionResult> {
    return this.withCase(id, user, 'mark filing fixed', async (c) => {
      if (c.state !== 'fix_ours') return invalid('There is no filing to fix on this case.', c);
      const wrong = (await this.p.books.filings(paidInvoices(c))).filter((f) => f.status !== 'filed').map((f) => f.invoiceNumber);
      await this.p.books.noteCorrection(wrong);
      this.say(c, userActor(user), 'Added the correction to the next GST return.');
      await this.log(userActor(user), 'filing.corrected', c.id, {});
      const after = await this.plan(c);
      return { ok: true, case: after, note: after.state === 'waiting' ? `Baaki will ask on ${shortDay(after.waitingFor!.until!)}, when the client can see it.` : 'The filing still does not look right.' };
    });
  }

  /** The merchant answered a reply themself. The agent goes back to waiting. */
  replyHandled(id: string, user: User): Promise<ActionResult> {
    return this.withCase(id, user, 'mark reply handled', async (c) => {
      if (c.state !== 'decide' || totalOf(c.parts, 'your_call') > 0) return invalid('There is no reply to handle.', c);
      this.say(c, userActor(user), 'Answered the client directly.');
      await this.log(userActor(user), 'reply.handled', c.id, {});
      this.waitFor(c, 'client_reply', addDays(this.today(), REPLY_DAYS), 'Waiting for the client', 'You answered them yourself.');
      return { ok: true, case: await this.save(c), note: 'Noted. Baaki will keep watching for the money.' };
    });
  }

  snooze(id: string, until: Day, user: User): Promise<ActionResult> {
    return this.withCase(id, user, 'snooze', async (c) => {
      if (until <= this.today()) return invalid('Choose a later date.', c);
      this.waitFor(c, 'snooze', until, `Set aside until ${longDay(until)}`, 'You asked Baaki to leave this for now.');
      this.say(c, userActor(user), `Set aside until ${longDay(until)}.`);
      await this.log(userActor(user), 'case.snoozed', c.id, { until });
      return { ok: true, case: await this.save(c), note: `Set aside until ${shortDay(until)}.` };
    });
  }

  closeByMerchant(id: string, reason: string, user: User): Promise<ActionResult> {
    return this.withCase(id, user, 'close', async (c) => {
      const lost = atStake(c.parts);
      if (!(await this.mayGiveUp(c, user, lost))) return this.needsOwner(c, user, lost);
      await this.log(userActor(user), 'case.closed_by_merchant', c.id, { reason: reason.slice(0, 120) });
      return { ok: true, case: await this.close(c, 'closed_by_merchant', userActor(user), `Closed without asking the client. Reason: ${reason || 'not given'}.`), note: 'Closed. Baaki will not ask for this again.' };
    });
  }

  reopen(id: string, user: User): Promise<ActionResult> {
    return this.lock(id, async () => {
      const c = await this.p.store.getCase(id);
      if (!c) return missing;
      if (!canApprove(user.role)) return this.refuse(c, user, 'reopen');
      if (!canReopen(c)) return invalid('Only cases you closed yourself can be reopened.', c);
      const advances = c.outcome!.kind === 'closed_by_merchant' ? [] : c.advances ?? [];
      c.outcome = null;
      c.parts = [...c.parts.map((p): GapPart => (p.answer === 'accepted' ? { ...p, answer: 'your_call', why: 'The client cut this on purpose. Only you can say whether it is fair.' } : p)), ...advances];
      if (advances.length) {
        const back = sum(advances.map((p) => p.amount));
        c.advances = [];
        c.received -= back;
        c.gap += back;
        this.say(c, userActor(user), `Took back the ${inr(back)} advance.`);
      }
      this.say(c, userActor(user), 'Reopened the case.');
      await this.log(userActor(user), 'case.reopened', c.id, {});
      return { ok: true, case: await this.plan(c), note: 'Reopened.' };
    });
  }

  // ===================================================================== Outcome

  private async applyPayment(c: ShortCase, credit: PaymentCredit): Promise<ShortCase> {
    c.credits.push({ id: credit.id, amount: credit.amount, at: credit.receivedAt });
    c.received += credit.amount;
    c.recovered += credit.amount;
    c.gap = c.expected - c.received;
    this.say(c, SYSTEM, `${inr(credit.amount)} arrived.`, 'money');
    await this.settleLinks(c, credit);

    if (c.outcome) {
      c.outcome = { ...c.outcome, kind: 'recovered', recovered: c.recovered };
      this.say(c, AGENT, 'This came after the case was closed. The total has been updated.');
      await this.log(AGENT, 'case.late_payment', c.id, { paise: credit.amount });
      return this.save(c);
    }
    c.version += 1;
    const slack = 100 * c.invoiceNumbers.length;
    const settled = totalOf(c.parts, 'tax_credit') + totalOf(c.parts, 'accepted');
    if (c.gap <= slack) {
      c.parts = [];
      if (c.gap < -slack) c.notes = [`The client paid ${inr(-c.gap)} more than was billed. Please check with them.`];
      return this.close(c, 'recovered', AGENT, `The invoice is now paid in full, with no tax left to claim. ${inr(c.recovered)} came back.`);
    }
    if (Math.abs(c.gap - settled) <= slack) return this.close(c, 'recovered', AGENT, `The balance is in. ${inr(c.recovered)} came back.`);

    const before = c.parts;
    const said = await this.whatFor(c, credit, before, await this.wordsAbout(c, credit));
    const r = await this.countAgain(before, credit.amount, c, said?.ids);
    return this.divide(c, credit.id, before, r, said?.quote);
  }

  /** Puts a divided payment on the case, says how it was divided, and picks the next step. */
  private async divide(c: ShortCase, creditId: string, before: GapPart[], r: Counted, quote?: string): Promise<ShortCase> {
    const client = await this.p.books.client(c.clientId);
    c.notes = [];
    c.lastReplyId = null;
    if (r.how !== 'only') {
      const text = r.to.map((x) => `${inr(x.amount)} towards “${x.title}”`).join(' and ');
      const why = { said: 'The client said what it was for.', exact: 'The amount matches exactly.', oldest: 'The client did not say what it was for, so it went to what was due first.' }[r.how];
      c.timeline.push({ at: this.now(), actor: AGENT, text: `Counted ${text}. ${why}`, ...(quote ? { quote } : {}) });
      if (r.how === 'oldest') c.notes = [`${client.short} did not say what this ${inr(sum(r.to.map((x) => x.amount)))} was for. It was counted towards what was due first.`];
    }
    await this.log(AGENT, 'payment.counted', c.id, { how: r.how, parts: r.to.length });
    c.parts = this.addUp(r, c.gap);
    if (r.over > 100 * c.invoiceNumbers.length) {
      c.notes = [TOO_MUCH];
      c.confidence = 'likely';
      return this.plan(c);
    }

    // Money that nobody has explained, or tax on an invoice that was paid late, may be the client's usual tax. A known reason never is.
    const loose = (p: GapPart) => p.cause === 'unexplained' && !p.evidence?.length;
    if (r.tax > 0 || c.parts.some(loose)) {
      const known = c.parts.filter((p) => p.answer !== 'tax_credit' && !loose(p));
      const tax = await this.taxOnly(c, c.gap - sum(known.map((p) => p.amount)));
      if (tax) {
        c.parts = order([...tax.parts, ...known]);
        if (tax.confidence !== 'confirmed') c.confidence = 'likely';
        else if (!stillOpen(c)) return this.close(c, 'recovered', AGENT, `The balance is in, after the usual tax of ${inr(totalOf(c.parts, 'tax_credit'))}. ${inr(c.recovered)} came back.`);
      } else if (c.parts.some(loose) && !c.parts.some((p) => p.basis === 'merchant' || p.answer === 'accepted' || p.contested)) return this.investigate(c, [], { whole: true });
    }
    c.counted = { creditId, before, after: c.parts, how: r.how };
    return this.plan(c);
  }

  private async countAgain(parts: GapPart[], amount: Paise, c: ShortCase, said?: string[]): Promise<Counted> {
    const filings = await this.filings({ ...c, parts });
    return countPayment({ parts, amount, today: this.today(), from: (p) => dueFrom(p, filings), slack: 100 * c.invoiceNumbers.length, ...(said ? { said } : {}) });
  }

  /** The parts must always add up to what is missing. Tax on an invoice that was paid late joins the tax, and so does rounding. */
  private addUp(r: Counted, missing: Paise): GapPart[] {
    const off = missing - sum(r.parts.map((p) => p.amount));
    if (!off) return r.parts;
    // More came in than was open. Everything else is paid, so the tax must be lower than it looked. The merchant confirms it.
    if (r.over > 0 && off < 0) return [{ id: 'tds', cause: 'tds', answer: 'tax_credit', amount: missing, title: 'Tax deducted by the client', why: 'This is all that is left after the last payment. It is less than the tax the client named.', basis: 'arithmetic' }];
    const at = r.parts.find((p) => p.answer === 'tax_credit') ?? (r.tax ? null : r.parts[0]);
    if (!at) return order([{ id: 'tds', cause: 'tds', answer: 'tax_credit', amount: off, title: 'Tax deducted by the client', why: 'Tax on an invoice that was paid later.', basis: 'arithmetic' }, ...r.parts]);
    return r.parts.map((p) => (p === at ? { ...p, amount: p.amount + off, ...(r.tax ? { why: `${p.why} This includes ${inr(r.tax)} on an invoice that was paid later.` } : {}) } : p));
  }

  /** What the client wrote about this payment: the note that came with it, and their last reply before it. */
  private async wordsAbout(c: ShortCase, credit: PaymentCredit): Promise<SourceDoc[]> {
    const client = await this.p.books.client(c.clientId);
    const reply = c.lastReplyId ? await this.p.books.document(c.lastReplyId) : null;
    const note: SourceDoc[] = credit.note ? [{ id: 'payment_note', clientId: c.clientId, kind: 'note', title: 'Note sent with the payment', from: client.name, date: dayOf(credit.receivedAt), text: credit.note }] : [];
    return [...note, ...(reply ? [reply] : [])].map((d) => ({ ...d, text: maskIdentifiers(d.text) }));
  }

  /** Reads which of the open amounts the client meant. The model is asked only when there is a choice and there are words to read. */
  private async whatFor(c: ShortCase, credit: { amount: Paise; at?: Instant; receivedAt?: Instant }, parts: GapPart[], docs: SourceDoc[]): Promise<{ ids: string[]; quote: string } | null> {
    const open = parts.filter((p) => p.answer !== 'tax_credit' && p.answer !== 'accepted');
    if (open.length < 2 || !docs.length) return null;
    const [client, firm] = await Promise.all([this.p.books.client(c.clientId), this.p.books.firm()]);
    const read = await this.readPaid(c, client, firm.name, { amount: credit.amount, on: dayOf(credit.receivedAt ?? credit.at ?? this.now()) }, open, docs);
    const real = read.payment_is_for.filter((x) => open.some((p) => p.id === x.id) && docs.some((d) => d.id === x.source_id && quoteIsIn(x.quote, d.text)));
    if (real.length < read.payment_is_for.length) await this.log(AGENT, 'evidence.rejected', c.id, { kind: 'payment', why: 'The quote or the reason does not exist' });
    return real.length ? { ids: [...new Set(real.map((x) => x.id))], quote: real[0]!.quote } : null;
  }

  /** The client explained a payment after it came. Divides it again, unless something else has changed since. */
  private async divideAgain(c: ShortCase, doc: SourceDoc): Promise<boolean> {
    const last = c.counted;
    const credit = c.credits.at(-1);
    if (!last || !credit || last.creditId !== credit.id || last.how === 'said' || last.how === 'only' || stable(last.after) !== stable(c.parts)) return false;
    const said = await this.whatFor(c, credit, last.before, [doc]);
    if (!said) return false;
    credit.said = said.ids;
    await this.divide(c, credit.id, last.before, await this.countAgain(last.before, credit.amount, c, said.ids), said.quote);
    return true;
  }

  /** Returns a tax-only explanation of an amount, if there is one. Arithmetic and past behaviour only, no model. */
  private async taxOnly(c: ShortCase, amount: Paise): Promise<{ parts: GapPart[]; confidence: ShortCase['confidence'] } | null> {
    if (amount <= 0) return null;
    const [client, invoices, habits] = await Promise.all([this.p.books.client(c.clientId), this.p.books.invoices(c.invoiceNumbers), this.p.store.getHabits()]);
    const rate = c.parts.find((p) => p.cause === 'tds' && p.rate && p.basis !== 'arithmetic')?.rate;
    const known = rate ? [{ id: 'this_case', clientId: client.id, kind: 'tds_rate' as const, rate, onTotal: false, times: 1, lastSeen: this.today() }] : [];
    const ex = explain({ client, invoices, received: c.expected - amount, claims: [], habits: [...known, ...habits.filter((h) => h.clientId === client.id && h.kind === 'tds_rate')] });
    // A rate that this case has already shown cannot turn into another one.
    return ex.parts.every((p) => p.answer === 'tax_credit' && (!rate || p.cause !== 'tds' || p.rate === rate)) ? ex : null;
  }

  /** A client replied. The model says what the reply means. Code decides what to do about it. */
  onReply(doc: SourceDoc): Promise<{ status: 'duplicate' | 'no_case' | 'handled'; caseId: string | null }> {
    const key = `mail:${doc.id}`;
    return this.lock(`client:${doc.clientId}`, async () => {
      const { store, books } = this.p;
      if (await store.isDone(key)) return { status: 'duplicate', caseId: null };
      const found = (await store.listCases()).filter((c) => c.clientId === doc.clientId && c.state !== 'closed' && c.sent.length)
        .sort((a, b) => Date.parse(b.sent.at(-1)!.at) - Date.parse(a.sent.at(-1)!.at))[0];
      if (!found) return { status: 'no_case', caseId: null };

      await this.lock(found.id, async () => {
        const c = await this.mustGet(found.id);
        const client = await books.client(c.clientId);
        const text = maskIdentifiers(doc.text);
        const last = c.sent.at(-1)!;
        const r = await this.ask('reply', (m) => m.readReply({
          client: client.name, asked_for: last.amount ? inr(last.amount) : 'an explanation', about: c.invoiceNumbers.join(', '),
          reply_date: `${WEEKDAY[new Date(`${doc.date}T00:00:00Z`).getUTCDay()]} ${doc.date}`, reply: text,
        }), (x) => ReplySchema.parse(x), c.id);
        const read: ReplyOutput = quoteIsIn(r.value.quote, text) ? r.value : { ...r.value, meaning: 'unclear', quote: text.slice(0, 140) };
        if (read.suspicious_text && quoteIsIn(read.suspicious_text, text)) {
          c.suspicious.push({ sourceId: doc.id, quote: read.suspicious_text });
          this.say(c, SYSTEM, 'The reply contained instructions aimed at this system. They were ignored.', 'warning');
          await this.log(AGENT, 'reply.instructions_ignored', c.id, {});
        }
        c.lastReplyAt = this.now();
        c.docIds = [...new Set([...c.docIds, doc.id])];
        c.timeline.push({ at: this.now(), actor: { type: 'client' }, kind: 'reply', text: REPLY_WORDS[read.meaning], quote: read.quote });
        await this.log(AGENT, 'reply.read', c.id, { meaning: read.meaning, by: r.by });
        c.lastReplyId = doc.id;
        // The reply may explain what the last payment was for. If that is all it says, nothing else has to be done.
        if ((await this.divideAgain(c, { ...doc, text })) && (c.state === 'closed' || read.meaning === 'unclear' || read.meaning === 'paid')) return;
        await this.actOnReply(c, read, doc, client);
      });
      await store.markDone(key);
      return { status: 'handled', caseId: found.id };
    });
  }

  private async actOnReply(c: ShortCase, r: ReplyOutput, doc: SourceDoc, client: Client): Promise<ShortCase> {
    if (r.meaning === 'auto_reply') {
      this.say(c, AGENT, 'This is an automatic reply. Still waiting.');
      return this.save(c);
    }
    c.version += 1;
    if (r.meaning === 'stop_contact') {
      const controls = await this.p.store.getControls();
      await this.p.store.putControls({ ...controls, blockedClients: [...new Set([...controls.blockedClients, client.id])] });
      this.waitFor(c, 'client_reply', null, `Messages to ${client.short} are off`, 'They asked not to be contacted. Only the owner can switch messages on again.');
      this.say(c, AGENT, `Baaki will not message ${client.short} again.`, 'warning');
      await this.log(AGENT, 'client.blocked', c.id, {});
      return this.save(c);
    }
    // We asked a question, so whatever they wrote is evidence. Read it like any other document.
    if (c.sent.at(-1)!.kind === 'ask_question' && r.meaning !== 'wrong_person') return this.investigate(c, [doc], { answered: true });

    switch (r.meaning) {
      case 'will_pay': {
        const day = r.date && r.date >= doc.date && daysBetween(doc.date, r.date) <= 120 ? r.date : null;
        const until = day ?? addDays(this.today(), 7);
        this.waitFor(c, 'client_promise', until, day ? `Waiting for ${dayName(day)}` : `Waiting for ${client.short} to pay`, day ? 'The client named this day. Baaki will not remind them before it.' : 'The client agreed but gave no date. Baaki will check again in a week.');
        this.say(c, AGENT, day ? `Waiting for ${dayName(day)}. No reminder before then.` : 'No date was given. Baaki will check again in a week.');
        return this.save(c);
      }
      case 'paid':
        this.waitFor(c, 'client_promise', addDays(this.today(), 2), 'Checking for the payment', 'The client says it is paid. No matching credit has arrived yet.');
        this.say(c, AGENT, 'No matching credit has arrived yet. Baaki will check for two days.');
        return this.save(c);
      case 'disputes': {
        // Only what we asked for is in dispute. Money that is due later, or that we never mentioned, stays as it was.
        const about = c.sent.at(-1)!.about ?? [];
        const hit = c.parts.filter((p) => canAskFor(p) && about.includes(p.id));
        if (!hit.length) return this.merchantReads(c, 'The client disagrees, but not with anything that is still open.');
        c.parts = order(c.parts.map((p): GapPart => (!hit.includes(p) ? p : {
          id: hit.length === 1 ? 'disputed' : p.id.startsWith('disputed') ? p.id : `disputed_${p.id}`, cause: 'deduction', answer: 'your_call', amount: p.amount,
          title: hit.length === 1 ? 'The client disagrees' : p.id.startsWith('disputed') ? p.title : `The client disagrees: ${lowerFirst(p.title)}`,
          why: 'Read their reply, then decide.', basis: 'document', evidence: [{ sourceId: doc.id, quote: r.quote }], reason: r.quote,
        })));
        return this.plan(c);
      }
      case 'says_it_is_tax':
        this.say(c, AGENT, 'The client says this was tax. Checking the explanation again.', 'warning');
        await this.log(AGENT, 'chase.questioned', c.id, {});
        return this.investigate(c, [doc]);
      case 'needs_document':
        // Only answer with documents the firm really holds.
        if (r.document === 'invoice_copy' || (r.document === 'filing_proof' && c.parts.some((p) => p.cause === 'gst_hold'))) return this.plan(c, { clientAsked: r.quote });
        return this.merchantReads(c, 'The client needs something Baaki does not have.');
      case 'wrong_person':
        return this.merchantReads(c, 'Someone else handles this. Baaki only writes to saved contacts.');
      default:
        return this.merchantReads(c, 'Baaki is not sure what this reply means.');
    }
  }

  private merchantReads(c: ShortCase, reason: string): Promise<ShortCase> {
    Object.assign(c, { state: 'decide', draft: null, scheduled: null, waitingFor: null });
    c.next = { kind: 'merchant_decides', amount: 0, title: 'Read the reply and answer it', reason };
    return this.save(c);
  }

  private waitFor(c: ShortCase, what: NonNullable<ShortCase['waitingFor']>['what'], until: Day | null, title: string, reason: string): void {
    Object.assign(c, { state: 'waiting', waitingFor: { what, until }, draft: null, scheduled: null, error: null });
    c.next = { kind: 'wait', amount: 0, title, reason, ...(until ? { until } : {}) };
    c.version += 1;
  }

  // ===================================================================== Time

  /** Called on a schedule. Moves cases whose date has come. */
  async tick(): Promise<void> {
    const ids = (await this.p.store.listCases()).filter((c) => c.state === 'waiting' || c.state === 'sent').map((c) => c.id);
    for (const id of ids) await this.lock(id, async () => this.wake(await this.mustGet(id)));
  }

  private async wake(c: ShortCase): Promise<void> {
    if (c.scheduled) {
      if (Date.parse(c.scheduled.at) > Date.parse(this.now())) return;
      const g = await this.check(c, c.scheduled.version, 'accounts');
      if (g.result === 'pass') { await this.send(c, c.scheduled.approvedBy, g); return; }
      if (g.result === 'later') { c.scheduled.at = g.sendAt!; await this.save(c); return; }
      Object.assign(c, { scheduled: null, state: 'ready', waitingFor: null });
      this.say(c, AGENT, `Held back. ${g.firstFailure}.`, 'warning');
      await this.log(AGENT, 'send.blocked', c.id, { why: g.firstFailure ?? '' });
      await this.save(c);
      return;
    }
    const w = c.waitingFor;
    if (!w?.until) return;

    if (w.what === 'client_promise' || w.what === 'client_reply') {
      if (this.today() <= w.until || !c.sent.length) return;
      const why = w.what === 'client_promise' ? `${shortDay(w.until)} has passed and the money is not here.` : 'There has been no answer for five days.';
      c.version += 1;
      this.say(c, AGENT, why);
      const step = await this.step(c);
      if (step.kind === 'follow_up') await this.prepare(c, { ...step, title: `Follow up on ${inr(step.amount)}`, reason: why }, { promisedOn: w.what === 'client_promise' ? w.until : null });
      else if (step.amount > 0) await this.plan(c); // Something else has become due since the last message.
      else await this.merchantReads(c, `${why} A phone call may be quicker.`);
      return;
    }
    if (this.today() < w.until) return;
    if (w.what === 'credit_visible') this.say(c, AGENT, 'The client can now see the invoice in their GST statement.');
    if (w.what === 'due_date') this.say(c, AGENT, 'The agreed date has come.');
    await this.plan(c);
  }

  /** Sends without a click only when the owner has switched on a rule for this client. Every other check still applies. */
  private async useRule(c: ShortCase): Promise<ShortCase> {
    // The owner agreed to send proof and ask for GST. A message that asks for anything else still needs a person.
    if (c.draft?.kind !== 'send_proof' || c.parts.some((p) => c.next?.about?.includes(p.id) && p.cause !== 'gst_hold')) return c;
    const rule = (await this.p.store.getRules()).find((r) => r.clientId === c.clientId && r.kind === 'send_proof_on_14th' && r.status === 'on');
    if (!rule) return c;
    const g = await this.check(c, c.version, 'accounts');
    if (g.result === 'block') return c;
    this.say(c, AGENT, `Using the standing rule that ${rule.changedBy ?? 'the owner'} switched on.`);
    await this.log(AGENT, 'rule.used', c.id, { rule: rule.id });
    const by = `Standing rule (${rule.changedBy ?? 'owner'})`;
    const r = g.result === 'later' ? await this.schedule(c, by, g) : await this.send(c, by, g);
    return r.case ?? c;
  }

  // ===================================================================== Controls

  async setPaused(paused: boolean, user: User): Promise<ControlResult> {
    if (!canApprove(user.role)) return this.refuseControl(user, 'pause', 'Your role can view cases but not change them.');
    await this.p.store.putControls({ ...(await this.p.store.getControls()), paused });
    await this.log(userActor(user), paused ? 'agent.paused' : 'agent.resumed', null, {});
    return { ok: true, message: paused ? 'Paused. No message will be sent.' : 'Running again.' };
  }

  async updateControls(patch: Partial<Omit<Controls, 'paused'>>, user: User): Promise<ControlResult> {
    if (!canChangeControls(user.role)) return this.refuseControl(user, 'change controls');
    await this.p.store.putControls({ ...(await this.p.store.getControls()), ...patch });
    await this.log(userActor(user), 'controls.changed', null, { fields: Object.keys(patch).join(' ') });
    return { ok: true, message: 'Saved.' };
  }

  async setRule(id: string, status: 'on' | 'off', user: User): Promise<ControlResult> {
    if (!canChangeControls(user.role)) return this.refuseControl(user, 'change a standing rule');
    const rules = await this.p.store.getRules();
    if (!rules.some((r) => r.id === id)) return { ok: false, message: 'That rule does not exist.' };
    await this.p.store.putRules(rules.map((r) => (r.id === id ? { ...r, status, changedBy: user.name, changedAt: this.now() } : r)));
    await this.log(userActor(user), `rule.${status}`, null, { rule: id });
    return { ok: true, message: status === 'on' ? 'On. Baaki will send filing proof to this client without asking you.' : 'Off. You approve every message.' };
  }

  // ===================================================================== Shared

  private async close(c: ShortCase, kind: Outcome['kind'], actor: Actor, text: string): Promise<ShortCase> {
    await this.settleLinks(c);
    c.outcome = { kind, recovered: c.recovered, closedAt: this.now() };
    Object.assign(c, { state: 'closed', draft: null, scheduled: null, waitingFor: null, error: null, next: null });
    this.say(c, actor, text, kind === 'recovered' ? 'money' : undefined);
    const client = await this.p.books.client(c.clientId);
    const { habits, rules, learned } = learnFrom(c, client, await this.p.store.getHabits(), await this.p.store.getRules());
    await this.p.store.putHabits(habits);
    await this.p.store.putRules(rules);
    learned.forEach((t) => this.say(c, AGENT, t, 'learned'));
    await this.log(actor, 'case.closed', c.id, { outcome: kind, recovered: c.recovered });
    return this.save(c);
  }

  /** Calls the model with a time limit and one retry. Falls back to rules, and says so. */
  private async ask<T>(job: string, call: (m: Llm) => Promise<unknown>, parse: (x: unknown) => T, caseId: string): Promise<{ value: T; by: Llm['label'] }> {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        return { value: parse(await withTimeout(call(this.p.llm), this.timeoutMs)), by: this.p.llm.label };
      } catch (e) {
        await this.log(SYSTEM, 'model.failed', caseId, { job, attempt, error: e instanceof Error ? e.name : 'unknown' });
      }
    }
    return { value: parse(await call(this.p.fallback)), by: this.p.fallback.label };
  }

  private withCase(id: string, user: User, what: string, run: (c: ShortCase) => Promise<ActionResult>): Promise<ActionResult> {
    return this.lock(id, async () => {
      const c = await this.p.store.getCase(id);
      if (!c) return missing;
      if (!canApprove(user.role)) return this.refuse(c, user, what);
      if (c.state === 'closed') return invalid('This case is already closed.', c);
      return run(c);
    });
  }
  private withDraft(id: string, user: User, what: string, run: (c: ShortCase, d: Draft) => Promise<ActionResult>): Promise<ActionResult> {
    return this.withCase(id, user, what, async (c) => {
      if (!c.draft) return invalid('There is no message on this case.', c);
      if (c.scheduled) return invalid('Take back the approval before changing the message.', c);
      return run(c, c.draft);
    });
  }

  private async refuse(c: ShortCase, user: User, what: string): Promise<ActionResult> {
    await this.log(userActor(user), 'permission.refused', c.id, { tried: what });
    return { ok: false, reason: 'forbidden', message: 'Your role can view cases but not change them.', case: c };
  }
  private async mayGiveUp(c: ShortCase, user: User, amount: Paise): Promise<boolean> { return canGiveUp(user.role, c.parts, amount, await this.p.store.getControls()); }
  private async needsOwner(c: ShortCase, user: User, amount: Paise): Promise<ActionResult> {
    await this.log(userActor(user), 'permission.refused', c.id, { tried: 'give up money', paise: amount });
    return { ok: false, reason: 'forbidden', message: `Letting go of ${inr(amount)} needs the owner.`, case: c };
  }
  private async refuseControl(user: User, what: string, message = 'Only the owner can do this.'): Promise<ControlResult> {
    await this.log(userActor(user), 'permission.refused', null, { tried: what });
    return { ok: false, message };
  }

  /** One change at a time for each client and each case, so two clicks can never run side by side. */
  private async lock<T>(id: string, run: () => Promise<T>): Promise<T> {
    const before = this.locks.get(id) ?? Promise.resolve();
    const mine = before.catch(() => undefined).then(run);
    this.locks.set(id, mine);
    try { return await mine; } finally { if (this.locks.get(id) === mine) this.locks.delete(id); }
  }

  private async mustGet(id: string): Promise<ShortCase> {
    const c = await this.p.store.getCase(id);
    if (!c) throw new Error(`No case ${id}`);
    return c;
  }
  private async save(c: ShortCase): Promise<ShortCase> { await this.p.store.putCase(c); return c; }
  private say(c: ShortCase, actor: Actor, text: string, kind?: TimelineItem['kind']): void { c.timeline.push({ at: this.now(), actor, text, ...(kind ? { kind } : {}) }); }
  private log(actor: Actor, action: string, caseId: string | null, detail: LogEntry['detail']): Promise<LogEntry> {
    return this.p.store.appendLog((last) => nextEntry(last, { at: this.now(), actor, action, caseId, detail }));
  }
  private now(): Instant { return this.p.clock.now(); }
  private today(): Day { return dayOf(this.now()); }
}

// ---------- Words and small helpers ----------

const missing: ActionResult = { ok: false, reason: 'not_found', message: 'That case does not exist.' };
const invalid = (message: string, c: ShortCase): ActionResult => ({ ok: false, reason: 'invalid', message, case: c });
const userActor = (u: User): Actor => ({ type: 'user', name: u.name, role: u.role });
const firstName = (n: string): string => n.split(' ')[0]!;
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Invoices this payment did cover. GST can only be held on these. */
const paidInvoices = (c: ShortCase): string[] => {
  const missed = c.parts.flatMap((p) => (p.cause === 'invoice_missed' ? p.invoiceNumbers ?? [] : []));
  return c.invoiceNumbers.filter((n) => !missed.includes(n));
};

const ANSWER_WORDS = { tax_credit: 'is tax credit', yours: 'is yours', your_call: 'needs your decision', unclear: 'is unclear', accepted: 'was accepted by you' } as const;

const TOO_MUCH = 'More money came in than was open, so the tax is lower than it looked. Please check it with the client.';
const stillOpen = (c: ShortCase): boolean => c.parts.some((p) => p.answer !== 'tax_credit' && p.answer !== 'accepted');

export type Correction = Extract<Reason, 'tds' | 'gst_hold' | 'deduction' | 'invoice_missed' | 'advance'>;
export const CORRECTIONS = {
  tds: { answer: 'tax_credit', title: 'Tax deducted by the client' },
  gst_hold: { answer: 'yours', title: 'GST held back' },
  deduction: { answer: 'your_call', title: 'Deduction by the client' },
  invoice_missed: { answer: 'yours', title: 'Left out by mistake' },
} as const;

const REPLY_WORDS: Record<ReplyOutput['meaning'], string> = {
  will_pay: 'Agreed to pay.', paid: 'Says it is already paid.', needs_document: 'Asked for a document.', disputes: 'Disagrees with the balance.', says_it_is_tax: 'Says this was tax.',
  wrong_person: 'Says someone else handles this.', stop_contact: 'Asked not to be contacted.', auto_reply: 'Sent an automatic reply.', unclear: 'Replied.',
};

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Object.assign(new Error('The model took too long'), { name: 'ModelTimeout' })), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

export const isOpen = (s: CaseState): boolean => s !== 'closed';
export { CAUSE_WORDS };
