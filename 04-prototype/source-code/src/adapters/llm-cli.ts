import { spawn } from 'node:child_process';
import { z } from 'zod';
import type { EvidenceInput, Llm, PaidInput, ReplyInput } from '../agent/ports.ts';
import { EFFORT, MODEL, type EvidenceOutput, type ReplyOutput } from '../agent/jobs.ts';
import { ALL_JOBS as JOBS, type JobName, type PaidOutput } from '../agent/job-paid.ts';
import type { DraftFacts, Message } from '../core/drafts.ts';
import { factsForModel } from '../agent/facts.ts';

export interface CliAnswer { output: unknown; ms: number; model: string; usage: { input: number; output: number; usd: number } }

/**
 * Calls Claude through the Claude Code command line, using the sign-in already on this computer.
 * Used only to record demo output and to run the evaluation. The product itself would use llm-claude.ts.
 */
export function askCli(system: string, schema: z.ZodType, input: unknown, opts: { model?: string; effort?: string; timeoutMs?: number } = {}): Promise<CliAnswer> {
  const args = [
    '-p', '--model', opts.model ?? MODEL, '--effort', opts.effort ?? EFFORT, '--output-format', 'json', '--tools', '', '--system-prompt', system,
    '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands', '--json-schema', JSON.stringify(z.toJSONSchema(schema, { target: 'draft-7' })),
  ];
  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const timer = setTimeout(() => child.kill('SIGTERM'), opts.timeoutMs ?? 90_000);
    let out = '';
    let err = '';
    child.stdout.on('data', (d: Buffer) => (out += d));
    child.stderr.on('data', (d: Buffer) => (err += d));
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', () => {
      clearTimeout(timer);
      try {
        const r = JSON.parse(out.slice(out.indexOf('{'))) as { is_error: boolean; structured_output?: unknown; duration_api_ms: number; total_cost_usd: number; usage: Record<string, number>; modelUsage: Record<string, unknown>; subtype: string };
        if (r.is_error || r.structured_output === undefined) return reject(new Error(`No structured output: ${r.subtype}`));
        const u = r.usage;
        resolve({
          output: schema.parse(r.structured_output), ms: r.duration_api_ms, model: Object.keys(r.modelUsage).join(','),
          usage: { input: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), output: u.output_tokens ?? 0, usd: r.total_cost_usd },
        });
      } catch (e) { reject(new Error(`${e instanceof Error ? e.message : 'Bad output'} ${err.slice(0, 200)}`)); }
    });
    child.stdin.end(JSON.stringify(input, null, 1));
  });
}

/** Lets a developer run the agent live without an API key. Slower than the SDK. */
export class CliLlm implements Llm {
  readonly label = 'claude' as const;
  onAnswer?: (job: JobName, input: unknown, a: CliAnswer) => void;
  private async run<T>(job: JobName, input: unknown): Promise<T> {
    const a = await askCli(JOBS[job].prompt, JOBS[job].schema, input);
    this.onAnswer?.(job, input, a);
    return a.output as T;
  }
  readEvidence(i: EvidenceInput) { return this.run<EvidenceOutput>('evidence', i); }
  writeMessage(f: DraftFacts) { return this.run<Message>('message', factsForModel(f)); }
  readReply(i: ReplyInput) { return this.run<ReplyOutput>('reply', i); }
  readPaid(i: PaidInput) { return this.run<PaidOutput>('paid', i); }
}
