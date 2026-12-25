import type { Client, Habit, ShortCase, StandingRule } from './types.ts';
import { daysBetween, dayOf } from './dates.ts';

/** Matches needed before a standing rule is suggested. The owner still has to switch it on. */
export const MATCHES_FOR_RULE = 2;

/**
 * Called only when a case has closed and the outcome is known. Learning from an unproven guess would teach the
 * agent its own mistakes. Everything stays inside one merchant's account.
 */
export function learnFrom(c: ShortCase, client: Client, habits: Habit[], rules: StandingRule[]): { habits: Habit[]; rules: StandingRule[]; learned: string[] } {
  if (!c.outcome) return { habits, rules, learned: [] };
  const next = habits.map((h) => ({ ...h }));
  const nextRules = [...rules];
  const learned: string[] = [];
  const day = dayOf(c.outcome.closedAt);

  // A rate that only matched by arithmetic counts once the outcome has confirmed it.
  const tds = c.parts.find((p) => p.cause === 'tds');
  if (tds?.rate && (c.outcome.kind !== 'closed_by_merchant' || tds.basis === 'document')) {
    const onTotal = c.parts.some((p) => p.cause === 'tds_on_gst');
    const h = bump(next, { id: `${client.id}:tds:${tds.rate}:${onTotal}`, clientId: client.id, kind: 'tds_rate', rate: tds.rate, onTotal, times: 0, lastSeen: day }, day);
    learned.push(`${client.short} cuts ${tds.rate}% TDS ${onTotal ? 'on the full invoice' : 'on the fee'}. Seen ${times(h.times)}.`);
  }

  const hold = c.parts.find((p) => p.cause === 'gst_hold');
  if (hold && c.outcome.kind === 'recovered') {
    const proof = c.sent.find((s) => s.kind === 'send_proof');
    const h = bump(next, { id: `${client.id}:gst_hold`, clientId: client.id, kind: 'gst_hold', times: 0, lastSeen: day }, day);
    if (proof) {
      const days = daysBetween(dayOf(proof.at), day);
      h.daysAfterProof = [...(h.daysAfterProof ?? []), days];
      learned.push(`${client.short} released the GST ${days === 0 ? 'on the day' : `${days} day${days === 1 ? '' : 's'} after`} it got filing proof.`);
    }
    if (h.times >= MATCHES_FOR_RULE && !nextRules.some((r) => r.clientId === client.id && r.kind === 'send_proof_on_14th'))
      nextRules.push({
        id: `${client.id}:send_proof_on_14th`, clientId: client.id, kind: 'send_proof_on_14th', status: 'suggested',
        basis: `${client.short} has held GST ${times(h.times)} and released it once the filing was visible.`,
      });
  }
  return { habits: next, rules: nextRules, learned };
}

function bump(list: Habit[], seed: Habit, day: string): Habit {
  let h = list.find((x) => x.id === seed.id);
  if (!h) list.push((h = { ...seed }));
  h.times += 1;
  h.lastSeen = day;
  return h;
}

export const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
