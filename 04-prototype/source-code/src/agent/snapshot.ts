import type { Client, Habit, Invoice, ShortCase, SourceDoc, StandingRule } from '../core/types.ts';
import type { Controls, GateResult } from '../core/policy.ts';
import { atStake } from '../core/explain.ts';
import { firstBrokenEntry, type LogEntry } from '../core/audit.ts';
import type { Instant } from '../core/dates.ts';
import type { AgentService, User } from './service.ts';

/** One case with everything the screen needs to show it. */
export interface CaseView { case: ShortCase; client: Client; invoices: Invoice[]; docs: SourceDoc[]; gate: GateResult | null }

export interface Snapshot {
  now: Instant;
  user: User;
  firm: { name: string; sender: string };
  cases: CaseView[];
  clients: Client[];
  habits: Habit[];
  rules: StandingRule[];
  controls: Controls;
  /** Newest first. */
  log: LogEntry[];
  logIntact: boolean;
}

export async function snapshot(s: AgentService, user: User): Promise<Snapshot> {
  const { store, books, clock } = s.p;
  const [firm, cases, clients, habits, rules, controls, log] = await Promise.all([books.firm(), store.listCases(), books.clients(), store.getHabits(), store.getRules(), store.getControls(), store.log()]);
  const views = await Promise.all(cases.map(async (c): Promise<CaseView> => {
    const [invoices, docs, gate] = await Promise.all([books.invoices(c.invoiceNumbers), Promise.all(c.docIds.map((id) => books.document(id))), s.preview(c.id, user.role)]);
    return { case: c, client: clients.find((x) => x.id === c.clientId)!, invoices, docs: docs.filter((d): d is SourceDoc => d !== null), gate };
  }));
  return {
    now: clock.now(), user, firm: { name: firm.name, sender: firm.sender }, clients, habits, rules, controls,
    cases: views.sort((a, b) => urgency(a.case) - urgency(b.case) || worth(b.case) - worth(a.case)),
    log: [...log].reverse(), logIntact: firstBrokenEntry(log) === null,
  };
}

/** Cases that need a person come first, then cases that are waiting, then closed ones. */
function urgency(c: ShortCase): number {
  return { failed: 0, ready: 1, decide: 1, fix_ours: 1, reading: 1, waiting: 2, sent: 2, closed: 3 }[c.state];
}

/** Money at stake, weighed by how sure the reason is. A certain ₹36,000 comes before a likely ₹64,900. */
const SURE = { confirmed: 1, likely: 0.5, unclear: 0.2 } as const;
const worth = (c: ShortCase): number => SURE[c.confidence] * atStake(c.parts);
