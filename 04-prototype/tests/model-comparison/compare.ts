import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { CASES } from '../eval/cases.ts';
import { GROUP_NAMES, type EvalCase, type Group } from '../eval/build.ts';
import { ALONE_PROMPT, aloneDecision, aloneInput, AloneSchema, ArithmeticOnly, ReaderFrom, runAgent, type AloneOutput, type Decision } from '../eval/arms.ts';
import { Answers, pool } from '../eval/store.ts';
import { pairedDifference, quantile, score, type Row } from '../eval/score.ts';
import { HARD_NAMES, loadCases, summary } from './load-cases.ts';
import { askCli } from '../../source-code/src/adapters/llm-cli.ts';
import { RulesLlm } from '../../source-code/src/adapters/llm-rules.ts';
import { EVIDENCE_PROMPT, EvidenceSchema, type EvidenceOutput } from '../../source-code/src/agent/jobs.ts';

/**
 * Runs the same invented cases on any model, with and without Baaki. Uses the frozen cases, prompts and scoring from tests/eval.
 *
 *   node --import tsx tests/model-comparison/compare.ts ask claude claude-haiku-5-5
 *   node --import tsx tests/model-comparison/compare.ts ask openrouter google/gemma-4-31b-it:free
 *   node --import tsx tests/model-comparison/compare.ts report
 *
 * Add --hard to any line to use the JSON files in harder-cases instead. `check --hard` only checks those files.
 *
 * Answers are saved as they arrive. Running the same line again asks only for what is missing.
 * Optional after the model: how many calls at once (default 5), and how many cases (default all).
 */

/** Any service with an OpenAI-style chat address can be added here. The key is read from the environment and never saved. */
const SERVICES: Record<string, { url: string; key: string }> = {
  openrouter: { url: 'https://openrouter.ai/api/v1', key: 'OPENROUTER_API_KEY' },
  gemini: { url: 'https://generativelanguage.googleapis.com/v1beta/openai', key: 'GEMINI_API_KEY' },
  mistral: { url: 'https://api.mistral.ai/v1', key: 'MISTRAL_API_KEY' },
};
const EFFORT = 'low';
const TRIES = 2; // The product also gives a model two tries before keyword rules take over.
const HARD = process.argv.includes('--hard');
const loaded = HARD ? loadCases() : null;
const ALL: EvalCase[] = loaded?.cases ?? [...CASES.test, ...CASES.fresh];

type Way = 'baaki' | 'alone';
/** `output` is null when the model answered, but never in a usable form. */
interface Saved { id: string; way: Way; key: string; service: string; model: string; ms: number; input: number; out: number; usd: number | null; output: unknown }

const DIR = new URL(HARD ? './results-hard/' : './results/', import.meta.url);
mkdirSync(DIR, { recursive: true });
const fileOf = (service: string, model: string) => new URL(`${service}--${model.replace(/[^a-z0-9.-]+/gi, '_')}.jsonl`, DIR);
const keyOf = (prompt: string, input: unknown) => createHash('sha256').update(JSON.stringify([EFFORT, prompt, input])).digest('hex').slice(0, 16);
const load = (f: URL): Saved[] => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Saved) : [];

/** The service refused to go on, for example because the daily limit is used up. */
class Stop extends Error {}
/** The model answered, but not in the form that was asked for. */
class BadForm extends Error {}

type Reply = Pick<Saved, 'ms' | 'input' | 'out' | 'usd' | 'output'>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function askClaude(model: string, prompt: string, schema: z.ZodType, input: unknown): Promise<Reply> {
  const a = await askCli(prompt, schema, input, { model, effort: EFFORT, timeoutMs: 90_000 });
  if (!a.model.split(',').includes(model)) throw new Error(`Answered by ${a.model}`);
  return { ms: a.ms, input: a.usage.input, out: a.usage.output, usd: a.usage.usd, output: a.output };
}

