import type { Command, CommandResult } from '../agent/commands.ts';
import type { Snapshot } from '../agent/snapshot.ts';
import type { DemoCommand, DemoInfo } from '../demo/commands.ts';

export interface ScreenState extends Snapshot { demo: DemoInfo | null }

/** The screens know only this. The agent may run on a server or in this browser tab. */
export interface Api {
  state(): Promise<ScreenState>;
  command(c: Command): Promise<CommandResult>;
  demo(c: DemoCommand): Promise<CommandResult>;
  signIn(name?: string): Promise<void>;
}

export class HttpApi implements Api {
  async state(): Promise<ScreenState> {
    let r = await fetch('/api/state');
    if (r.status === 401) { await this.signIn(); r = await fetch('/api/state'); }
    if (!r.ok) throw new Error(`The server answered ${r.status}`);
    return (await r.json()) as ScreenState;
  }
  command(c: Command) { return this.post('/api/commands', c); }
  demo(c: DemoCommand) { return this.post('/api/demo', c); }
  async signIn(name?: string) {
    const r = await this.post('/api/session', name ? { name } : {});
    if (!r.ok) throw new Error(r.message);
  }
  private async post(path: string, body: unknown): Promise<CommandResult> {
    const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return (await r.json()) as CommandResult;
  }
}
