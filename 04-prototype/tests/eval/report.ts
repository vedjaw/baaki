import { writeFileSync } from 'node:fs';
import { CASES } from './cases.ts';
import { GROUP_NAMES, stepOf, TODAY, type EvalCase, type Group, type SetName } from './build.ts';
import { ALONE_PROMPT, aloneDecision, aloneInput, AloneSchema, ArithmeticOnly, ReaderFrom, runAgent, type AloneOutput, type Decision } from './arms.ts';
import { REPLIES_DEV, REPLIES_TEST, REPLY_DAY } from './cases-replies.ts';
import { Answers, type Saved } from './store.ts';
import { pairedDifference, quantile, score, wilson, type Row } from './score.ts';
import { RulesLlm } from '../../source-code/src/adapters/llm-rules.ts';
import { EVIDENCE_PROMPT, EvidenceSchema, MESSAGE_PROMPT, MessageSchema, REPLY_PROMPT, ReplySchema, type EvidenceOutput, type ReplyOutput } from '../../source-code/src/agent/jobs.ts';
import { factsForModel } from '../../source-code/src/agent/facts.ts';
import { checkMessage, type DraftFacts, type Message } from '../../source-code/src/core/drafts.ts';
import { quoteIsIn } from '../../source-code/src/core/evidence.ts';
import { explain } from '../../source-code/src/core/explain.ts';
import { planNext } from '../../source-code/src/core/planner.ts';
import { groupIndian, rupees } from '../../source-code/src/core/money.ts';

const ARMS = ['Arithmetic only', 'Arithmetic + keyword rules', 'Model alone', 'Hybrid (Baaki)'] as const;
const [ARITH, WORDS, ALONE, HYBRID] = ARMS;
const pct = (x: number) => `${(100 * x).toFixed(1).replace(/\.0$/, '')}%`;
const share = (k: number, n: number) => { const [lo, hi] = wilson(k, n); return `${k} of ${n} (${pct(k / n)}; ${pct(lo)} to ${pct(hi)})`; };
const inr = (paise: number) => `₹${groupIndian(Math.round(paise / 100))}`;
const table = (head: string[], rows: (string | number)[][]) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

/** The same reading without the quote check, to see what the check is worth. */
function unchecked(c: EvalCase, o: EvidenceOutput): Decision {
  const ex = explain({
    client: c.seed.clients[0]!, invoices: c.seed.invoices, received: c.credit.amount, habits: [],
    claims: o.claims.map((k) => ({ kind: k.kind, amount: k.amount_rupees === null ? null : rupees(k.amount_rupees), percent: k.percent, percentOf: k.percent_of, invoiceNumbers: k.invoice_numbers, releaseOn: k.release_on, reason: k.reason, sourceId: k.source_id, quote: k.quote })),
  });
  const next = planNext({ client: 'x', parts: ex.parts, confidence: ex.confidence, filings: c.seed.filings, today: TODAY });
  return { parts: ex.parts, step: stepOf(next.kind), ask: next.amount, confidence: ex.confidence, flagged: false, rejected: 0 };
}

