import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import type { z } from 'zod';
import { askCli } from '../../source-code/src/adapters/llm-cli.ts';
import { EFFORT, MODEL } from '../../source-code/src/agent/jobs.ts';

/** Every model answer is saved in full, so the scores can be recalculated without calling the model again. */
export interface Saved { id: string; key: string; model: string; effort: string; ms: number; usage: { input: number; output: number; usd: number }; input: unknown; output: unknown }

const DIR = new URL('./results/', import.meta.url);
mkdirSync(DIR, { recursive: true });
const file = (name: string) => new URL(`${name}.jsonl`, DIR);
const keyOf = (prompt: string, input: unknown) => createHash('sha256').update(JSON.stringify([MODEL, EFFORT, prompt, input])).digest('hex').slice(0, 16);

export class Answers {
  private readonly saved = new Map<string, Saved>();
  readonly failures: string[] = [];
  asked = 0;
  constructor(readonly name: string, private readonly prompt: string, private readonly schema: z.ZodType, private readonly live: boolean) {
    if (existsSync(file(name))) for (const l of readFileSync(file(name), 'utf8').split('\n')) if (l) { const s = JSON.parse(l) as Saved; this.saved.set(`${s.id}:${s.key}`, s); }
  }
  /** A stored answer counts only if the prompt, the input, the model and the effort are all unchanged. */
  find(id: string, input: unknown): Saved | undefined { return this.saved.get(`${id}:${keyOf(this.prompt, input)}`); }

  async get<T>(id: string, input: unknown): Promise<T> {
    const old = this.find(id, input);
    if (old) return old.output as T;
    if (!this.live) throw new Error(`No saved answer for ${id}`);
    let last = '';
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const a = await askCli(this.prompt, this.schema, input, { timeoutMs: 60_000 });
        if (!a.model.split(',').includes(MODEL)) throw new Error(`Answered by ${a.model}`);
        const s: Saved = { id, key: keyOf(this.prompt, input), model: a.model, effort: EFFORT, ms: a.ms, usage: a.usage, input, output: a.output };
        appendFileSync(file(this.name), `${JSON.stringify(s)}\n`);
        this.saved.set(`${id}:${s.key}`, s);
        this.asked += 1;
        return a.output as T;
      } catch (e) {
        last = e instanceof Error ? e.message : String(e);
        appendFileSync(file(`${this.name}.errors`), `${JSON.stringify({ id, attempt, at: new Date().toISOString(), error: last.slice(0, 300) })}\n`);
      }
    }
    // A failed call is a problem with the connection, not a wrong answer. It is reported apart and never scored.
    this.failures.push(id);
    throw new Error(`${id}: ${last}`);
  }
}

export async function pool<T>(items: T[], size: number, work: (t: T) => Promise<unknown>): Promise<void> {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => { for (let t = queue.shift(); t !== undefined; t = queue.shift()) await work(t); }));
}
