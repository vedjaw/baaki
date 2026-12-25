import type { EvidenceInput, Llm, PaidInput, ReplyInput } from '../agent/ports.ts';
import type { EvidenceOutput, ReplyOutput } from '../agent/jobs.ts';
import { ALL_JOBS as JOBS, type JobName, type PaidOutput } from '../agent/job-paid.ts';
import type { DraftFacts, Message } from '../core/drafts.ts';
import { factsForModel } from '../agent/facts.ts';
import { longDay, shortDay } from '../core/dates.ts';
import { sha256, stable } from '../core/hash.ts';

export interface Recording { job: JobName; key: string; input: unknown; output: unknown; ms: number; usage: { input: number; output: number; usd: number } }
export interface RecordingFile { model: string; effort: string; recordedOn: string; /** Set when some answers were recorded on a later day. */ addedOn?: string; via: string; promptHashes: Record<JobName, string>; recordings: Recording[] }

export const inputKey = (job: JobName, input: unknown): string => sha256(stable({ job, input })).slice(0, 20);
export const promptHash = (job: JobName): string => sha256(JOBS[job].prompt).slice(0, 12);

export class NoRecording extends Error { override name = 'NoRecording'; }

/**
 * Replays real Claude output that was saved earlier for exactly this input.
 * If the input was never recorded it throws, and the agent falls back to rules. It never makes an answer up.
 */
export class RecordedLlm implements Llm {
  readonly label = 'claude_recorded' as const;
  private map: Map<string, Recording>;
  /** Demo switch: behave as if the model were down. */
  down = false;
  /** 1 replays each answer at the speed Claude really took. 0 returns at once. */
  pace = 0;
  readonly recordedOn: string;
  constructor(file: RecordingFile) { this.recordedOn = file.addedOn ? `${shortDay(file.recordedOn).replace(/ \w+$/, '')} and ${longDay(file.addedOn)}` : longDay(file.recordedOn); this.map = new Map(file.recordings.map((r) => [r.key, r])); }
  private async replay<T>(job: JobName, input: unknown): Promise<T> {
    if (this.down) throw Object.assign(new Error('The model is unavailable'), { name: 'ModelUnavailable' });
    const hit = this.map.get(inputKey(job, input));
    if (!hit) throw new NoRecording(`Nothing recorded for this ${job} input`);
    if (this.pace) await new Promise((r) => setTimeout(r, hit.ms * this.pace));
    return structuredClone(hit.output) as T;
  }
  readEvidence(input: EvidenceInput) { return this.replay<EvidenceOutput>('evidence', input); }
  writeMessage(f: DraftFacts) { return this.replay<Message>('message', factsForModel(f)); }
  readReply(input: ReplyInput) { return this.replay<ReplyOutput>('reply', input); }
  readPaid(input: PaidInput) { return this.replay<PaidOutput>('paid', input); }
}
