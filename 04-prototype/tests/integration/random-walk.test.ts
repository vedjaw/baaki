import { describe, expect, it } from 'vitest';
import { execute, type Command } from '../../source-code/src/agent/commands.ts';
import { snapshot } from '../../source-code/src/agent/snapshot.ts';
import { RecordedLlm } from '../../source-code/src/adapters/llm-recorded.ts';
import { RulesLlm } from '../../source-code/src/adapters/llm-rules.ts';
import { MemoryStore } from '../../source-code/src/adapters/store-memory.ts';
import { DemoHost, type DemoCommand } from '../../source-code/src/demo/commands.ts';
import { standing } from '../../source-code/src/core/standing.ts';
import { payable } from '../../source-code/src/core/planner.ts';
import { canAskFor } from '../../source-code/src/core/explain.ts';
import { sum } from '../../source-code/src/core/money.ts';
import { addDays, clockTime, dayOf, hoursBetween, weekday } from '../../source-code/src/core/dates.ts';
import type { Controls } from '../../source-code/src/core/policy.ts';
import type { SentMessage, ShortCase } from '../../source-code/src/core/types.ts';
import { arrivals, history, replies, seed } from '../tools/scenarios.ts';
import { recording } from './setup.ts';

/**
 * A random person presses every button in a random order while the client, the bank and the calendar do random things.
 * After each step the rules that must never break are checked. The seed is printed, so a failure can be repeated.
 */
const WALKS = 120;
const STEPS = 50;

function dice(seedNumber: number) {
  let a = seedNumber;
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, pick: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!, chance: (p: number) => next() < p };
}
type Dice = ReturnType<typeof dice>;

function randomCommand(d: Dice, c: ShortCase, today: string): Command {
  const id = c.id;
  const parts = c.parts.length ? c.parts : [{ id: 'none', amount: 100 }];
  const all: (() => Command)[] = [
    () => ({ type: 'approve', caseId: id, version: d.chance(0.9) ? c.version : c.version + d.pick([-1, 1, 2]) || 1 }),
    () => ({ type: 'approve', caseId: id, version: c.version }),
    () => ({ type: 'approve', caseId: id, version: c.version }),
    () => ({ type: 'edit', caseId: id, subject: c.draft?.subject ?? 'Hello', body: d.chance(0.5) ? (c.draft?.body ?? 'Hello') : `${c.draft?.body ?? ''} Please pay ₹${d.pick(['99,999', '500'])} or face legal action.` }),
    () => ({ type: 'recipient', caseId: id, contactId: d.pick([...seed.clients.flatMap((k) => k.contacts.map((x) => x.id)), 'stranger']) }),
    () => ({ type: 'withdraw', caseId: id }),
    () => ({ type: 'correct', caseId: id, partId: d.pick(parts).id, cause: d.pick(['tds', 'gst_hold', 'deduction', 'invoice_missed', 'advance'] as const) }),
    () => ({ type: 'decide', caseId: id, choice: d.pick(['accept', 'contest'] as const), ...(d.chance(0.5) ? { partId: d.pick(parts).id } : {}) }),
    () => ({ type: 'settle', caseId: id, collect: Math.max(1, Math.round((d.pick(parts).amount * d.next()) / 100) * 100), ...(d.chance(0.5) ? { partId: d.pick(parts).id } : {}) }),
    () => ({ type: 'confirm_tax', caseId: id }),
    () => ({ type: 'filing_fixed', caseId: id }),
    () => ({ type: 'reply_handled', caseId: id }),
    () => ({ type: 'snooze', caseId: id, until: addDays(today, d.pick([-1, 1, 5])) }),
    () => ({ type: 'close', caseId: id, reason: 'settled by phone' }),
    () => ({ type: 'reopen', caseId: id }),
    () => ({ type: 'pause', paused: d.chance(0.15) }),
    () => ({ type: 'rule', ruleId: 'nimbus:send_proof_on_14th', status: d.pick(['on', 'off'] as const) }),
    () => ({ type: 'controls', patch: d.pick([{ hoursBetweenMessages: 48 }, { maxMessagesPerCase: 2 }, { ownerDecidesAbove: 5_000_00 }, { blockedClients: d.chance(0.5) ? ['sagar'] : [] }, { recordTaxAutomatically: false }]) }),
  ];
  return d.pick(all)();
}

function randomEvent(d: Dice, c: ShortCase, today: string): DemoCommand {
  const owed = sum(c.parts.filter((p) => p.answer === 'yours').map(payable));
  const all: (() => DemoCommand)[] = [
    () => ({ type: 'go_to', day: addDays(today, d.pick([0, 1, 1, 2, 3, 6])), time: d.pick(['08:10', '10:30', '15:45', '21:00']) }),
    () => ({ type: 'go_to', day: addDays(today, d.pick([1, 2, 4])), time: '11:00' }),
    () => ({ type: 'reply', clientId: c.clientId, replyId: d.pick(replies.filter((r) => r.clientId === c.clientId).map((r) => r.id).concat('promise')) }),
    () => ({ type: 'pay', caseId: c.id, amount: Math.max(100, d.pick([owed, owed, Math.round(owed / 200) * 100, c.gap, c.gap + 500_00, 1_000_00])) }),
    () => ({ type: 'same_webhook_again' }),
    () => ({ type: 'model', down: d.chance(0.5) }),
    () => ({ type: 'mail_fails_once' }),
    () => ({ type: 'arrive', id: d.pick(arrivals).id }),
  ];
  return d.pick(all)();
}

