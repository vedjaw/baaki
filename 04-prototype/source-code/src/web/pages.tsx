import { useState, type ReactNode } from 'react';
import type { Habit } from '../core/types.ts';
import type { Command } from '../agent/commands.ts';
import type { LogEntry } from '../core/audit.ts';
import { inr, rupees } from '../core/money.ts';
import { clockTime, dayOf, shortDay } from '../core/dates.ts';
import { times } from '../core/memory.ts';
import { CAUSE_WORDS } from '../core/explain.ts';
import { canChangeControls } from '../core/policy.ts';
import { Button, Icon, Switch, useApp } from './ui.tsx';

// ================================================================ Client patterns

export function Clients() {
  const { state, act, work } = useApp();
  const owner = canChangeControls(state.user.role);
  const known = state.clients.filter((c) => state.habits.some((h) => h.clientId === c.id) || state.rules.some((r) => r.clientId === c.id));
  const rest = state.clients.filter((c) => !known.includes(c));
  return (
    <div className="page">
      <h1>Client patterns</h1>
      <p className="lead">Baaki learns only from closed cases and from your corrections. It uses a pattern to explain the next payment, never to change an amount.</p>
      {!known.length && <p className="empty">Nothing learned yet. Close the first case to start.</p>}
      <ul className="clients">
        {known.map((c) => {
          const habits = state.habits.filter((h) => h.clientId === c.id);
          const hold = habits.find((h) => h.kind === 'gst_hold');
          return (
            <li key={c.id}>
              <h2>{c.name}</h2>
              <ul>{habits.map((h) => <li key={h.id}>{habitText(h)}</li>)}</ul>
              {hold && <Days h={hold} />}
              {state.rules.filter((r) => r.clientId === c.id).map((r) => (
                <div className="rule" key={r.id}>
                  <Switch on={r.status === 'on'} disabled={!owner || work !== null} label={`Send filing proof to ${c.short} without asking me`} onChange={(v) => void act({ type: 'rule', ruleId: r.id, status: v ? 'on' : 'off' }, { text: 'rule' })} />
                  <div>
                    <b>Send filing proof to {c.short} without asking me</b>
                    <p>{r.basis} When this is on, Baaki sends the proof as soon as {c.short} can see the invoice. Every other limit still applies.</p>
                    {r.status === 'suggested' && <p className="basis">Suggested. It stays off until the owner switches it on.</p>}
                    {r.changedBy && <p className="basis">Switched {r.status} by {r.changedBy} on {shortDay(dayOf(r.changedAt!))}.</p>}
                    {!owner && <p className="basis"><Icon name="lock" />Only the owner can change this.</p>}
                  </div>
                </div>
              ))}
            </li>
          );
        })}
      </ul>
      {rest.length > 0 && <p className="basis">No pattern yet for {rest.map((c) => c.short).join(', ')}.</p>}
    </div>
  );
}

function habitText(h: Habit): string {
  if (h.kind === 'tds_rate') return `Cuts ${h.rate}% TDS ${h.onTotal ? 'on the full invoice, including GST' : 'on the fee'}. Seen ${times(h.times)}.`;
  if (h.kind === 'gst_hold') return `Holds back GST until your filing shows. Seen ${times(h.times)}.`;
  return `You changed a reason from “${CAUSE_WORDS[h.from!]}” to “${CAUSE_WORDS[h.to!]}”.`;
}

