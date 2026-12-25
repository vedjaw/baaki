import type { Api } from './api.ts';
import { execute, type Command } from '../agent/commands.ts';
import { snapshot } from '../agent/snapshot.ts';
import { DemoHost, type DemoCommand, type DemoData } from '../demo/commands.ts';
import { RecordedLlm, type RecordingFile } from '../adapters/llm-recorded.ts';
import { MemoryStore } from '../adapters/store-memory.ts';
import seed from '../../../data/seed.json';
import history from '../../../data/history.json';
import replies from '../../../data/demo-replies.json';
import arrivals from '../../../data/arrivals.json';
import recorded from '../../../data/recorded/demo.json';

/** Runs the same agent code as the server, inside the page. Nothing leaves the browser. */
export async function startLocal(): Promise<Api> {
  const data = { seed, history, replies: replies.replies, arrivals: arrivals.arrivals } as unknown as DemoData;
  const host = await new DemoHost(data, new RecordedLlm(recorded as unknown as RecordingFile), () => new MemoryStore(), 1).start();
  let user = host.world.as('accounts');
  return {
    state: async () => ({ ...(await snapshot(host.world.service, user)), demo: host.info() }),
    command: (c: Command) => execute(host.world.service, c, user),
    demo: (c: DemoCommand) => host.run(c),
    signIn: async (name) => { user = name ? host.world.user(name) : host.world.as('accounts'); },
  };
}
