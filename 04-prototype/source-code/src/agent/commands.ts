import { z } from 'zod';
import type { AgentService, ActionResult, ControlResult, User } from './service.ts';
import type { GateResult } from '../core/policy.ts';

/**
 * Everything a person can tell the agent to do, in one list. The screen, the server and the tests all use it,
 * so there is one place where input is checked and no hidden way in.
 */
const caseId = z.string().min(1).max(120);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const Command = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('approve'), caseId, version: z.number().int().positive() }),
  z.strictObject({ type: z.literal('edit'), caseId, subject: z.string().min(1).max(200), body: z.string().min(1).max(3000) }),
  z.strictObject({ type: z.literal('recipient'), caseId, contactId: z.string().max(80) }),
  z.strictObject({ type: z.literal('withdraw'), caseId }),
  z.strictObject({ type: z.literal('correct'), caseId, partId: z.string().max(80), cause: z.enum(['tds', 'gst_hold', 'deduction', 'invoice_missed', 'advance']) }),
  // Without a partId, a decision covers every amount that is still undecided.
  z.strictObject({ type: z.literal('decide'), caseId, choice: z.enum(['accept', 'contest']), partId: z.string().max(80).optional() }),
  z.strictObject({ type: z.literal('settle'), caseId, collect: z.number().int().positive().describe('paise'), partId: z.string().max(80).optional() }),
  z.strictObject({ type: z.literal('confirm_tax'), caseId }),
  z.strictObject({ type: z.literal('filing_fixed'), caseId }),
  z.strictObject({ type: z.literal('reply_handled'), caseId }),
  z.strictObject({ type: z.literal('snooze'), caseId, until: day }),
  z.strictObject({ type: z.literal('close'), caseId, reason: z.string().max(200) }),
  z.strictObject({ type: z.literal('reopen'), caseId }),
  z.strictObject({ type: z.literal('pause'), paused: z.boolean() }),
  z.strictObject({ type: z.literal('rule'), ruleId: z.string().max(120), status: z.enum(['on', 'off']) }),
  z.strictObject({
    type: z.literal('controls'),
    patch: z.strictObject({
      recordTaxAutomatically: z.boolean(),
      hoursBetweenMessages: z.number().int().min(24).max(720),
      opensAt: z.number().int().min(6).max(12),
      closesAt: z.number().int().min(13).max(21),
      maxMessagesPerCase: z.number().int().min(1).max(5),
      ownerDecidesAbove: z.number().int().min(0).max(100_000_00),
      blockedClients: z.array(z.string().max(80)).max(500),
    }).partial(),
  }),
]);
export type Command = z.infer<typeof Command>;

export interface CommandResult { ok: boolean; message: string; reason?: string; gate?: GateResult }

export async function execute(s: AgentService, cmd: Command, user: User): Promise<CommandResult> {
  const run = (): Promise<ActionResult | ControlResult> => {
    switch (cmd.type) {
      case 'approve': return s.approve(cmd.caseId, cmd.version, user);
      case 'edit': return s.editDraft(cmd.caseId, { subject: cmd.subject, body: cmd.body }, user);
      case 'recipient': return s.setRecipient(cmd.caseId, cmd.contactId, user);
      case 'withdraw': return s.withdraw(cmd.caseId, user);
      case 'correct': return s.correct(cmd.caseId, cmd.partId, cmd.cause, user);
      case 'decide': return s.decide(cmd.caseId, cmd.choice, user, cmd.partId);
      case 'settle': return s.settle(cmd.caseId, cmd.collect, user, cmd.partId);
      case 'confirm_tax': return s.confirmTax(cmd.caseId, user);
      case 'filing_fixed': return s.filingFixed(cmd.caseId, user);
      case 'reply_handled': return s.replyHandled(cmd.caseId, user);
      case 'snooze': return s.snooze(cmd.caseId, cmd.until, user);
      case 'close': return s.closeByMerchant(cmd.caseId, cmd.reason, user);
      case 'reopen': return s.reopen(cmd.caseId, user);
      case 'pause': return s.setPaused(cmd.paused, user);
      case 'rule': return s.setRule(cmd.ruleId, cmd.status, user);
      // Fields that were not sent stay as they are.
      case 'controls': return s.updateControls(Object.fromEntries(Object.entries(cmd.patch).filter(([, v]) => v !== undefined)), user);
    }
  };
  const r = await run();
  if ('note' in r) return { ok: true, message: r.note, ...(r.gate ? { gate: r.gate } : {}) };
  return { ok: r.ok, message: r.message, ...('reason' in r ? { reason: r.reason } : {}), ...('gate' in r && r.gate ? { gate: r.gate } : {}) };
}