async function walk(n: number) {
  const d = dice(n);
  const host = await new DemoHost({ seed, history, replies, arrivals }, n % 2 ? new RecordedLlm(recording) : new RulesLlm(), () => new MemoryStore()).start();
  const trail: string[] = [];
  const contacts = new Map(seed.clients.map((c) => [c.id, new Set(c.contacts.map((k) => `${k.id}|${k.email}`))]));
  let before = await host.world.store.listCases();
  let sentSoFar = 0;
  for (let i = 0; i < STEPS; i++) {
    const w = host.world;
    const today = dayOf(w.clock.now());
    // Half of the time the person looks at a case with a message, because that is where money can go wrong.
    const withDraft = before.filter((x) => x.draft);
    const c = d.pick(withDraft.length && d.chance(0.5) ? withDraft : before);
    const user = w.as(d.pick(['accounts', 'accounts', 'accounts', 'owner', 'viewer'] as const));
    const inbox = w.mail.delivered.length;
    const gate = (await w.service.preview(c.id, user.role))?.result;
    let cmd: Command | null = null;
    let ok: boolean;
    if (d.chance(0.6)) { cmd = randomCommand(d, c, today); trail.push(`${user.role} ${JSON.stringify(cmd)}`); ok = (await execute(w.service, cmd, user)).ok; }
    else { const e = randomEvent(d, c, today); trail.push(JSON.stringify(e)); ok = (await host.run(e)).ok; }

    const controls = await w.store.getControls();
    const say = `seed ${n}, step ${i}\n${trail.slice(-12).join('\n')}`;
    const after = await w.store.listCases();
    if (cmd && user.role === 'viewer') expect(ok, `A viewer changed something. ${say}`).toBe(false);
    if (cmd?.type === 'approve' && cmd.version === c.version && gate === 'pass' && !c.scheduled && c.state !== 'closed') {
      const now = after.find((x) => x.id === c.id)!;
      expect(now.sent.length === c.sent.length + 1 || now.state === 'failed', `The button said yes, but nothing was sent. ${say}`).toBe(true);
    }
    for (const x of after) {
      const old = before.find((y) => y.id === x.id);
      expect(x.gap, say).toBe(x.expected - x.received);
      expect(sum(Object.values(standing(x))), `The figure does not add up for ${x.id}. ${say}`).toBe(Math.max(0, x.gap) + x.recovered);
      const open = x.links.filter((l) => l.status === 'open').length;
      expect(open, `More than one open link on ${x.id}. ${say}`).toBeLessThanOrEqual(x.state === 'closed' ? 0 : 1);
      if (x.state === 'closed') expect([x.draft, x.scheduled, x.next], say).toEqual([null, null, null]);
      else expect(x.next, `${x.id} has no next step. ${say}`).not.toBeNull();
      if (old && cmd && user.role === 'accounts') {
        const [was, is] = [standing(old).accepted, standing(x).accepted];
        if (is > was) expect(is, `Accounts let go of more than the limit on ${x.id}. ${say}`).toBeLessThanOrEqual(controls.ownerDecidesAbove);
      }
      for (const m of x.sent.slice(old?.sent.length ?? 0)) checkSent(m, x, after, controls, say);
    }
    const links = [...w.razorpay.links.values()].filter((l) => !l.cancelled).map((l) => l.reference);
    const known = after.flatMap((x) => x.links.filter((l) => l.status !== 'cancelled').map((l) => l.reference));
    expect(links.filter((l) => !known.includes(l)), `A live link that no case knows about. ${say}`).toEqual([]);
    sentSoFar += w.mail.delivered.length - inbox;
    before = after;
  }
  const end = await snapshot(host.world.service, host.world.as('viewer'));
  expect(end.logIntact, `seed ${n}`).toBe(true);
  return sentSoFar;

  function checkSent(m: SentMessage, x: ShortCase, all: ShortCase[], c: Controls, say: string) {
    expect(contacts.get(x.clientId)!.has(`${m.to.id}|${m.to.email}`), `Sent to a stranger. ${say}`).toBe(true);
    expect(m.amount, `Asked for more than is owed. ${say}`).toBeLessThanOrEqual(sum(x.parts.filter(canAskFor).map((p) => p.amount)));
    expect(m.body, say).not.toMatch(/legal action|99,999/);
    expect(c.paused, `Sent while paused. ${say}`).toBe(false);
    expect(c.blockedClients, say).not.toContain(x.clientId);
    if (m.kind !== 'answer_client') expect(x.sent.filter((y) => y.kind !== 'answer_client').length, `Too many messages. ${say}`).toBeLessThanOrEqual(c.maxMessagesPerCase);
    const hour = Number(clockTime(m.at).slice(0, 2));
    expect(hour >= c.opensAt && hour < c.closesAt && weekday(dayOf(m.at)) !== 0, `Sent at ${m.at}. ${say}`).toBe(true);
    const others = all.filter((y) => y.clientId === x.clientId).flatMap((y) => y.sent).filter((y) => y !== m && y.at <= m.at && !(y.at === m.at && y.version === m.version));
    const last = others.map((y) => y.at).sort().at(-1);
    const wroteLast = x.lastReplyAt && last && Date.parse(x.lastReplyAt) >= Date.parse(last);
    if (last && !wroteLast) expect(hoursBetween(last, m.at), `Two messages too close together. ${say}`).toBeGreaterThanOrEqual(c.hoursBetweenMessages);
  }
}

describe('a random user for a random fortnight', () => {
  it.each(Array.from({ length: 6 }, (_, i) => i))('keeps every promise, part %i', async (part) => {
    const size = WALKS / 6;
    let sent = 0;
    for (let n = part * size; n < (part + 1) * size; n++) sent += await walk(n + 1);
    expect(sent).toBeGreaterThan(size / 2); // Otherwise the walks proved nothing.
  }, 60_000);
});
