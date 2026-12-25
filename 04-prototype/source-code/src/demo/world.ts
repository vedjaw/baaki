import type { Habit, PaymentCredit, SourceDoc } from '../core/types.ts';
import type { Llm, Store } from '../agent/ports.ts';
import { AgentService, type ActionResult, type PaymentEvent, type User } from '../agent/service.ts';
import { DemoClock, MockBooks, MockMail, MockRazorpay, type SeedData } from '../adapters/mocks.ts';
import { MemoryStore } from '../adapters/store-memory.ts';
import { RulesLlm } from '../adapters/llm-rules.ts';
import { dayOf, instant, type Day, type Instant } from '../core/dates.ts';
import type { Paise } from '../core/money.ts';

type HistoryEvent =
  | { type: 'payment'; eventId: string; credit: PaymentCredit }
  | { type: 'tick'; at: Instant }
  | { type: 'approve'; at: Instant; case: string; user: string }
  | { type: 'reply'; at: Instant; doc: SourceDoc };

export interface History { notice: string; today: Instant; habits: Habit[]; events: HistoryEvent[] }
export interface DemoReply { id: string; clientId: string; label: string; doc: SourceDoc }
/** A payment that arrives while the demo is running, on the day its documents were written for. */
export interface Arrival { id: string; day: Day; label: string; /** Listed under “Something goes wrong”. */ trouble?: boolean; credit: Omit<PaymentCredit, 'receivedAt'> }

/** One merchant's world: the real agent, mock systems around it, and a clock that can be moved. */
export class World {
  readonly clock: DemoClock;
  readonly razorpay = new MockRazorpay();
  readonly mail = new MockMail();
  readonly books: MockBooks;
  readonly service: AgentService;
  lastPayment: PaymentEvent | null = null;

  constructor(readonly seed: SeedData, readonly history: History, readonly llm: Llm, readonly store: Store = new MemoryStore(), timeoutMs?: number) {
    this.clock = new DemoClock(history.events[0]?.type === 'payment' ? history.events[0].credit.receivedAt : history.today);
    this.books = new MockBooks(seed, () => dayOf(this.clock.now()));
    this.service = new AgentService({ store, llm, fallback: new RulesLlm(), razorpay: this.razorpay, mail: this.mail, books: this.books, clock: this.clock }, timeoutMs);
  }

  user(name: string): User {
    const p = this.seed.people.find((x) => x.name === name);
    if (!p) throw new Error(`Unknown person ${name}`);
    return { name: p.name, role: p.role };
  }
  as(role: User['role']): User { return this.user(this.seed.people.find((p) => p.role === role)!.name); }

  /** Replays the past two weeks through the agent, so today's screen is the result of running it. */
  async start(): Promise<this> {
    if ((await this.store.listCases()).length) return this.resume();
    await this.store.putHabits(this.history.habits);
    for (const e of this.history.events) {
      this.clock.set(e.type === 'payment' ? e.credit.receivedAt : e.at);
      if (e.type === 'payment') await this.pay(e.eventId, e.credit);
      else if (e.type === 'tick') await this.service.tick();
      else if (e.type === 'reply') await this.service.onReply(e.doc);
      else {
        const c = await this.store.getCase(e.case);
        const r: ActionResult = await this.service.approve(e.case, c?.version ?? 0, this.user(e.user));
        if (!r.ok) throw new Error(`History could not be replayed: ${r.message}`);
      }
    }
    this.clock.set(this.history.today);
    return this;
  }

  /** A saved database already holds the cases. Only the mock bank and the clock need setting up again. */
  private async resume(): Promise<this> {
    for (const e of this.history.events) if (e.type === 'payment') this.books.addPayment(e.credit);
    this.clock.set((await this.store.log()).at(-1)?.at ?? this.history.today);
    return this;
  }

  async pay(eventId: string, credit: PaymentCredit) {
    this.books.addPayment(credit);
    this.lastPayment = { eventId, credit };
    return this.service.onPayment({ eventId, credit });
  }

  /** The client pays an amount against an open case. */
  async clientPays(caseId: string, amount: Paise, eventId = `evt_${caseId}_${amount}_${this.clock.now()}`) {
    const c = await this.store.getCase(caseId);
    if (!c) throw new Error('No such case');
    const link = c.links.find((l) => l.id === c.sent.at(-1)?.linkId)?.reference;
    return this.pay(eventId, { id: `pay_${eventId}`, clientId: c.clientId, amount, receivedAt: this.clock.now(), reference: 'NEFT', invoiceNumbers: c.invoiceNumbers, ...(link ? { linkReference: link } : {}) });
  }

  async clientReplies(doc: SourceDoc) {
    this.books.addDocument({ ...doc, invoices: [] });
    return this.service.onReply(doc);
  }

  /** Moves the clock and lets the agent act on anything that has become due. */
  async moveTo(day: Day, time = '10:30') {
    this.clock.set(instant(day, time));
    await this.service.tick();
  }
}
