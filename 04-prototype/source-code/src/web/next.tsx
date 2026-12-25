import { useState } from 'react';
import type { CaseView } from '../agent/snapshot.ts';
import type { GapPart, PayLink, SentMessage, ShortCase } from '../core/types.ts';
import type { Command } from '../agent/commands.ts';
import { inr, sum } from '../core/money.ts';
import { clockTime, dayName, dayOf, longDay, shortDay } from '../core/dates.ts';
import { toDecide, totalOf } from '../core/explain.ts';
import { canApprove, canGiveUp, canReopen } from '../core/policy.ts';
import { LINK } from '../core/drafts.ts';
import { AcceptDialog, CloseDialog, SettleDialog, SnoozeDialog } from './dialogs.tsx';
import { Button, Icon, Menu, Text, useApp } from './ui.tsx';

type Ask = 'snooze' | 'close' | { accept: GapPart } | { settle: GapPart } | null;

/** The one next step, and everything the merchant can do about it. */
export function NextPanel({ v }: { v: CaseView }) {
  const { state } = useApp();
  const more = v.case.state === 'sent' || v.case.state === 'waiting' || v.case.state === 'closed' ? state.cases.find((x) => ['failed', 'ready', 'decide', 'fix_ours'].includes(x.case.state)) : null;
  return (
    <div className="step">
      <Step v={v} />
      {more && <p className="onward"><a href={`#/cases/${encodeURIComponent(more.case.id)}`}>Next: {more.client.short}</a><span>{more.case.next?.title}</span></p>}
    </div>
  );
}

function Step({ v }: { v: CaseView }) {
  const { state, act, work } = useApp();
  const { case: c, client, docs } = v;
  const [ask, setAsk] = useState<Ask>(null);
  const may = canApprove(state.user.role);
  const busy = work?.caseId === c.id;
  const go = (cmd: Command, text: string) => act(cmd, { text, caseId: c.id });
  const cuts = toDecide(c.parts);

  if (c.state === 'reading')
    return <section className="next" aria-busy="true"><h3>Next step</h3><p className="live"><span className="spin" />Reading {docs.length === 1 ? 'the payment note' : 'the documents'} and checking the arithmetic</p><div className="bones"><div className="bone" /><div className="bone w60" /></div></section>;
  if (c.state === 'closed') return <Closed c={c} may={may} busy={busy} onReopen={() => void go({ type: 'reopen', caseId: c.id }, 'reopen')} />;

  const n = c.next!;
  const reply = [...c.timeline].reverse().find((t) => t.kind === 'reply');
  return (
    <section className="next" aria-labelledby="next">
      {busy && work.text.endsWith('…') && <p className="live"><span className="spin" />{work.text}</p>}
      <p className="eyebrow">Next step</p>
      <h3 id="next">{n.title}</h3>
      <p>{n.reason}</p>
      {c.error && <p className="problem" role="alert"><Icon name="alert" />{c.error}</p>}
      {n.kind === 'answer_client' && reply?.quote && <p className="reply"><Icon name="reply" /><span>{client.short} wrote: <q>{reply.quote}</q></span></p>}

      {c.draft && <Message v={v} key={c.draft.version} busy={busy} />}
      {n.kind === 'record_tax' && <div className="actions"><Button kind="primary" disabled={!may} busy={busy} onClick={() => void go({ type: 'confirm_tax', caseId: c.id }, 'confirm')}>Yes, record it as tax credit</Button></div>}
      {n.kind === 'fix_filing' && <div className="actions"><Button kind="primary" disabled={!may} busy={busy} onClick={() => void go({ type: 'filing_fixed', caseId: c.id }, 'filing')}>I have added it to the next return</Button></div>}
      {n.kind === 'merchant_decides' && cuts.map((p) => (
        <div className="cut" key={p.id}>
          {cuts.length > 1 && <h4><span>{p.title}</span><b>{inr(p.amount)}</b></h4>}
          {p.advance ? (
            <ul className="choices">
              <li><Button kind="primary" disabled={!may} busy={busy} onClick={() => void go({ type: 'decide', caseId: c.id, choice: 'accept', partId: p.id }, 'advance')}>Yes, we received it</Button><small>Baaki counts {inr(p.amount)} as paid. You give nothing up.</small></li>
              <li><Button disabled={!may || busy} onClick={() => void go({ type: 'decide', caseId: c.id, choice: 'contest', partId: p.id }, 'Claude is writing a message for you to check…')}>I cannot find it</Button><small>Baaki asks {client.short} for the date and the bank reference.</small></li>
            </ul>
          ) : (
            <ul className="choices">
              <li><Button kind="primary" disabled={!may} busy={busy} onClick={() => void go({ type: 'decide', caseId: c.id, choice: 'contest', partId: p.id }, 'Claude is writing a message for you to check…')}>Ask {client.short} to reconsider</Button><small>Baaki writes a polite message. You check it before it goes out.</small></li>
              <li><Button disabled={!may || busy} onClick={() => setAsk({ settle: p })}>Agree on part of it</Button><small>Enter the amount you settled on. Baaki asks for that.</small></li>
              <li>
                <Button disabled={busy || !canGiveUp(state.user.role, c.parts, p.amount, state.controls)} onClick={() => setAsk({ accept: p })}>Accept the deduction</Button>
                <small>{may && !canGiveUp(state.user.role, c.parts, p.amount, state.controls) ? <><Icon name="lock" />Letting go of more than {inr(state.controls.ownerDecidesAbove)} needs the owner.</> : `You let ${inr(p.amount)} go.`}</small>
              </li>
            </ul>
          )}
        </div>
      ))}
      {n.kind === 'merchant_decides' && !cuts.length && (
        <>
          {reply?.quote && <p className="reply"><Icon name="reply" /><span>{client.short} wrote: <q>{docs.at(-1)?.text ?? reply.quote}</q></span></p>}
          {c.suspicious.some((s) => s.sourceId === docs.at(-1)?.id) && <p className="note"><Icon name="alert" />Part of this reply tried to give Baaki orders. Baaki ignored it. No amount has changed.</p>}
          <div className="actions"><Button kind="primary" disabled={!may} busy={busy} onClick={() => void go({ type: 'reply_handled', caseId: c.id }, 'handled')}>I answered them myself</Button></div>
        </>
      )}
      {c.sent.map((s) => <Sent key={s.version} s={s} c={c} />)}
      {!may && <p className="basis"><Icon name="lock" />You can look at this case. {state.demo ? `${state.demo.people.filter((p) => canApprove(p.role)).map((p) => p.name).join(' or ')} can act on it.` : 'Only accounts or the owner can act on it.'}</p>}
      {may && !c.scheduled && (
        <div className="actions minor">
          <Button kind="quiet" disabled={busy} onClick={() => setAsk('snooze')}><Icon name="clock" />Not now</Button>
          <Button kind="quiet" disabled={busy} onClick={() => setAsk('close')}><Icon name="cross" />Close without asking</Button>
        </div>
      )}
      {ask === 'snooze' && <SnoozeDialog c={c} onClose={() => setAsk(null)} />}
      {ask === 'close' && <CloseDialog c={c} onClose={() => setAsk(null)} />}
      {ask && typeof ask === 'object' && 'accept' in ask && <AcceptDialog c={c} part={ask.accept} onClose={() => setAsk(null)} />}
      {ask && typeof ask === 'object' && 'settle' in ask && <SettleDialog c={c} part={ask.settle} client={client.short} onClose={() => setAsk(null)} />}
    </section>
  );
}