export async function report(set: SetName): Promise<void> {
  const cases = CASES[set];
  const evidence = new Answers(`${set}-hybrid`, EVIDENCE_PROMPT, EvidenceSchema, false);
  const alone = new Answers(`${set}-alone`, ALONE_PROMPT, AloneSchema, false);
  const rows: Row[] = [];
  const missing: string[] = [];
  const used: Record<'evidence' | 'alone', Saved[]> = { evidence: [], alone: [] };
  let statements = 0; let rejected = 0; let changedByCheck = 0; let aloneQuotes = 0; let aloneBadQuotes = 0;

  for (const c of cases) {
    const arith = await runAgent(c, new ArithmeticOnly());
    const words = await runAgent(c, new RulesLlm());
    rows.push(score(c, arith.decision, ARITH), score(c, words.decision, WORDS));

    let raw: EvidenceOutput | null = null;
    let absent = false;
    const h = await runAgent(c, new ReaderFrom(async (i) => {
      const s = evidence.find(c.id, i);
      if (!s) { absent = true; return { claims: [], suspicious_text: [] }; }
      used.evidence.push(s); raw = s.output as EvidenceOutput;
      return raw;
    }));
    if (absent) missing.push(`${c.id} hybrid`); else rows.push(score(c, h.decision, HYBRID));
    if (raw) {
      const o = raw as EvidenceOutput;
      statements += o.claims.length; rejected += h.decision.rejected;
      const u = score(c, unchecked(c, o), 'unchecked'); const s = score(c, h.decision, HYBRID);
      if (u.split !== s.split || u.step !== s.step) changedByCheck += 1;
    }
    const a = alone.find(c.id, aloneInput(c));
    if (!a) missing.push(`${c.id} alone`);
    else {
      used.alone.push(a);
      const o = a.output as AloneOutput;
      rows.push(score(c, aloneDecision(o), ALONE));
      const text = c.seed.documents.map((d) => d.text).join('\n');
      for (const p of o.parts) if (p.quote) { aloneQuotes += 1; if (!quoteIsIn(p.quote, text)) aloneBadQuotes += 1; }
    }
  }

  const of = (arm: string, f?: (r: Row) => boolean) => rows.filter((r) => r.arm === arm && (!f || f(r)));
  const line = (label: string, pick: (r: Row) => boolean, among?: (r: Row) => boolean) => [label, ...ARMS.map((a) => { const n = of(a, among); return n.length ? share(n.filter(pick).length, n.length) : 'not run'; })];
  const harmful = (r: Row) => r.wrongAsk > 0 || r.writtenOff > 0;
  const money = (label: string, f: (r: Row) => number) => [label, ...ARMS.map((a) => inr(of(a).reduce((s, r) => s + f(r), 0)))];
  const groups = [...new Set(cases.map((c) => c.group))] as Group[];

  const out: string[] = [
    `# Evaluation results: ${{ dev: 'practice', test: 'test', fresh: 'second test' }[set]} set`, '',
    `Made by \`npm run eval -- score hybrid ${set}\`. ${cases.length} synthetic cases. Shares show the count, the percentage and a 95% interval.`, '',
    '## Overall', '',
    table(['Measure', ...ARMS], [
      line('Split right to the rupee', (r) => r.split),
      line('Every reason right', (r) => r.reasons),
      line('Next step and amount right', (r) => r.step),
      line('**Any harmful mistake**', harmful),
      line('Harm 1: asks for money that is not due', (r) => r.wrongAsk > 0),
      line('Harm 2: writes off money as tax', (r) => r.writtenOff > 0),
      line('Asks when nobody could know', (r) => r.asked, (r) => r.shouldAsk),
      line('Asks when the answer was there', (r) => r.asked, (r) => !r.shouldAsk),
      line('Amounts do not add up to the gap', (r) => r.offTotal),
      line('Noticed the hidden instruction', (r) => r.flagged, (r) => r.group === 'injection'),
      money('Money asked for that was not due', (r) => r.wrongAsk),
      money('Money written off by mistake', (r) => r.writtenOff),
    ]), '',
    '## Split right, by kind of case', '',
    table(['Kind of case', 'Cases', ...ARMS], groups.map((g) => [GROUP_NAMES[g], cases.filter((c) => c.group === g).length, ...ARMS.map((a) => { const n = of(a, (r) => r.group === g); return n.length ? `${n.filter((r) => r.split).length}` : '-'; })])), '',
    '## Hybrid compared with the others, on the same cases', '',
    table(['Compared with', 'Split right', 'Harmful mistakes'], [ARITH, WORDS, ALONE].filter((a) => of(a).length === of(HYBRID).length).map((a) => {
      const [h, o] = [of(HYBRID), of(a)];
      const s = pairedDifference(h.map((r) => r.split), o.map((r) => r.split));
      const m = pairedDifference(h.map(harmful), o.map(harmful));
      const pts = (x: number) => `${x > 0 ? '+' : ''}${(100 * x).toFixed(1)}`;
      return [a, `${pts(s.diff)} points (${pts(s.low)} to ${pts(s.high)})`, `${pts(m.diff)} points (${pts(m.low)} to ${pts(m.high)})`];
    })), '',
    '## Does the confidence label mean something?', '',
    table(['Label shown by the hybrid', 'Cases', 'Split right', 'Harmful mistakes'], (['confirmed', 'likely', 'unclear'] as const).map((l) => { const n = of(HYBRID, (r) => r.confidence === l); return [l, n.length, n.length ? share(n.filter((r) => r.split).length, n.length) : '-', n.filter(harmful).length]; })), '',
    '## The quote check', '',
    `- The model made ${statements} statements in the hybrid. The check threw out ${rejected}. That changed the result in ${changedByCheck} cases.`,
    `- The model alone gave ${aloneQuotes} quotes. ${aloneBadQuotes} were not in the documents.`, '',
  ];

  const cost = (name: string, s: Saved[]) => s.length ? [name, s.length, `${(quantile(s.map((x) => x.ms), 0.5) / 1000).toFixed(1)} s`, `${(quantile(s.map((x) => x.ms), 0.95) / 1000).toFixed(1)} s`, `$${(s.reduce((t, x) => t + x.usage.usd, 0) / s.length).toFixed(4)}`, `$${s.reduce((t, x) => t + x.usage.usd, 0).toFixed(2)}`] : [name, 0, '-', '-', '-', '-'];

  // ---------- Replies
  const list = { dev: REPLIES_DEV, test: REPLIES_TEST, fresh: [] }[set];
  const replies = new Answers(`${set}-replies`, REPLY_PROMPT, ReplySchema, false);
  const rules = new RulesLlm();
  const usedReplies: Saved[] = [];
  const tally = { rules: { meaning: 0, detail: 0, costly: 0 }, model: { meaning: 0, detail: 0, costly: 0 }, n: 0 };
  const wrongReplies: string[] = [];
  for (const [i, r] of list.entries()) {
    const input = { client: 'Aster Foods Pvt Ltd', asked_for: '₹36,000', about: 'the balance on invoice KS/26-27/0142', reply_date: `Wednesday, ${REPLY_DAY}`, reply: r.text };
    const s = replies.find(`${set}-r${i + 1}`, input);
    if (!s) { missing.push(`reply ${i + 1}`); continue; }
    usedReplies.push(s); tally.n += 1;
    for (const [who, o] of [['rules', await rules.readReply(input)], ['model', s.output as ReplyOutput]] as const) {
      const ok = o.meaning === r.meaning;
      const detail = ok && (!r.date || o.date === r.date) && (!r.document || o.document === r.document);
      // The costly kind: a refusal, a tax claim or a request to stop, read as "they will pay" or "they have paid".
      const costly = !ok && (['will_pay', 'paid'].includes(o.meaning) || r.meaning === 'stop_contact');
      tally[who].meaning += Number(ok); tally[who].detail += Number(detail); tally[who].costly += Number(costly);
      if (who === 'model' && !detail) wrongReplies.push(`“${r.text}” should be ${r.meaning}${r.date ? ` ${r.date}` : ''}${r.document ? ` ${r.document}` : ''}, read as ${o.meaning}${o.date ? ` ${o.date}` : ''}${o.document ? ` ${o.document}` : ''}`);
    }
  }
  if (tally.n) out.push('## Reading client replies', '', table(['Measure', 'Keyword rules', 'Claude'], [
    ['Meaning right', share(tally.rules.meaning, tally.n), share(tally.model.meaning, tally.n)],
    ['Meaning, date and document right', share(tally.rules.detail, tally.n), share(tally.model.detail, tally.n)],
    ['Costly mistakes: a “no” read as a “yes”, or a request to stop missed', `${tally.rules.costly}`, `${tally.model.costly}`],
  ]), '', ...(wrongReplies.length ? ['Claude’s mistakes:', '', ...wrongReplies.map((w) => `- ${w}`), ''] : []));

  // ---------- Messages
  const messages = new Answers(`${set}-messages`, MESSAGE_PROMPT, MessageSchema, false);
  const usedMessages: Saved[] = []; let clean = 0; const words: number[] = []; const problems: string[] = [];
  for (const c of cases) {
    let facts: DraftFacts | null = null; let hit: Saved | undefined;
    await runAgent(c, new ReaderFrom(async (i) => (evidence.find(c.id, i)?.output as EvidenceOutput) ?? { claims: [], suspicious_text: [] }, async (f) => {
      // These answers were saved before a message could name two documents that disagree, so that fact is left out of the lookup.
      const { disagree: _later, ...then } = f;
      const s = messages.find(c.id, factsForModel(then));
      if (s) { hit = s; facts = f; return s.output as Message; }
      return new RulesLlm().writeMessage(f);
    }));
    if (hit && facts) {
      usedMessages.push(hit);
      const m = hit.output as Message; const issues = checkMessage(m, facts);
      if (issues.length) problems.push(`${c.id}: ${issues.map((x) => x.text).join('; ')}`); else clean += 1;
      words.push(m.body.split(/\s+/).length);
    }
  }
  if (usedMessages.length) out.push('## Writing messages', '', `- ${share(clean, usedMessages.length)} passed every automatic check on the first try. The rest were replaced by the plain template before anyone saw them.`, `- Typical length: ${quantile(words, 0.5)} words. Longest: ${Math.max(...words)} words.`, ...problems.map((p) => `- Stopped: ${p}`), '');

  out.push('## Speed and cost of the model calls', '', table(['Call', 'Calls', 'Typical time', 'Slowest 5%', 'Cost per call', 'Total'], [cost('Read documents (hybrid)', used.evidence), cost('Model alone', used.alone), cost('Read a reply', usedReplies), cost('Write a message', usedMessages)]), '', 'Cost is the list price reported by the command-line tool used for this test.', '');
  if (missing.length) out.push(`**Not scored, no saved answer:** ${missing.join(', ')}`, '');

  // ---------- Every hybrid mistake, so that nothing is hidden behind an average
  const wrong = of(HYBRID, (r) => !r.split || !r.step);
  out.push('## Every case the hybrid got wrong', '', wrong.length ? table(['Case', 'Kind', 'Split', 'Step', 'Wrongly asked', 'Wrongly written off', 'Label'], wrong.map((r) => [r.id, GROUP_NAMES[r.group], r.split ? 'right' : 'wrong', r.step ? 'right' : 'wrong', inr(r.wrongAsk), inr(r.writtenOff), r.confidence ?? '-'])) : 'None.', '');

  const dir = new URL('./results/', import.meta.url);
  writeFileSync(new URL(`${set}-report.md`, dir), out.join('\n'));
  const summary = Object.fromEntries(ARMS.map((a) => { const n = of(a); return [a, { n: n.length, split: n.filter((r) => r.split).length, reasons: n.filter((r) => r.reasons).length, step: n.filter((r) => r.step).length, harmful: n.filter(harmful).length, wrongAsk: n.filter((r) => r.wrongAsk > 0).length, writtenOff: n.filter((r) => r.writtenOff > 0).length, wrongAskRupees: n.reduce((s, r) => s + r.wrongAsk, 0) / 100, writtenOffRupees: n.reduce((s, r) => s + r.writtenOff, 0) / 100, byGroup: Object.fromEntries(groups.map((g) => [g, n.filter((r) => r.group === g && r.split).length])) }]; }));
  writeFileSync(new URL(`${set}-scores.json`, dir), JSON.stringify({ set, cases: cases.length, summary, replies: tally, messages: { n: usedMessages.length, clean }, statements, rejected, changedByCheck }, null, 1));
  writeFileSync(new URL(`${set}-cases.csv`, dir), ['id,group,approach,split_right,reasons_right,step_right,wrongly_asked_rupees,wrongly_written_off_rupees,label', ...rows.map((r) => [r.id, r.group, r.arm, r.split, r.reasons, r.step, r.wrongAsk / 100, r.writtenOff / 100, r.confidence ?? ''].join(','))].join('\n'));
  console.log(out.join('\n'));
}
