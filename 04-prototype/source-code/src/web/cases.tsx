import { Fragment, useState, type ReactNode } from 'react';
import type { CaseView } from '../agent/snapshot.ts';
import type { GapPart, ShortCase, SourceDoc, TimelineItem } from '../core/types.ts';
import { documentsDisagree } from '../core/explain.ts';
import { inr, sum } from '../core/money.ts';
import { addUp, placeOf, standing } from '../core/standing.ts';
import { clockTime, dayName, dayOf, longDay, shortDay } from '../core/dates.ts';
import { canApprove } from '../core/policy.ts';
import { GapFigure, Key, slicesOf, SplitBar } from './gap.tsx';
import { NextPanel } from './next.tsx';
import { CorrectDialog } from './dialogs.tsx';
import { Dialog, Icon, Swatch, useApp } from './ui.tsx';

const GROUPS: { name: string; empty: string; states: ShortCase['state'][] }[] = [
  { name: 'Needs you', empty: 'Nothing needs you right now.', states: ['failed', 'reading', 'ready', 'decide', 'fix_ours'] },
  { name: 'Waiting', empty: 'No case is waiting.', states: ['waiting', 'sent'] },
  { name: 'Closed', empty: 'No case is closed yet.', states: ['closed'] },
];

export function Cases({ current, open }: { current: string | null; open: boolean }) {
  const { cases } = useApp().state;
  if (!cases.length)
    return <section className="empty"><h1>No short payments</h1><p>When a client pays less than the invoice, the payment shows up here with the reasons.</p></section>;
  const shown = cases.find((v) => v.case.id === current) ?? cases[0]!;
  return (
    <>
      <Summary cases={cases.map((v) => v.case)} />
      <div className="cases" data-open={open}>
        <Queue cases={cases} current={shown.case.id} />
        <Detail v={shown} key={shown.case.id} />
      </div>
    </>
  );
}

function Summary({ cases }: { cases: ShortCase[] }) {
  const slices = slicesOf(addUp(cases.map(standing)));
  return (
    <section className="summary" aria-label="All short payments this month">
      <h1><b>{inr(sum(slices.map((s) => s.amount)))}</b> short across {cases.length} payments this month</h1>
      <div><SplitBar slices={slices} label="Where the missing money is" /><Key slices={slices} /></div>
    </section>
  );
}

