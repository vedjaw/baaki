/** Records real Claude output for every input the demo can produce. Run: node --import tsx tests/tools/record.ts */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { CliLlm } from '../../source-code/src/adapters/llm-cli.ts';
import { inputKey, promptHash, type RecordingFile } from '../../source-code/src/adapters/llm-recorded.ts';
import { EFFORT, MODEL } from '../../source-code/src/agent/jobs.ts';
import type { JobName } from '../../source-code/src/agent/job-paid.ts';
import type { Llm } from '../../source-code/src/agent/ports.ts';
import { factsForModel } from '../../source-code/src/agent/facts.ts';
import { arrivals, arrive, newWorld, on, replies, SCENARIOS } from './scenarios.ts';

const PATH = new URL('../../data/recorded/demo.json', import.meta.url);
const hashes = { evidence: promptHash('evidence'), message: promptHash('message'), reply: promptHash('reply'), paid: promptHash('paid') };
const old = existsSync(PATH) ? (JSON.parse(readFileSync(PATH, 'utf8')) as RecordingFile) : null;
const file: RecordingFile = { model: MODEL, effort: EFFORT, recordedOn: '2026-12-22', addedOn: '2026-12-23', via: 'Claude Code command line, print mode', promptHashes: hashes, recordings: [] };
// Keep earlier recordings whose prompt has not changed.
const byKey = new Map((old?.recordings ?? []).filter((r) => old!.promptHashes[r.job] === hashes[r.job]).map((r) => [r.key, r]));
const used = new Set<string>();
const pending = new Map<string, Promise<unknown>>();
const cli = new CliLlm();
let calls = 0;

const once = async <T>(job: JobName, input: unknown, call: () => Promise<T>): Promise<T> => {
  const key = inputKey(job, input);
  used.add(key);
  const hit = byKey.get(key);
  if (hit) return structuredClone(hit.output) as T;
  if (!pending.has(key)) pending.set(key, (calls++, call()));
  return structuredClone(await pending.get(key)) as T;
};
cli.onAnswer = (job, input, a) => { const key = inputKey(job, input); byKey.set(key, { job, key, input, output: a.output, ms: a.ms, usage: a.usage }); };
const recorder: Llm = {
  label: 'claude_recorded',
  readEvidence: (i) => once('evidence', i, () => cli.readEvidence(i)),
  writeMessage: (f) => once('message', factsForModel(f), () => cli.writeMessage(f)),
  readReply: (i) => once('reply', i, () => cli.readReply(i)),
  readPaid: (i) => once('paid', i, () => cli.readPaid(i)),
};

const t0 = Date.now();
await newWorld(recorder); // records the shared history first
await Promise.all(Object.entries(SCENARIOS).map(async ([name, run]) => { const w = await newWorld(recorder); await run(w); console.log('ok ', name); }));
// A reviewer may play a reply on another day of the demo. Record only the reading for those days.
const DAYS = ['2026-12-17', '2026-12-18', '2026-12-21'];
await Promise.all(DAYS.flatMap((day) => replies.map(async (r) => {
  const w = await newWorld(recorder);
  if (arrivals.some((a) => a.id === r.clientId)) await arrive(w, r.clientId);
  const c = await on(w, r.clientId).get();
  if (c.state === 'decide') await w.service.decide(c.id, 'contest', w.as('owner'));
  await on(w, r.clientId).approve();
  w.clock.set(`${day}T10:30:00+05:30`);
  await w.clientReplies({ ...r.doc, date: day });
})));
file.recordings = [...byKey.values()].filter((r) => used.has(r.key)).sort((a, b) => (a.job + a.key < b.job + b.key ? -1 : 1));
writeFileSync(PATH, JSON.stringify(file, null, 1));
const usd = file.recordings.reduce((s, r) => s + r.usage.usd, 0);
console.log(`${file.recordings.length} recordings, ${calls} new calls, ${((Date.now() - t0) / 1000).toFixed(0)}s, list price $${usd.toFixed(3)}`);
