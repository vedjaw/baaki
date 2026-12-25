import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { EvidenceInput, Llm, PaidInput, ReplyInput } from '../agent/ports.ts';
import { EFFORT, MODEL, type EvidenceOutput, type ReplyOutput } from '../agent/jobs.ts';
import { ALL_JOBS as JOBS, type JobName, type PaidOutput } from '../agent/job-paid.ts';
import type { DraftFacts, Message } from '../core/drafts.ts';
import { factsForModel } from '../agent/facts.ts';

export class ModelRefused extends Error { override name = 'ModelRefused'; }

/**
 * Live Claude calls through the official SDK. Runs only on the server, never in the browser.
 * Credentials come from the environment or an `ant auth login` profile. They are never read or logged here.
 */
export class ClaudeLlm implements Llm {
  readonly label = 'claude' as const;
  constructor(private readonly client: Anthropic = new Anthropic({ timeout: 18_000, maxRetries: 0 })) {}

  private async run<T>(job: JobName, input: unknown): Promise<T> {
    const r = await this.client.beta.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      system: [{ type: 'text', text: JOBS[job].prompt, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: JSON.stringify(input, null, 1) }],
      output_config: { effort: EFFORT, format: zodOutputFormat(JOBS[job].schema) },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
    // Anything other than a clean finish is treated as a failure. The agent then falls back to rules.
    if (r.stop_reason !== 'end_turn' || !r.parsed_output) throw new ModelRefused(`No usable answer: ${r.stop_reason}`);
    return r.parsed_output as T;
  }
  readEvidence(input: EvidenceInput) { return this.run<EvidenceOutput>('evidence', input); }
  writeMessage(f: DraftFacts) { return this.run<Message>('message', factsForModel(f)); }
  readReply(input: ReplyInput) { return this.run<ReplyOutput>('reply', input); }
  readPaid(input: PaidInput) { return this.run<PaidOutput>('paid', input); }
}