const WRITTEN_BY = { claude: 'Written by Claude, using only the facts of this case', template: 'Standard wording, used when Claude has no usable answer', merchant: 'Your wording' } as const;

function Message({ v, busy }: { v: CaseView; busy: boolean }) {
  const { act, state } = useApp();
  const { case: c, client, gate } = v;
  const d = c.draft!;
  const [edit, setEdit] = useState<{ subject: string; body: string } | null>(null);
  const may = canApprove(state.user.role);
  const go = (cmd: Command, text: string) => act(cmd, { text, caseId: c.id });
  const first = d.to.name.split(' ')[0];
  const others = client.contacts.filter((k) => k.id !== d.to.id);
  const [before, after] = d.body.split(LINK);
  const [checks, setChecks] = useState(false);
  const failed = gate?.checks.filter((k) => !k.ok) ?? [];
  // The wording problems are already listed above the button, in full.
  const shown = checks ? gate?.checks ?? [] : may ? failed.filter((k) => k.id !== 'facts') : [];

  return (
    <>
      <div className="mail">
        <dl>
          <div><dt>To</dt><dd>
            {may && others.length > 0 && !c.scheduled
              ? <Menu label={<>{d.to.name}, {d.to.role}</>} disabled={busy || edit !== null} items={others.map((k) => ({ label: k.name, note: k.role, onPick: () => void go({ type: 'recipient', caseId: c.id, contactId: k.id }, 'recipient') }))} />
              : <>{d.to.name}, {d.to.role}</>}
          </dd></div>
          <div><dt>Subject</dt><dd>{edit ? <input aria-label="Subject" value={edit.subject} maxLength={200} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} /> : <b><Text>{d.subject}</Text></b>}</dd></div>
        </dl>
        {edit
          ? <><textarea aria-label="Message" rows={14} value={edit.body} maxLength={3000} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />{d.amount > 0 && <p className="basis">Keep {LINK} where the link should go. Every figure is checked when you save.</p>}</>
          : <div className="body"><Text>{before!}</Text>{after !== undefined && <><span className="paylink"><Icon name="link" />Payment link for {inr(d.amount)}</span><Text>{after}</Text></>}</div>}
        {d.attachments.length > 0 && <ul className="files">{d.attachments.map((a) => <li key={a}><Icon name="file" />{a}</li>)}</ul>}
        <p className="basis">{WRITTEN_BY[d.writtenBy]}</p>
      </div>
      {d.issues.length > 0 && !edit && <div className="problem" role="alert"><Icon name="alert" /><div><b>This cannot be sent yet.</b>{d.issues.map((i) => <p key={i.text}>{i.text}.</p>)}</div></div>}

      {edit ? (
        <div className="actions">
          <Button kind="primary" busy={busy} onClick={() => void go({ type: 'edit', caseId: c.id, ...edit }, 'save')}>Save changes</Button>
          <Button onClick={() => setEdit(null)}>Discard changes</Button>
        </div>
      ) : c.scheduled ? (
        <div className="actions"><p className="ok-line"><Icon name="check" />Approved by {c.scheduled.approvedBy}. Goes out {dayName(dayOf(c.scheduled.at))}, {clockTime(c.scheduled.at)}.</p><Button disabled={!may} busy={busy} onClick={() => void go({ type: 'withdraw', caseId: c.id }, 'withdraw')}>Take back approval</Button></div>
      ) : gate && (
        <div className="bar">
          {shown.length > 0 && <ul className={`checks ${gate.result}`} id="checks">{shown.map((k) => <li key={k.id} className={k.ok ? 'ok' : 'no'}><Icon name={k.ok ? 'check' : k.id === 'spacing' || k.id === 'hours' ? 'clock' : 'cross'} />{k.ok ? k.label : k.detail}</li>)}</ul>}
          <div className="actions">
            {may && <>
              <Button kind="primary" disabled={gate.result === 'block'} busy={busy} onClick={() => void go({ type: 'approve', caseId: c.id, version: c.version }, 'approve')}>
                {c.state === 'failed' ? 'Try again' : gate.result === 'later' ? `Approve for ${dayName(dayOf(gate.sendAt!))}, ${clockTime(gate.sendAt!)}` : `Approve and send to ${first}`}
              </Button>
              <Button disabled={busy} onClick={() => setEdit({ subject: d.subject, body: d.body })}>Edit message</Button>
            </>}
            <button type="button" className="linkish toggle" aria-expanded={checks} aria-controls="checks" onClick={() => setChecks(!checks)}><Icon name={failed.length === 0 ? 'check' : gate.result === 'later' ? 'clock' : 'alert'} />{gate.checks.length - failed.length} of {gate.checks.length} checks passed<Icon name="down" /></button>
          </div>
        </div>
      )}
    </>
  );
}

