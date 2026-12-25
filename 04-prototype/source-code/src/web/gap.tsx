import type { ShortCase } from '../core/types.ts';
import { inr, type Paise } from '../core/money.ts';
import { documentsDisagree } from '../core/explain.ts';
import { standing, type Place, type Standing } from '../core/standing.ts';
import { PLACES, Swatch, useWidth } from './ui.tsx';

export type Slice = { key: Place; name: string; amount: Paise };
export const slicesOf = (s: Standing): Slice[] =>
  (['tax_credit', 'yours', 'your_call', 'unclear', 'accepted', 'back'] as const).map((key) => ({ key, name: PLACES[key].name, amount: s[key] })).filter((x) => x.amount > 0);

const GAP = 2;
const wide = (amount: Paise): number => inr(amount).length * 8 + 22;

/** One whole split into blocks. An amount is printed only where it fits. Every amount is in the key below. */
export function SplitBar({ slices, label, thin }: { slices: Slice[]; label: string; thin?: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const total = slices.reduce((s, x) => s + x.amount, 0);
  return (
    <div ref={ref} className={thin ? 'split thin' : 'split'} role="img" aria-label={`${label}: ${slices.map((s) => `${s.name} ${inr(s.amount)}`).join(', ')}`}>
      {slices.map((s) => (
        <span key={s.key} className={`block a-${s.key}`} style={{ flexGrow: s.amount }} title={thin ? undefined : `${s.name}: ${inr(s.amount)}`}>
          {!thin && ((width - GAP * slices.length) * s.amount) / total > wide(s.amount) && <span>{inr(s.amount)}</span>}
        </span>
      ))}
    </div>
  );
}

export function Key({ slices, meanings, disagree, advance }: { slices: Slice[]; meanings?: boolean; disagree?: boolean; advance?: boolean }) {
  return (
    <ul className="key">
      {slices.map((s) => (
        <li key={s.key}><Swatch of={s.key} /><span className="key-name">{s.name}</span> <b>{inr(s.amount)}</b>{meanings && <small>{disagree && s.key === 'unclear' ? 'Two documents disagree.' : advance && s.key === 'your_call' ? 'You decide.' : PLACES[s.key].meaning}</small>}</li>
      ))}
    </ul>
  );
}

/** The invoice as one bar. The missing piece is pulled out and enlarged, then named. */
export function GapFigure({ c }: { c: ShortCase }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const slices = slicesOf(standing(c)).filter((s) => s.key !== 'back');
  const share = Math.min(100, (c.received / c.expected) * 100);
  const solved = slices.length === 0;
  const reading = c.state === 'reading';
  return (
    <figure className="gap" aria-label={`${inr(c.expected)} was billed. ${inr(c.received)} has arrived. ${c.gap > 0 ? `${inr(c.gap)} is missing` : 'Nothing is missing'}.`}>
      <div className="gap-head" aria-hidden="true">
        <span><b>{inr(c.received)}</b> arrived{c.recovered > 0 && <>, including <b>{inr(c.recovered)}</b> that came back</>}</span>
        {c.gap > 0 && <span><b>{inr(c.gap)}</b> short</span>}
      </div>
      <div className="invoice" ref={ref} aria-hidden="true">
        <span className="arrived" style={{ width: `${((c.received - c.recovered) / c.expected) * 100}%` }} />
        {c.recovered > 0 && <span className="arrived back" style={{ width: `${(c.recovered / c.expected) * 100}%` }} />}
        {c.gap > 0 && <span className="hole" />}
      </div>
      {c.gap > 0 && (
        <>
          <svg className="lens" viewBox={`0 0 ${Math.max(width, 1)} 26`} preserveAspectRatio="none" aria-hidden="true"><path d={`M${(share / 100) * width} 0 L0 26 H${width} V0 Z`} /></svg>
          {reading ? <div className="split reading" role="img" aria-label="Working out the reasons" /> : !solved && <SplitBar slices={slices} label={`The missing ${inr(c.gap)}`} />}
          {!reading && <Key slices={slices} meanings disagree={documentsDisagree(c.parts)} advance={c.parts.some((p) => p.advance)} />}
        </>
      )}
    </figure>
  );
}