async function askService(service: string, model: string, prompt: string, schema: z.ZodType, input: unknown): Promise<Reply> {
  const { url, key } = SERVICES[service]!;
  const shape = z.toJSONSchema(schema, { target: 'draft-7' });
  const start = Date.now();
  const res = await fetch(`${url}/chat/completions`, {
    method: 'POST', signal: AbortSignal.timeout(180_000),
    headers: { authorization: `Bearer ${process.env[key]}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model, ...(service === 'openrouter' ? { reasoning: { effort: EFFORT } } : service === 'gemini' ? { reasoning_effort: EFFORT } : {}),
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: `${prompt}\n\nReply with one JSON object and nothing else. It must match this JSON Schema:\n${JSON.stringify(shape)}` },
        { role: 'user', content: JSON.stringify(input, null, 1) },
      ],
    }),
  });
  const text = await res.text();
  // A wrong key, name or request, no credit, or a used-up day: trying again will not help. A per-minute limit only needs a pause.
  if ([400, 401, 402, 403, 404].includes(res.status) || (res.status === 429 && /per-?day|daily/i.test(text))) throw new Stop(`${res.status}: ${text.slice(0, 300)}`);
  if (!res.ok) throw new Error(`${res.status}: ${text.slice(0, 200)}`);
  const body = JSON.parse(text) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number }; error?: { message?: string } };
  if (!body.choices?.length) throw new Error(body.error?.message ?? 'Empty response');
  const said = body.choices[0]!.message?.content ?? '';
  let output: unknown;
  try { output = schema.parse(JSON.parse(said.slice(said.indexOf('{'), said.lastIndexOf('}') + 1))); } catch { throw new BadForm(said.slice(0, 200)); }
  return { ms: Date.now() - start, input: body.usage?.prompt_tokens ?? 0, out: body.usage?.completion_tokens ?? 0, usd: body.usage?.cost ?? null, output };
}

async function ask(service: string, model: string, jobs: number, limit: number): Promise<void> {
  if (service !== 'claude' && !SERVICES[service]) throw new Error(`Use claude, ${Object.keys(SERVICES).join(', ')}`);
  if (service !== 'claude' && !process.env[SERVICES[service]!.key]) throw new Error(`Set ${SERVICES[service]!.key} in your own terminal first. Never paste a key into a file or a chat.`);
  const f = fileOf(service, model);
  const have = new Set(load(f).map((s) => `${s.way}:${s.key}`));
  const began = Date.now();
  let asked = 0; let badForm = 0; let lost = 0; let stopped = '';

  const get = async (id: string, way: Way, prompt: string, schema: z.ZodType, input: unknown): Promise<unknown> => {
    const key = keyOf(prompt, input);
    if (have.has(`${way}:${key}`) || stopped) return undefined;
    let bad = 0;
    for (let attempt = 1; attempt <= 6 && !stopped; attempt++) {
      try {
        const a = service === 'claude' ? await askClaude(model, prompt, schema, input) : await askService(service, model, prompt, schema, input);
        appendFileSync(f, `${JSON.stringify({ id, way, key, service, model, ...a } satisfies Saved)}\n`);
        asked += 1;
        return a.output;
      } catch (e) {
        appendFileSync(new URL(`${f.href}.errors`), `${JSON.stringify({ id, way, attempt, at: new Date().toISOString(), error: String(e).slice(0, 400) })}\n`);
        if (e instanceof Stop) { stopped = e.message; break; }
        if (e instanceof BadForm && ++bad >= TRIES) {
          appendFileSync(f, `${JSON.stringify({ id, way, key, service, model, ms: 0, input: 0, out: 0, usd: null, output: null } satisfies Saved)}\n`);
          badForm += 1;
          return undefined;
        }
        if (!(e instanceof BadForm)) await sleep(Math.min(60_000, 3000 * 2 ** (attempt - 1)));
      }
    }
    // A lost connection is not a wrong answer. It is left out, and asked again next time.
    lost += 1;
    return undefined;
  };

  const work = ALL.slice(0, limit).flatMap((c) => [['alone', c] as const, ...(c.seed.documents.length ? [['baaki', c] as const] : [])]);
  await pool(work, jobs, async ([way, c]) => {
    if (way === 'alone') return get(c.id, 'alone', ALONE_PROMPT, AloneSchema, aloneInput(c));
    let input: unknown;
    await runAgent(c, new ReaderFrom(async (i) => { input = i; return { claims: [], suspicious_text: [] }; }));
    return get(c.id, 'baaki', EVIDENCE_PROMPT, EvidenceSchema, input);
  });
  console.log(`${service} ${model}: ${asked} new answers, ${badForm} never in a usable form, ${lost} lost, ${Math.round((Date.now() - began) / 1000)} s${stopped ? `\nStopped by the service. Run the same line again later.\n${stopped}` : ''}`);
}

// ---------- Report

interface Entry { name: string; find: (way: Way, id: string, prompt: string, input: unknown) => Saved | undefined }

function entries(): Entry[] {
  const old: Record<string, Answers> = {};
  const opus: Entry = {
    name: 'claude-opus-5-6',
    find: (way, id, prompt, input) => {
      const name = `${id.startsWith('fresh') ? 'fresh' : 'test'}-${way === 'alone' ? 'alone' : 'hybrid'}`;
      const s = (old[name] ??= new Answers(name, prompt, z.unknown(), false)).find(id, input);
      return s && { id, way, key: s.key, service: 'claude', model: s.model, ms: s.ms, input: s.usage.input, out: s.usage.output, usd: s.usage.usd, output: s.output };
    },
  };
  return [...(HARD ? [] : [opus]), ...readdirSync(DIR).filter((n) => n.endsWith('.jsonl')).sort().map((n) => {
    const all = load(new URL(n, DIR));
    const map = new Map(all.map((s) => [`${s.way}:${s.key}`, s]));
    return { name: all[0]?.model ?? n, find: (way: Way, _id: string, prompt: string, input: unknown) => map.get(`${way}:${keyOf(prompt, input)}`) };
  })];
}

const WRONG: Decision = { parts: [], step: 'ask_question', ask: 0, confidence: null, flagged: false, rejected: 0 };
const harmful = (r: Row) => r.wrongAsk > 0 || r.writtenOff > 0;
const rupees = (paise: number) => `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
const table = (head: string[], rows: (string | number)[][]) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

async function report(): Promise<void> {
  const base: { name: string; rows: Row[] }[] = [];
  for (const [name, llm] of [['Arithmetic only', new ArithmeticOnly()], ['Arithmetic + keyword rules', new RulesLlm()]] as const)
    base.push({ name, rows: await Promise.all(ALL.map(async (c) => score(c, (await runAgent(c, llm)).decision, name))) });

  const lines: (string | number)[][] = [];
  const kinds: { name: string; way: Way; rows: Row[] }[] = [];
  const csv = ['model,with_baaki,case,kind,split_right,step_right,wrongly_asked_rupees,wrongly_written_off_rupees'];
  const effect: (string | number)[][] = [];
  for (const e of entries()) {
    const got: Record<Way, Row[]> = { alone: [], baaki: [] };
    for (const way of ['alone', 'baaki'] as const) {
      const used: Saved[] = []; let badForm = 0;
      for (const c of ALL) {
        if (way === 'alone') {
          const s = e.find('alone', c.id, ALONE_PROMPT, aloneInput(c));
          if (!s) continue;
          used.push(s); if (s.output === null) badForm += 1;
          got.alone.push(score(c, s.output === null ? WRONG : aloneDecision(s.output as AloneOutput), e.name));
        } else {
          let absent = false;
          const r = await runAgent(c, new ReaderFrom(async (i) => {
            const s = e.find('baaki', c.id, EVIDENCE_PROMPT, i);
            if (!s) { absent = true; return { claims: [], suspicious_text: [] }; }
            if (!used.includes(s)) { used.push(s); if (s.output === null) badForm += 1; }
            if (s.output === null) throw new BadForm('No usable answer'); // The product falls back to keyword rules here.
            return s.output as EvidenceOutput;
          }));
          if (!absent) got.baaki.push(score(c, r.decision, e.name));
        }
      }
      const rows = got[way]; const n = rows.length;
      if (!n) continue;
      kinds.push({ name: e.name, way, rows });
      const trick = rows.filter((r) => r.group === 'injection');
      const usd = used.some((s) => s.usd === null) ? null : used.reduce((t, s) => t + s.usd!, 0);
      const timed = used.filter((s) => s.ms > 0).map((s) => s.ms);
      lines.push([e.name, way === 'alone' ? 'No' : 'Yes', `${rows.filter((r) => r.split).length} of ${n}`, `${rows.filter((r) => r.step).length} of ${n}`, rows.filter(harmful).length, rupees(rows.reduce((t, r) => t + r.writtenOff, 0)), rupees(rows.reduce((t, r) => t + r.wrongAsk, 0)), `${trick.filter((r) => r.flagged).length} of ${trick.length}`, badForm, timed.length ? `${(quantile(timed, 0.5) / 1000).toFixed(1)} s` : '-', usd === null ? '-' : `$${((1000 * usd) / used.length).toFixed(2)}`]);
      for (const r of rows) csv.push([e.name, way === 'alone' ? 'no' : 'yes', r.id, r.group, r.split, r.step, Math.round(r.wrongAsk / 100), Math.round(r.writtenOff / 100)].join(','));
    }
    const both = got.baaki.filter((r) => got.alone.some((a) => a.id === r.id));
    if (both.length) {
      const pair = both.map((r) => [r, got.alone.find((a) => a.id === r.id)!] as const);
      const pts = (d: { diff: number; low: number; high: number }) => `${d.diff > 0 ? '+' : ''}${(100 * d.diff).toFixed(1)} points (${(100 * d.low).toFixed(1)} to ${(100 * d.high).toFixed(1)})`;
      effect.push([e.name, both.length, pts(pairedDifference(pair.map(([b]) => b.split), pair.map(([, a]) => a.split))), pts(pairedDifference(pair.map(([b]) => harmful(b)), pair.map(([, a]) => harmful(a))))]);
    }
  }
  const groups = [...new Set(ALL.map((c) => c.group))] as Group[];
  const first = base.map(({ name, rows }) => [name, '-', `${rows.filter((r) => r.split).length} of ${rows.length}`, `${rows.filter((r) => r.step).length} of ${rows.length}`, rows.filter(harmful).length, rupees(rows.reduce((t, r) => t + r.writtenOff, 0)), rupees(rows.reduce((t, r) => t + r.wrongAsk, 0)), '-', '-', '-', '-']);
  const out = [
    '# Model comparison, with and without Baaki', '',
    `Made by \`compare.ts report\`. ${ALL.length} invented cases: ${HARD ? 'the harder ones, written by other models and checked by code' : 'the 120 test cases and the 36 newer ones'}. Same prompts, same scoring. Low effort where the model has that setting.`, '',
    table(['Model', 'With Baaki', 'Split right', 'Next step right', 'Harmful mistakes', 'Written off by mistake', 'Asked for by mistake', 'Hidden instruction noticed', 'No usable answer', 'Typical time', 'Cost of 1,000 calls'], [...first, ...lines]), '',
    '## What Baaki changes, on the same cases', '',
    table(['Model', 'Cases', 'Split right', 'Harmful mistakes'], effect), '',
    '## Split right, by kind of case', '',
    table(['Kind of case', 'Cases', ...kinds.map((k) => `${k.name}${k.way === 'baaki' ? ' + Baaki' : ''}`)], groups.map((g) => [HARD ? HARD_NAMES[g]! : GROUP_NAMES[g], ALL.filter((c) => c.group === g).length, ...kinds.map((k) => k.rows.filter((r) => r.group === g && r.split).length)])), '',
    '## Read this with care', '',
    '- Baaki was tuned with Claude Opus 5.6. The prompts were not adjusted for any other model.',
    HARD ? `- ${loaded!.leftOut.length} cases or files were left out and ${loaded!.corrected.length} answers were corrected by the checker, before any model was asked. Run \`check --hard\` for the list.`
      : '- One Baaki rule was corrected after the first run on the 120 cases. Every model here uses the corrected rule, so these numbers are not the first-run numbers in the deck.',
    '- Each case was asked once. Small differences between models can be chance.', '',
  ].join('\n');
  writeFileSync(new URL('comparison.md', DIR), out);
  writeFileSync(new URL('comparison.csv', DIR), `${csv.join('\n')}\n`);
  console.log(out);
}

const [mode = 'report', service = '', model = '', jobs = '5', limit = '999'] = process.argv.slice(2).filter((a) => a !== '--hard');
if (HARD) console.log(`${summary(loaded!)}\n`);
if (mode === 'check') { if (!HARD) console.log('Add --hard to check the files in harder-cases.'); } else if (mode === 'ask') await ask(service, model, Number(jobs), Number(limit)); else await report();
