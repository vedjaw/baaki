import { useState } from 'react';
import type { DemoInfo } from '../demo/commands.ts';
import type { ShortCase } from '../core/types.ts';
import { canAskFor } from '../core/explain.ts';
import { payable } from '../core/planner.ts';
import { inr, sum } from '../core/money.ts';
import { clockTime, dayName, dayOf, instant } from '../core/dates.ts';
import { Icon, Menu, useApp, type MenuItem } from './ui.tsx';

/** Days worth visiting, and what becomes due on each. */
const STOPS: [string, string, string][] = [
  ['2026-12-16', '20:00', 'After working hours'],
  ['2026-12-17', '10:30', 'The next morning'],
  ['2026-12-18', '10:30', 'Harbour promised to pay today'],
  ['2026-12-21', '10:30', 'Broken promises come back'],
  ['2026-12-22', '10:30', 'Five days without an answer'],
  ['2027-01-04', '10:30', 'Veda’s security is due'],
  ['2027-01-14', '10:30', 'December invoices become visible'],
];

/** Plays the client, the bank and the calendar. It is not part of the product, and it looks different on purpose. */
export function DemoBar({ demo, caseId }: { demo: DemoInfo; caseId: string | null }) {
  const { state, play, work } = useApp();
  const [open, setOpen] = useState(false);
  const v = state.cases.find((x) => x.case.id === caseId);
  const busy = work !== null;
  const c = v?.case;
  const name = v?.client.short ?? 'Client';
  const here = c?.id;

  const replies: MenuItem[] = demo.replies.filter((r) => r.clientId === c?.clientId).map((r) => ({
    label: r.label, disabled: !c?.sent.length || c.state === 'closed',
    onPick: () => void play({ type: 'reply', clientId: r.clientId, replyId: r.id }, { text: `Reading the reply from ${name}…`, caseId: here }),
  }));
  if (replies.length && !c?.sent.length) replies.unshift({ label: 'Send a message first', disabled: true, onPick() {} });

  const ask = c ? owed(c) : 0;
  const part = Math.round((ask * 5) / 6 / 100_00) * 100_00;
  const pays: MenuItem[] = c && ask > 0 && c.state !== 'closed'
    ? [{ label: `Pays ${inr(ask)}`, amount: ask }, { label: `Pays only ${inr(part)}`, amount: part }].filter((p) => p.amount > 0).map((p) => ({ label: p.label, onPick: () => void play({ type: 'pay', caseId: c.id, amount: p.amount }, { text: `Matching the payment from ${name}…`, caseId: here }) }))
    : [];

  const stops: MenuItem[] = STOPS.filter(([d, t]) => instant(d, t) > state.now).map(([d, t, note]) => ({ label: `${dayName(d)}, ${t}`, note, onPick: () => void play({ type: 'go_to', day: d, time: t }, { text: 'Moving the calendar…' }) }));
  const arrive = (id: string) => void play({ type: 'arrive', id }, { text: 'A payment has arrived…' });
  const trouble: MenuItem[] = [
    ...demo.arrivals.filter((a) => a.trouble).map((a) => ({ label: a.label, disabled: !a.ready, onPick: () => arrive(a.id) })),
    { label: 'The same payment event arrives twice', onPick: () => void play({ type: 'same_webhook_again' }, { text: 'again' }) },
    { label: demo.modelDown ? 'Claude answers again' : 'Claude stops answering', onPick: () => void play({ type: 'model', down: !demo.modelDown }, { text: 'model' }) },
    { label: demo.mailWillFail ? 'The next email will fail' : 'The next email fails', disabled: demo.mailWillFail, onPick: () => void play({ type: 'mail_fails_once' }, { text: 'mail' }) },
  ];

  return (
    <aside className="demo" data-open={open} aria-label="Demo controls">
      <button type="button" className="demo-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>Demo controls<Icon name="down" /></button>
      <div className="demo-in">
        <p className="demo-name"><b>Demo controls</b><small>Play the client, the bank and the calendar</small></p>
        <Menu up disabled={busy} label={<><Icon name="clock" />{dayName(dayOf(state.now))}, {clockTime(state.now)}</>} items={stops} />
        {demo.arrivals.filter((a) => !a.trouble).map((a) => <button type="button" key={a.id} className="btn plain" disabled={busy || !a.ready} title={a.ready ? undefined : 'Start again to see this payment arrive'} onClick={() => arrive(a.id)}>New payment: {a.label}</button>)}
        {v && <Menu up disabled={busy} label={`${name} replies`} items={replies} />}
        {v && <Menu up disabled={busy} label={`${name} pays`} items={pays} />}
        <Menu up disabled={busy} label="Something goes wrong" items={trouble} />
        <button type="button" className="btn plain" disabled={busy} onClick={() => void play({ type: 'reset' }, { text: 'Starting again…' }).then(() => { location.hash = '/cases'; })}>Start again</button>
        <p className="demo-model" title="Waiting times while Claude reads are the real times from the recording">{demo.modelDown ? 'Claude is switched off' : demo.model}</p>
      </div>
    </aside>
  );
}

/** What the client would pay now: everything still owed, after the tax they usually cut. */
function owed(c: ShortCase): number {
  return sum(c.parts.filter(canAskFor).map(payable));
}