/** The amount that came in is shown when it is not the amount that was asked for. */
const linkWords = (l: PayLink): string => (l.status === 'paid' && l.paid !== undefined && l.paid !== l.amount ? `link for ${inr(l.amount)}, ${inr(l.paid)} paid` : `link for ${inr(l.amount)} ${l.status}`);
function Sent({ s, c }: { s: SentMessage; c: ShortCase }) {
  const link = c.links.find((l) => l.id === s.linkId);
  return (
    <details className="sent">
      <summary><Icon name="check" /><span>Sent to {s.to.name} on {shortDay(dayOf(s.at))}, {clockTime(s.at)}{link && <> · {linkWords(link)}</>}</span></summary>
      <div className="mail"><b>{s.subject}</b><div className="body"><Text>{s.body}</Text></div>{s.attachments.length > 0 && <ul className="files">{s.attachments.map((a) => <li key={a}><Icon name="file" />{a}</li>)}</ul>}<p className="basis">Approved by {s.approvedBy}. {link && `The link expires on ${longDay(link.expiresOn)}.`}</p></div>
    </details>
  );
}

function Closed({ c, may, busy, onReopen }: { c: ShortCase; may: boolean; busy: boolean; onReopen(): void }) {
  const o = c.outcome!;
  const tax = totalOf(c.parts, 'tax_credit');
  const title = { recovered: `${inr(c.recovered)} came back`, tax_only: 'Nothing to chase', already_paid: 'Nothing to chase', deduction_accepted: `You let ${inr(totalOf(c.parts, 'accepted'))} go`, closed_by_merchant: 'You closed this case' }[o.kind];
  const learned = c.timeline.filter((t) => t.kind === 'learned');
  return (
    <section className={`next done ${o.kind}`} aria-labelledby="next">
      <p className="eyebrow">Closed on {longDay(dayOf(o.closedAt))}</p>
      <h3 id="next">{title}</h3>
      {!!c.advances?.length && <p>You confirmed that {inr(sum(c.advances.map((p) => p.amount)))} was paid in advance.</p>}
      {tax > 0 && <p>{inr(tax)} is recorded as tax credit. Match it with your tax credit statement before you file.</p>}
      {learned.length > 0 && <><h4>What Baaki learned</h4><ul className="learned">{learned.map((t) => <li key={t.text}>{t.text}</li>)}</ul><a href="#/clients">See client patterns</a></>}
      {c.sent.map((s) => <Sent key={s.version} s={s} c={c} />)}
      {may && canReopen(c) && <div className="actions"><Button busy={busy} onClick={onReopen}>Reopen</Button></div>}
    </section>
  );
}
