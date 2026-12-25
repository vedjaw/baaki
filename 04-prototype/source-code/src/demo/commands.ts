import { z } from 'zod';
import type { Llm, Store } from '../agent/ports.ts';
import type { Role } from '../core/types.ts';
import { RecordedLlm } from '../adapters/llm-recorded.ts';
import type { SeedData } from '../adapters/mocks.ts';
import type { CommandResult } from '../agent/commands.ts';
import { World, type Arrival, type DemoReply, type History } from './world.ts';
import { inr } from '../core/money.ts';
import { clockTime, dayName, dayOf, instant, longDay } from '../core/dates.ts';

/** Controls for showing the prototype. They play the client, the bank and the calendar. They are not part of the product. */
export const DemoCommand = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('go_to'), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/).optional() }),
  z.strictObject({ type: z.literal('arrive'), id: z.string().max(80) }),
  z.strictObject({ type: z.literal('reply'), clientId: z.string().max(80), replyId: z.string().max(80) }),
  z.strictObject({ type: z.literal('pay'), caseId: z.string().max(120), amount: z.number().int().positive().describe('paise') }),
  z.strictObject({ type: z.literal('same_webhook_again') }),
  z.strictObject({ type: z.literal('model'), down: z.boolean() }),
  z.strictObject({ type: z.literal('mail_fails_once') }),
  z.strictObject({ type: z.literal('reset') }),
]);
export type DemoCommand = z.infer<typeof DemoCommand>;

export interface DemoData { seed: SeedData; history: History; replies: DemoReply[]; arrivals: Arrival[] }

/** What the demo bar needs to know. */
export interface DemoInfo {
  people: { name: string; role: Role; title: string }[];
  replies: { id: string; clientId: string; label: string }[];
  arrivals: { id: string; label: string; ready: boolean; trouble: boolean }[];
  modelDown: boolean;
  mailWillFail: boolean;
  model: string;
}

/** Holds the current demo world and can start it again from the beginning. */
export class DemoHost {
  world!: World;
  private arrived = new Set<string>();
  /** `pace` 1 replays each recorded answer at the speed Claude really took. */
  constructor(readonly data: DemoData, private readonly llm: Llm, private readonly makeStore: () => Store, private readonly pace = 0) {}

  private get recorded(): RecordedLlm | null { return this.llm instanceof RecordedLlm ? this.llm : null; }

  async start(): Promise<this> {
    this.arrived.clear();
    if (this.recorded) Object.assign(this.recorded, { down: false, pace: 0 });
    this.world = await new World(this.data.seed, this.data.history, this.llm, this.makeStore()).start();
    if (this.recorded) this.recorded.pace = this.pace;
    return this;
  }

  info(): DemoInfo {
    const today = dayOf(this.world.clock.now());
    return {
      people: this.data.seed.people,
      replies: this.data.replies.map(({ id, clientId, label }) => ({ id, clientId, label })),
      arrivals: this.data.arrivals.map((a) => ({ id: a.id, label: a.label, ready: a.day === today && !this.arrived.has(a.id), trouble: !!a.trouble })),
      modelDown: this.recorded?.down ?? false,
      mailWillFail: this.world.mail.failNext,
      model: this.recorded ? `Claude Opus 5.6, recorded ${this.recorded.recordedOn}` : this.llm.label === 'rules' ? 'Rules only' : 'Claude Opus 5.6, live',
    };
  }

  async run(cmd: DemoCommand): Promise<CommandResult> {
    const w = this.world;
    const ok = (message: string): CommandResult => ({ ok: true, message });
    const no = (message: string): CommandResult => ({ ok: false, message });
    switch (cmd.type) {
      case 'go_to': {
        if (instant(cmd.day, cmd.time) <= w.clock.now()) return no('Time only moves forward. Use “Start again” to go back.');
        // Nobody watches the agent work overnight, so this part does not replay the waiting time.
        if (this.recorded) this.recorded.pace = 0;
        try { await w.moveTo(cmd.day, cmd.time); } finally { if (this.recorded) this.recorded.pace = this.pace; }
        return ok(`It is now ${dayName(cmd.day)}, ${clockTime(w.clock.now())}.`);
      }
      case 'arrive': {
        const a = this.data.arrivals.find((x) => x.id === cmd.id);
        if (!a || a.day !== dayOf(w.clock.now()) || this.arrived.has(a.id)) return no('This payment has already arrived, or its day has passed.');
        this.arrived.add(a.id);
        await w.pay(`evt_${a.id}`, { ...a.credit, receivedAt: w.clock.now() });
        return ok('A new short payment was read and explained.');
      }
      case 'reply': {
        const r = this.data.replies.find((x) => x.clientId === cmd.clientId && x.id === cmd.replyId);
        if (!r) return no('That reply does not exist.');
        const day = dayOf(w.clock.now());
        // Claude's saved answers are found by the exact input, and that includes this id. Only a repeat of the same reply gets a new one.
        const repeat = await w.store.isDone(`mail:${r.doc.id}`);
        const out = await w.clientReplies({ ...r.doc, id: repeat ? `${r.doc.id}@${w.clock.now()}` : r.doc.id, date: day });
        return out.status === 'handled' ? ok('The client’s reply has been read.') : out.status === 'duplicate' ? no('This reply was already read.') : no('Nothing has been sent to this client yet.');
      }
      case 'pay': {
        const c = await w.store.getCase(cmd.caseId);
        if (!c) return no('That case does not exist.');
        await w.clientPays(cmd.caseId, cmd.amount);
        return ok(`${inr(cmd.amount)} arrived.`);
      }
      case 'same_webhook_again': {
        if (!w.lastPayment) return no('No payment has arrived yet.');
        const r = await w.service.onPayment(w.lastPayment);
        return r.status === 'duplicate' ? ok('The same payment event came twice. The second one was ignored.') : no('The event was not recognised as a repeat.');
      }
      case 'model':
        if (!this.recorded) return no('This works only with recorded output.');
        this.recorded.down = cmd.down;
        return ok(cmd.down ? 'Claude is now unavailable. Rules and templates take over.' : 'Claude is available again.');
      case 'mail_fails_once':
        w.mail.failNext = true;
        return ok('The next email will fail to send.');
      case 'reset':
        await this.start();
        return ok('Started again from 16 December 2026.');
    }
  }
}
