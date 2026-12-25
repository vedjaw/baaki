import { useState, type ReactNode } from 'react';
import type { GapPart, ShortCase } from '../core/types.ts';
import type { Command } from '../agent/commands.ts';
import type { Correction } from '../agent/service.ts';
import { inr, rupees } from '../core/money.ts';
import { addDays, dayOf, shortDay, weekday } from '../core/dates.ts';
import { atStake, reasonOf, totalOf } from '../core/explain.ts';
import { canGiveUp } from '../core/policy.ts';
import { Button, Dialog, useApp } from './ui.tsx';

/** One question, one main button. A refusal stays in the dialog, so what was typed is not lost. */
function Ask({ title, children, action, command, caseId, ready = true, danger, onClose, working }: { title: string; children: ReactNode; action: string; command: Command; caseId: string; ready?: boolean; danger?: boolean; onClose(): void; working?: string }) {
  const { act, work } = useApp();
  const [error, setError] = useState<string | null>(null);
  const send = async () => { const r = await act(command, { text: working ?? action, caseId }); if (r.ok) onClose(); else setError(r.message); };
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (ready) void send(); }}>
        {children}
        {error && <p className="problem" role="alert">{error}</p>}
        <div className="actions"><Button kind={danger ? 'danger' : 'primary'} type="submit" disabled={!ready} busy={work !== null}>{action}</Button><Button onClick={onClose}>Go back</Button></div>
      </form>
    </Dialog>
  );
}

const REASONS: { cause: Correction; name: string; then: string }[] = [
  { cause: 'tds', name: 'It is tax', then: 'It becomes tax credit. Baaki will not ask for it.' },
  { cause: 'gst_hold', name: 'GST the client is holding back', then: 'It is yours. Baaki sends filing proof when the client can see it.' },
  { cause: 'invoice_missed', name: 'They left it out by mistake', then: 'It is yours. Baaki asks for it.' },
  { cause: 'deduction', name: 'They cut it on purpose', then: 'It is your call. Baaki asks you what to do.' },
  { cause: 'advance', name: 'They paid it in advance', then: 'You already have it. Baaki counts it as received.' },
];
export function CorrectDialog({ part, caseId, onClose }: { part: GapPart; caseId: string; onClose(): void }) {
  const options = REASONS.filter((r) => r.cause !== reasonOf(part));
  const [cause, setCause] = useState<Correction | null>(null);
  return (
    <Ask title={`What is this ${inr(part.amount)}?`} action={part.answer === 'unclear' ? 'Save the reason' : 'Change the reason'} caseId={caseId} ready={cause !== null} working="Updating the next step…" onClose={onClose} command={{ type: 'correct', caseId, partId: part.id, cause: cause ?? 'tds' }}>
      <fieldset><legend>Baaki said: {part.title}</legend>
        {options.map((r) => <label key={r.cause} className="radio"><input type="radio" name="cause" checked={cause === r.cause} onChange={() => setCause(r.cause)} /><span><b>{r.name}</b><small>{r.then}</small></span></label>)}
      </fieldset>
    </Ask>
  );
}

export function SnoozeDialog({ c, onClose }: { c: ShortCase; onClose(): void }) {
  const today = dayOf(useApp().state.now);
  const monday = addDays(today, ((8 - weekday(today)) % 7) || 7);
  const [until, setUntil] = useState(monday);
  return (
    <Ask title="Leave this for now" action={`Set aside until ${until ? shortDay(until) : 'a date'}`} caseId={c.id} ready={until > today} onClose={onClose} command={{ type: 'snooze', caseId: c.id, until }}>
      <p>Nothing will be sent. Baaki brings the case back on the day you choose.</p>
      <label className="field">Bring it back on<input type="date" value={until} min={addDays(today, 1)} max={addDays(today, 180)} onChange={(e) => setUntil(e.target.value)} /></label>
    </Ask>
  );
}

export function CloseDialog({ c, onClose }: { c: ShortCase; onClose(): void }) {
  const { state } = useApp();
  const [reason, setReason] = useState('');
  const lost = atStake(c.parts);
  const allowed = canGiveUp(state.user.role, c.parts, lost, state.controls);
  return (
    <Ask title={lost > 0 ? `Close and let ${inr(lost)} go?` : 'Close this case?'} action="Close the case" danger={lost > 0} caseId={c.id} ready={allowed} onClose={onClose} command={{ type: 'close', caseId: c.id, reason }}>
      <p>{lost > 0 ? 'Baaki will not ask the client for this money. ' : ''}You can reopen the case later.</p>
      {!allowed && <p className="problem">Letting go of more than {inr(state.controls.ownerDecidesAbove)} needs the owner.</p>}
      <label className="field">Reason, for your records<input value={reason} maxLength={200} placeholder="For example: settled by phone" onChange={(e) => setReason(e.target.value)} /></label>
    </Ask>
  );
}

export function AcceptDialog({ c, part, onClose }: { c: ShortCase; part: GapPart; onClose(): void }) {
  const cut = part.amount;
  const yours = totalOf(c.parts, 'yours');
  const undecided = c.parts.some((p) => p.id !== part.id && (p.answer === 'your_call' || p.answer === 'unclear'));
  return (
    <Ask title={`Accept the ${inr(cut)} deduction?`} action={`Let ${inr(cut)} go`} danger caseId={c.id} onClose={onClose} command={{ type: 'decide', caseId: c.id, choice: 'accept', partId: part.id }}>
      <p>{undecided ? 'The other amounts stay open.' : yours > 0 ? `Baaki will still ask for the other ${inr(yours)}.` : 'The case closes. Ask your accountant about a credit note.'}</p>
    </Ask>
  );
}

export function SettleDialog({ c, part, client, onClose }: { c: ShortCase; part: GapPart; client: string; onClose(): void }) {
  const { state } = useApp();
  const cut = part.amount;
  const [text, setText] = useState('');
  const n = Number(text.replace(/[,\s₹]/g, ''));
  const ok = Number.isInteger(n) && n > 0 && rupees(n) < cut;
  const allowed = !ok || canGiveUp(state.user.role, c.parts, cut - rupees(n), state.controls);
  return (
    <Ask title="Agree on part of it" action={ok ? `Ask for ${inr(rupees(n))}` : 'Ask for this amount'} caseId={c.id} ready={ok && allowed} working="Claude is writing a message for you to check…" onClose={onClose} command={{ type: 'settle', caseId: c.id, collect: ok ? rupees(n) : 1, partId: part.id }}>
      <p>{client} cut {inr(cut)}. Enter what they agreed to pay. Baaki never suggests this number.</p>
      <label className="field">{client} will pay<input inputMode="numeric" autoFocus value={text} placeholder="₹" onChange={(e) => setText(e.target.value)} aria-describedby="rest" /></label>
      <p id="rest" className="basis">{!allowed ? `You would let ${inr(cut - rupees(n))} go. More than ${inr(state.controls.ownerDecidesAbove)} needs the owner.` : ok ? `You let ${inr(cut - rupees(n))} go.` : `Enter whole rupees, less than ${inr(cut)}.`}</p>
    </Ask>
  );
}