function Queue({ cases, current }: { cases: CaseView[]; current: string }) {
  return (
    <nav className="queue" aria-label="Short payments">
      {GROUPS.map((g) => {
        const list = cases.filter((v) => g.states.includes(v.case.state));
        return (
          <section key={g.name}>
            <h2>{g.name} <span>{list.length}</span></h2>
            {!list.length && <p className="none">{g.empty}</p>}
            <ul>
              {list.map(({ case: c, client }) => (
                <li key={c.id}>
                  <a href={`#/cases/${encodeURIComponent(c.id)}`} aria-current={c.id === current ? 'true' : undefined}>
                    <span className="row"><b>{client.short}</b><span className="num">{inr(c.gap + c.recovered)}</span></span>
                    <span className="todo">{c.state === 'failed' && <Icon name="alert" />}{oneLine(c)}</span>
                    {c.state === 'reading' ? <span className="split thin reading" /> : <SplitBar thin label="Reasons" slices={slicesOf(standing(c))} />}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </nav>
  );
}

function oneLine(c: ShortCase): string {
  if (c.state === 'reading') return 'Reading the documents';
  if (c.state === 'failed') return 'The message was not sent';
  if (c.scheduled) return `Approved, goes out ${dayName(dayOf(c.scheduled.at))}`;
  if (!c.outcome) return c.next?.title ?? '';
  return { recovered: `${inr(c.recovered)} came back`, tax_only: 'Only tax, nothing to chase', already_paid: 'Paid in advance, nothing to chase', deduction_accepted: 'You accepted the deduction', closed_by_merchant: 'You closed this' }[c.outcome.kind];
}

function Detail({ v }: { v: CaseView }) {
  const { case: c, client, invoices, docs } = v;
  const { state } = useApp();
  const [doc, setDoc] = useState<{ doc: SourceDoc; quotes: string[] } | null>(null);
  const [wrong, setWrong] = useState<GapPart | null>(null);
  const open = (sourceId: string, quote: string) => { const d = docs.find((x) => x.id === sourceId); if (d) setDoc({ doc: d, quotes: [quote] }); };
  const editable = canApprove(state.user.role) && c.state !== 'closed' && !c.scheduled;
  return (
    <article className="case" aria-label={`${client.name}, ${inr(c.gap)} short`}>
      <a className="up" href="#/cases"><Icon name="back" />All short payments</a>
      <header className="case-head">
        <div>
          <h2>{client.name}</h2>
          <p>{invoices.length > 1 ? 'Invoices' : 'Invoice'} {invoices.map((i) => i.number).join(', ')}{invoices.length === 1 && <> · {invoices[0]!.work}</>} · {inr(c.expected)} billed</p>
        </div>
        <p className="answer">{headline(c).map((s, i) => <Fragment key={s}>{i > 0 && ' '}<span>{s}</span></Fragment>)}</p>
      </header>
      <GapFigure c={c} />
      <div className="columns">
        <section className="why" aria-labelledby="why">
          <h3 id="why">Why it is short {c.state !== 'reading' && c.parts.length > 0 && <Sure c={c} />}</h3>
          {c.state === 'reading' ? <Bones /> : (
            <ul className="parts">
              {c.parts.map((p) => (
                <li key={p.id}>
                  <Swatch of={placeOf(c, p)} />
                  <div>
                    <h4><span>{p.title}</span><b>{inr(p.amount)}</b></h4>
                    <p>{p.why}</p>
                    {p.evidence?.map((e) => <Quote key={e.sourceId + e.quote} text={e.quote} source={docs.find((d) => d.id === e.sourceId)?.title ?? 'Document'} onOpen={() => open(e.sourceId, e.quote)} />)}
                    {BASIS[p.basis] && <p className="basis">{BASIS[p.basis]!(client.short)}</p>}
                    {editable && p.answer !== 'accepted' && <button type="button" className="linkish" onClick={() => setWrong(p)}>{p.answer === 'unclear' ? 'I know the reason' : 'This reason is wrong'}</button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {c.notes.map((n) => <p className="note" key={n}><Icon name="alert" />{n}</p>)}
          {c.suspicious.map((s) => (
            <div className="note" key={s.sourceId + s.quote}><Icon name="alert" /><div>This text tried to give Baaki orders. It was ignored.<Quote text={s.quote} source={docs.find((d) => d.id === s.sourceId)?.title ?? 'Document'} onOpen={() => open(s.sourceId, s.quote)} /></div></div>
          ))}
          {c.state !== 'reading' && READ_BY[c.readBy] && <p className="how">{READ_BY[c.readBy]}</p>}
          <Timeline items={c.timeline} client={client.short} />
        </section>
        <NextPanel v={v} />
      </div>
      {doc && <DocSheet {...doc} onClose={() => setDoc(null)} />}
      {wrong && <CorrectDialog part={wrong} caseId={c.id} onClose={() => setWrong(null)} />}
    </article>
  );
}

/** One short sentence for each kind of money. Each stays on one line where it fits. */
function headline(c: ShortCase): string[] {
  if (c.state === 'reading') return ['Finding out why.'];
  const s = standing(c);
  const contested = Math.min(s.your_call, sum(c.parts.filter((p) => p.answer === 'your_call' && p.contested).map((p) => p.amount)));
  const say = (n: number, text: string) => (n > 0 ? [`${inr(n)} ${text}.`] : []);
  return [
    ...say(s.back, 'came back'), ...say(s.yours, s.back ? 'is still yours' : 'is yours'), ...say(contested, 'is contested'), ...say(s.your_call - contested, 'needs your decision'),
    ...say(s.unclear, documentsDisagree(c.parts) ? 'has two different reasons' : 'has no reason yet'), ...say(s.accepted, 'was let go'), ...say(s.tax_credit, 'is tax credit'),
  ];
}

const BASIS: Partial<Record<GapPart['basis'], (client: string) => string>> = {
  history: (client) => `Based on how ${client} paid before. No document says it this time.`,
  arithmetic: () => 'The numbers fit. No document says it.',
};
const READ_BY: Record<ShortCase['readBy'], string> = {
  claude: 'Claude read the documents. Code checked each quote and did the arithmetic.',
  claude_recorded: 'Claude read the documents. Code checked each quote and did the arithmetic.',
  rules: '', // A note on the case already says so.
  none: 'No payment advice, order or email was found for this payment.',
};

function Sure({ c }: { c: ShortCase }) {
  const [icon, text] = { confirmed: ['check', 'Confirmed'], likely: ['about', 'Likely'], unclear: ['alert', 'Not fully explained'] }[c.confidence] as ['check' | 'about' | 'alert', string];
  return <span className={`sure ${c.confidence}`}><Icon name={icon} />{text}</span>;
}

function Quote({ text, source, onOpen }: { text: string; source: string; onOpen(): void }) {
  return <blockquote><p>{text.replace(/\s+/g, ' ')}</p><button type="button" className="linkish" onClick={onOpen}><Icon name="file" />{source}</button></blockquote>;
}

const Bones = () => <div className="bones" aria-busy="true"><div className="bone w60" /><div className="bone" /><div className="bone w40" /></div>;

function Timeline({ items, client }: { items: TimelineItem[]; client: string }) {
  const who = (t: TimelineItem) => (t.actor.type === 'user' ? t.actor.name : t.actor.type === 'client' ? client : t.actor.type === 'agent' ? 'Baaki' : 'Payment system');
  return (
    <section className="timeline" aria-labelledby="done">
      <h3 id="done">What has happened</h3>
      <ol>
        {[...items].reverse().map((t, i) => (
          <li key={`${t.at}${items.length - i}`} className={t.kind ?? ''}>
            <time dateTime={t.at}>{shortDay(dayOf(t.at))}, {clockTime(t.at)}</time>
            <div><b>{who(t)}</b> {t.text}{t.quote && <q>{t.quote}</q>}</div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function DocSheet({ doc, quotes, onClose }: { doc: SourceDoc; quotes: string[]; onClose(): void }) {
  return (
    <Dialog title={doc.title} onClose={onClose} side>
      <p className="doc-from">{doc.from}, {longDay(doc.date)}</p>
      <pre className="doc">{highlight(doc.text, quotes)}</pre>
      <p className="how">The marked words are the exact quote that Baaki relied on.</p>
    </Dialog>
  );
}

/** Marks each quote. Spacing may differ, because long gaps are common in payment advices. */
function highlight(text: string, quotes: string[]): ReactNode[] {
  const source = quotes.map((q) => q.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')).join('|');
  return text.split(new RegExp(`(${source})`, 'g')).map((s, i) => (i % 2 ? <mark key={i}>{s}</mark> : s));
}
