import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { ClaudeLlm, ModelRefused } from '../../source-code/src/adapters/llm-claude.ts';
import { inputKey, NoRecording, promptHash, RecordedLlm } from '../../source-code/src/adapters/llm-recorded.ts';
import { blank, credit, recording } from './setup.ts';

/** The real SDK against a fake network. No API key exists on this machine, so the live API itself was not called. */
const withAnswer = (over: Record<string, unknown>, status = 200) => {
  const seen: { url: string; body: Record<string, unknown>; headers: Headers }[] = [];
  const client = new Anthropic({
    apiKey: 'test', maxRetries: 0,
    fetch: async (url, init) => {
      seen.push({ url: String(url), body: JSON.parse(String(init!.body)), headers: new Headers(init!.headers) });
      const ok = { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 }, content: [{ type: 'text', text: '{}' }], ...over };
      return new Response(JSON.stringify(status === 200 ? ok : { type: 'error', error: { type: 'overloaded_error', message: 'busy' } }), { status, headers: { 'content-type': 'application/json' } });
    },
  });
  return { llm: new ClaudeLlm(client), seen };
};
const input = recording.recordings.find((r) => r.job === 'evidence')!;

describe('live Claude adapter', () => {
  it('sends the documented request and returns parsed output', async () => {
    const { llm, seen } = withAnswer({ content: [{ type: 'text', text: JSON.stringify(input.output) }] });
    expect(await llm.readEvidence(input.input as never)).toEqual(input.output);
    const { url, body, headers } = seen[0]!;
    expect(url).toMatch(/\/v1\/messages/);
    expect(body).toMatchObject({ model: 'claude-opus-5-6', output_config: { effort: 'low', format: { type: 'json_schema' } }, fallbacks: 'default' });
    expect(headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    for (const k of ['temperature', 'tools', 'tool_choice']) expect(body).not.toHaveProperty(k);
  });
  it.each(['refusal', 'max_tokens', 'schema_enforcement_failed'])('treats "%s" as a failure', async (stop_reason) => {
    const { llm } = withAnswer({ stop_reason, content: [] });
    await expect(llm.readEvidence(input.input as never)).rejects.toThrow();
  });
  it('names a refusal clearly', async () => { await expect(withAnswer({ stop_reason: 'refusal', content: [] }).llm.readEvidence(input.input as never)).rejects.toBeInstanceOf(ModelRefused); });
  it('lets the agent carry on with rules when the API is overloaded', async () => {
    const w = blank(withAnswer({}, 529).llm);
    await w.pay('e', credit('nimbus', 180000, ['0142']));
    expect(await w.store.getCase('case_pay_nimbus')).toMatchObject({ readBy: 'rules', confidence: 'likely', state: 'ready' });
  });
});

describe('recorded output', () => {
  it('was made with the prompts that are in the code today', () => {
    for (const job of ['evidence', 'message', 'reply', 'paid'] as const) expect(recording.promptHashes[job]).toBe(promptHash(job));
    for (const r of recording.recordings) expect(r.key).toBe(inputKey(r.job, r.input));
  });
  it('fails for an unknown input instead of inventing an answer', async () => {
    await expect(new RecordedLlm(recording).readReply({ client: 'x', asked_for: 'x', about: 'x', reply_date: 'x', reply: 'x' })).rejects.toBeInstanceOf(NoRecording);
  });
});
