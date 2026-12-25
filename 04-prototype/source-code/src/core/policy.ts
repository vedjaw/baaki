import type { Client, Draft, GapPart, Role, ShortCase } from './types.ts';
import { inr, sum, type Paise } from './money.ts';
import { hoursBetween, nextOpening, type Instant } from './dates.ts';
import { canAskFor, totalOf } from './explain.ts';

/** Set by the owner. These are product choices, not legal rules. */
export interface Controls {
  paused: boolean;
  recordTaxAutomatically: boolean;
  hoursBetweenMessages: number;
  opensAt: number;
  closesAt: number;
  maxMessagesPerCase: number;
  /** Giving up more than this needs the owner. */
  ownerDecidesAbove: Paise;
  blockedClients: string[];
}

export const DEFAULT_CONTROLS: Controls = {
  paused: false,
  recordTaxAutomatically: true,
  hoursBetweenMessages: 72,
  opensAt: 9,
  closesAt: 19,
  maxMessagesPerCase: 3,
  ownerDecidesAbove: 10_000_00,
  blockedClients: [],
};

export interface Check { id: string; label: string; ok: boolean; detail: string }
export interface GateResult { result: 'pass' | 'later' | 'block'; checks: Check[]; sendAt: Instant | null; firstFailure: string | null }

export interface GateInput {
  controls: Controls;
  role: Role;
  case: Pick<ShortCase, 'version' | 'parts' | 'state' | 'sent' | 'clientId' | 'lastReplyAt'>;
  draft: Draft;
  /** The version the user was looking at when they pressed approve. */
  approvedVersion: number;
  client: Client;
  lastContactAt: Instant | null;
  now: Instant;
}

export const canApprove = (r: Role): boolean => r === 'owner' || r === 'accounts';
export const canChangeControls = (r: Role): boolean => r === 'owner';
/** Money already let go on the same case counts too, so the limit cannot be passed in small steps. */
export const canGiveUp = (r: Role, parts: GapPart[], amount: Paise, c: Controls): boolean =>
  r === 'owner' || (r === 'accounts' && totalOf(parts, 'accepted') + amount <= c.ownerDecidesAbove);

/** A case can be opened again when a person closed it, or when it closed because a person confirmed an advance. */
export const canReopen = (c: Pick<ShortCase, 'outcome' | 'advances'>): boolean =>
  !!c.outcome && (['closed_by_merchant', 'deduction_accepted', 'already_paid'].includes(c.outcome.kind) || (c.outcome.kind === 'tax_only' && !!c.advances?.length));

/** Runs at approval and again just before sending. Any failed check stops the message. */
export function gate(g: GateInput): GateResult {
  const { controls: c, draft, client } = g;
  // Parts always describe what is still missing, so money that has come back is already taken off.
  const owed = sum(g.case.parts.filter(canAskFor).map((p) => p.amount));
  const checks: Check[] = [
    check('paused', 'Agent is running', !c.paused, 'The agent is paused'),
    check('role', 'You may approve this', canApprove(g.role), 'Your role can view cases but not send messages'),
    check('fresh', 'Nothing changed since you opened it', g.approvedVersion === g.case.version && draft.version === g.case.version && g.case.state !== 'closed', 'This case changed while the message was waiting'),
    check('amount', draft.amount > 0 ? `${inr(draft.amount)} is owed to you` : 'No money is requested', draft.amount <= owed, `Only ${inr(owed)} is marked as yours`),
    check('recipient', `${draft.to.name} is a saved contact`, client.contacts.some((k) => k.id === draft.to.id && k.email === draft.to.email), 'This address is not a saved contact for the client'),
    check('blocked', `${client.short} accepts messages`, !c.blockedClients.includes(client.id), 'Messages to this client are switched off'),
    check('facts', 'Every figure matches the facts', draft.issues.length === 0, draft.issues[0]?.text ?? ''),
    check('limit', `Fewer than ${c.maxMessagesPerCase} messages on this case`, g.case.sent.filter((s) => s.kind !== 'answer_client').length < c.maxMessagesPerCase, 'The message limit for this case is reached. Please call instead'),
  ];
  const failed = checks.find((x) => !x.ok);
  if (failed) return { result: 'block', checks, sendAt: null, firstFailure: failed.detail };

  // Spacing stops the agent from nagging. Answering a client who wrote last is not nagging.
  const answering = !!g.lastContactAt && !!g.case.lastReplyAt && Date.parse(g.case.lastReplyAt) >= Date.parse(g.lastContactAt);
  const gap = g.lastContactAt ? hoursBetween(g.lastContactAt, g.now) : Infinity;
  const spaced = answering || gap >= c.hoursBetweenMessages;
  const earliest = spaced ? g.now : new Date(Date.parse(g.lastContactAt!) + c.hoursBetweenMessages * 3_600_000).toISOString();
  const sendAt = nextOpening(earliest, c.opensAt, c.closesAt);
  const open = sendAt === g.now;
  checks.push(
    check('spacing', answering ? `${client.short} wrote to you last` : `No message in the last ${c.hoursBetweenMessages} hours`, spaced, 'A message went to this client recently. This one will wait'),
    check('hours', 'Inside working hours', nextOpening(g.now, c.opensAt, c.closesAt) === g.now, `It will go out when working hours start at ${c.opensAt}:00`),
  );
  return { result: open ? 'pass' : 'later', checks, sendAt, firstFailure: null };
}

const check = (id: string, label: string, ok: boolean, detail: string): Check => ({ id, label, ok, detail: ok ? '' : detail });