/** Days until the GST was released, with and without filing proof. */
function Days({ h }: { h: Habit }) {
  const avg = (xs?: number[]) => (xs?.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  const rows = [['Without proof', avg(h.daysWithoutProof), h.daysWithoutProof?.length], ['With proof', avg(h.daysAfterProof), h.daysAfterProof?.length]] as const;
  const max = Math.max(...rows.map(([, d]) => d ?? 0), 1);
  if (rows.every(([, d]) => d === null)) return null;
  return (
    <figure className="days">
      <figcaption>Days until the GST was paid</figcaption>
      {rows.map(([name, d, n]) => d !== null && (
        <div key={name}><span>{name}</span><span className="track"><i style={{ width: `${Math.max(2, (d / max) * 100)}%` }} /></span><b>{d}</b><small>{n === 1 ? '1 case' : `${n} cases`}</small></div>
      ))}
    </figure>
  );
}

// ================================================================ Controls

export function ControlsPage() {
  const { state, act, work } = useApp();
  const c = state.controls;
  const owner = canChangeControls(state.user.role);
  const locked = !owner || work !== null;
  const save = (patch: Extract<Command, { type: 'controls' }>['patch']) => void act({ type: 'controls', patch }, { text: 'controls' });
  const [limit, setLimit] = useState(inr(c.ownerDecidesAbove).slice(1));
  const n = Number(limit.replace(/[,\s₹]/g, ''));
  const valid = Number.isInteger(n) && n >= 0 && n <= 1_00_000;
  return (
    <div className="page controls">
      <div>
        <h1>Controls</h1>
        <p className="lead">These limits are checked by code before every message. Claude cannot see or change them.</p>
        {!owner && <p className="note"><Icon name="lock" />Only the owner can change these.</p>}
        <Row name="Record tax without asking" text="When documents confirm that only tax is missing, Baaki closes the case by itself."><Switch on={c.recordTaxAutomatically} disabled={locked} label="Record tax without asking" onChange={(v) => save({ recordTaxAutomatically: v })} /></Row>
        <Row name="Time between messages" text="The shortest gap between two messages to the same client."><Pick label="Time between messages" value={c.hoursBetweenMessages} disabled={locked} options={[[48, '2 days'], [72, '3 days'], [120, '5 days'], [168, '7 days']]} onPick={(v) => save({ hoursBetweenMessages: v })} /></Row>
        <Row name="Messages per case" text="After this many, Baaki stops and asks you to call."><Pick label="Messages per case" value={c.maxMessagesPerCase} disabled={locked} options={[[1, '1'], [2, '2'], [3, '3'], [4, '4']]} onPick={(v) => save({ maxMessagesPerCase: v })} /></Row>
        <Row name="Sending hours" text="Monday to Saturday. A message approved outside these hours waits.">
          <Pick label="From" value={c.opensAt} disabled={locked} options={[8, 9, 10, 11].map((h) => [h, `${h}:00`])} onPick={(v) => save({ opensAt: v })} /><span>to</span>
          <Pick label="Until" value={c.closesAt} disabled={locked} options={[17, 18, 19, 20].map((h) => [h, `${h}:00`])} onPick={(v) => save({ closesAt: v })} />
        </Row>
        <Row name="Money only the owner can let go" text="Accepting a deduction or closing a case above this amount needs the owner.">
          <form className="inline" onSubmit={(e) => { e.preventDefault(); if (valid) save({ ownerDecidesAbove: rupees(n) }); }}>
            <label>₹<input aria-label="Amount in rupees" inputMode="numeric" value={limit} disabled={locked} onChange={(e) => setLimit(e.target.value)} aria-invalid={!valid} /></label>
            {rupees(valid ? n : 0) !== c.ownerDecidesAbove && <Button type="submit" disabled={locked || !valid}>Save</Button>}
          </form>
        </Row>
        <fieldset className="block" disabled={locked}>
          <legend>Clients Baaki must not message</legend>
          <div className="ticks">{state.clients.map((k) => <label key={k.id}><input type="checkbox" checked={c.blockedClients.includes(k.id)} onChange={(e) => save({ blockedClients: e.target.checked ? [...c.blockedClients, k.id] : c.blockedClients.filter((x) => x !== k.id) })} />{k.short}</label>)}</div>
        </fieldset>
      </div>
      <aside className="never">
        <h2>What Baaki can never do</h2>
        <ul>
          <li>Send a message without your approval, unless the owner switched on a rule for that client.</li>
          <li>Ask for more than the amount marked as yours.</li>
          <li>Write to anyone who is not a saved contact.</li>
          <li>Accept, reduce or negotiate an amount.</li>
          <li>Mention legal action, interest or penalties.</li>
          <li>Move money. It can only create a payment link.</li>
        </ul>
      </aside>
    </div>
  );
}
const Row = ({ name, text, children }: { name: string; text: string; children: ReactNode }) => <div className="setting"><div><b>{name}</b><p>{text}</p></div><div className="set">{children}</div></div>;
function Pick({ label, value, options, disabled, onPick }: { label: string; value: number; options: [number, string][]; disabled: boolean; onPick(v: number): void }) {
  const all = options.some(([v]) => v === value) ? options : [...options, [value, String(value)] as [number, string]];
  return <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onPick(Number(e.target.value))}>{all.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>;
}

// ================================================================ Activity log

type D = LogEntry['detail'];
const money = (d: D, k = 'paise') => (typeof d[k] === 'number' && d[k] ? inr(d[k]) : '');
const LOG: Record<string, (d: D) => string> = {
  'payment.received': (d) => `${money(d)} received`,
  'event.duplicate_ignored': () => 'Repeated payment event ignored',
  'case.opened': (d) => `Case opened for ${money(d, 'gap')}`,
  'case.explained': (d) => `Reasons worked out (${String(d.confidence)})`,
  'evidence.rejected': () => 'A quote did not match its document, so it was dropped',
  'document.instructions_ignored': () => 'Instructions hidden in a document were ignored',
  'reply.instructions_ignored': () => 'Instructions hidden in a reply were ignored',
  'model.failed': (d) => `Claude gave no usable answer (${String(d.job)}, try ${String(d.attempt)})`,
  'draft.rejected': (d) => `A draft failed the fact check: ${String(d.why)}`,
  'message.approved': (d) => `Message approved${money(d) && ` for ${money(d)}`}`,
  'send.blocked': (d) => `Message stopped: ${String(d.why)}`,
  'message.sent': (d) => `Message sent to ${String(d.to)}`,
  'message.failed': () => 'Sending failed, nothing reached the client',
  'message.withdrawn': () => 'Approval taken back',
  'link.paid': () => 'Payment link paid',
  'payment.counted': (d) => ({ only: 'Payment matched to the one open amount', said: 'Payment divided the way the client said', exact: 'Payment matched to an exact amount', oldest: 'Payment counted towards what was due first' }[String(d.how)] ?? 'Payment matched'),
  'advance.confirmed': (d) => `Advance of ${money(d)} confirmed`,
  'advance.questioned': (d) => `Advance of ${money(d)} not found in the records`,
  'link.cancelled': () => 'Unused payment link cancelled',
  'link.cancel_failed': () => 'A payment link could not be cancelled',
  'draft.edited': (d) => (Number(d.issues) ? 'Message edited, but it failed the fact check' : 'Message edited'),
  'draft.recipient_changed': (d) => `Recipient changed to ${String(d.to)}`,
  'reason.corrected': (d) => `Reason changed from ${CAUSE_WORDS[d.from as keyof typeof CAUSE_WORDS]} to ${CAUSE_WORDS[d.to as keyof typeof CAUSE_WORDS]}`,
  'deduction.accepted': (d) => `Deduction of ${money(d)} accepted`,
  'deduction.contested': (d) => `Deduction of ${money(d)} contested`,
  'deduction.settled': (d) => `Agreed to collect ${money(d, 'collect')} and let ${money(d, 'let_go')} go`,
  'filing.corrected': () => 'GST correction added to the next return',
  'reply.read': (d) => `Reply read: ${String(d.meaning).replaceAll('_', ' ')}`,
  'reply.handled': () => 'Client answered directly',
  'client.blocked': () => 'Client asked not to be contacted',
  'chase.questioned': () => 'Client says the amount was tax',
  'case.snoozed': (d) => `Set aside until ${shortDay(String(d.until))}`,
  'case.closed': (d) => `Case closed${money(d, 'recovered') && `, ${money(d, 'recovered')} came back`}`,
  'case.closed_by_merchant': (d) => `Closed without asking${d.reason ? `: ${String(d.reason)}` : ''}`,
  'case.reopened': () => 'Case reopened',
  'case.late_payment': (d) => `${money(d)} arrived after closing`,
  'rule.used': () => 'Sent under a standing rule',
  'rule.on': () => 'Standing rule switched on',
  'rule.off': () => 'Standing rule switched off',
  'agent.paused': () => 'Baaki paused',
  'agent.resumed': () => 'Baaki resumed',
  'controls.changed': () => 'Controls changed',
  'permission.refused': (d) => `Not allowed to ${String(d.tried)}`,
};
const FILTERS = {
  'Everything': () => true,
  'People': (e: LogEntry) => e.actor.type === 'user',
  'Messages': (e: LogEntry) => /^(message|draft|reply|link)\./.test(e.action),
  'Stopped or failed': (e: LogEntry) => /blocked|failed|rejected|refused|ignored|cancelled/.test(e.action),
};

export function LogPage() {
  const { log, logIntact, cases } = useApp().state;
  const [filter, setFilter] = useState<keyof typeof FILTERS>('Everything');
  const rows = log.filter(FILTERS[filter]);
  const client = (id: string | null) => cases.find((v) => v.case.id === id);
  return (
    <div className="page">
      <h1>Activity log</h1>
      <p className="lead">Every step by Baaki and by people. Entries can be added, never changed.</p>
      <div className="log-head">
        <div className="tabs" role="group" aria-label="Show">{(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((f) => <button type="button" key={f} aria-pressed={f === filter} onClick={() => setFilter(f)}>{f}</button>)}</div>
        <p className={logIntact ? 'ok-line' : 'problem'}><Icon name={logIntact ? 'check' : 'alert'} />{logIntact ? `All ${log.length} entries are intact` : 'Entries have been changed'}</p>
      </div>
      {!rows.length ? <p className="empty">Nothing here yet.</p> : (
        <div className="scroll"><table>
          <thead><tr><th scope="col">Time</th><th scope="col">Who</th><th scope="col">What happened</th><th scope="col">Client</th></tr></thead>
          <tbody>{rows.map((e) => { const v = client(e.caseId); return (
            <tr key={e.seq}><td className="num">{shortDay(dayOf(e.at))}, {clockTime(e.at)}</td><td>{e.actor.type === 'user' ? e.actor.name : e.actor.type === 'agent' ? 'Baaki' : 'System'}</td><td>{(LOG[e.action] ?? (() => e.action))(e.detail)}</td><td>{v ? <a href={`#/cases/${encodeURIComponent(v.case.id)}`}>{v.client.short}</a> : ''}</td></tr>
          ); })}</tbody>
        </table></div>
      )}
    </div>
  );
}
